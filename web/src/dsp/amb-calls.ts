import { Rng } from '../core/rng';
import { TWO_PI, WhiteNoise } from './primitives';
import { type BedSource, ease, Impact, Lowpass } from './amb-primitives';

type CallKind = 'birds' | 'gulls' | 'whaleSong';

/** One voice in a phrase. Pitch follows a curved three-point contour with optional FM. */
class Syllable {
  left = 0;
  private length = 1;
  private phase = 0;
  private modulation = 0;
  private startHz = 0;
  private middleHz = 0;
  private endHz = 0;
  private gain = 0;

  constructor(private readonly sr: number) {}

  start(from: number, middle: number, to: number, seconds: number, gain: number): void {
    this.length = this.left = Math.round(seconds * this.sr);
    this.phase = this.modulation = 0;
    this.startHz = from;
    this.middleHz = middle;
    this.endHz = to;
    this.gain = gain;
  }

  tick(kind: CallKind): number {
    if (this.left === 0) return 0;
    const p = 1 - this.left / this.length;
    this.left--;
    const pitch = p < 0.5
      ? this.startHz + (this.middleHz - this.startHz) * ease(2 * p)
      : this.middleHz + (this.endHz - this.middleHz) * ease(2 * p - 1);
    const env = ease(Math.min(1, p * 6, (1 - p) * 2.4));
    const scale = TWO_PI / this.sr;
    this.phase += scale * pitch;
    if (this.phase >= TWO_PI) this.phase -= TWO_PI;
    if (kind === 'birds') return env * this.gain * Math.sin(this.phase + 0.5 * Math.sin(2 * this.phase));
    this.modulation += scale * (kind === 'gulls' ? 23 : 3.1);
    if (this.modulation >= TWO_PI) this.modulation -= TWO_PI;
    const swell = Math.sin(this.modulation);
    if (kind === 'gulls') {
      const voice = this.phase + 0.36 * swell;
      return env * this.gain * (0.64 * Math.sin(voice) + 0.27 * Math.sin(2 * voice) + 0.16 * Math.sin(3 * voice));
    }
    return env * this.gain * (Math.sin(this.phase + 0.14 * swell) + 0.31 * Math.sin(2 * this.phase + 0.6)
      + 0.13 * Math.sin(3 * this.phase)) * (0.9 + 0.1 * swell);
  }
}

export class Calls implements BedSource {
  pan = 0;
  private readonly random: Rng;
  private readonly voice: Syllable;
  private next: number;
  private remaining = 0;
  private base = 0;
  private duration = 0;
  private gap = 0;
  private shape = 0;

  constructor(private readonly kind: CallKind, private readonly sr: number, seed: number) {
    this.random = new Rng(seed);
    this.voice = new Syllable(sr);
    this.next = sr * this.random.range(0.9, 4.6);
  }

  private phrase(): void {
    const r = this.random;
    this.pan = r.range(-0.7, 0.7);
    this.shape = r.next();
    switch (this.kind) {
      case 'birds':
        this.remaining = 3 + r.int(6);
        this.base = r.range(960, 2370);
        this.duration = r.range(0.07, 0.24);
        this.gap = r.range(0.025, 0.14);
        break;
      case 'gulls':
        this.remaining = 2 + r.int(3);
        this.base = r.range(440, 810);
        this.duration = r.range(0.42, 1.06);
        this.gap = r.range(0.08, 0.36);
        break;
      case 'whaleSong':
        this.remaining = 1 + r.int(3);
        this.base = r.range(96, 245);
        this.duration = r.range(2.1, 4.2);
        this.gap = r.range(0.7, 1.8);
        break;
    }
  }

  private syllable(): void {
    const r = this.random;
    const base = this.base * r.range(0.86, 1.15);
    const dur = this.duration * r.range(0.69, 1.19);
    this.remaining--;
    switch (this.kind) {
      case 'birds': {
        const arc = this.shape < 0.5 ? 1.4 : 0.76;
        this.voice.start(base, base * arc, base * r.range(0.73, 1.34), dur, r.range(0.14, 0.25));
        this.next = this.sr * (dur + (this.remaining ? this.gap * r.range(0.75, 1.3) : r.range(3.1, 7.6)));
        break;
      }
      case 'gulls':
        this.voice.start(base, base * r.range(1.23, 1.41), base * r.range(0.67, 0.89), dur, r.range(0.22, 0.33));
        this.next = this.sr * (dur + (this.remaining ? this.gap : r.range(5.5, 13.4)));
        break;
      case 'whaleSong':
        this.voice.start(base, base * r.range(1.17, 1.86), base * r.range(0.60, 0.96), dur, r.range(0.13, 0.22));
        this.next = this.sr * (dur + (this.remaining ? this.gap : r.range(8.8, 18.7)));
        break;
    }
  }

  tick(): number {
    if (--this.next <= 0) {
      if (this.remaining === 0) this.phrase();
      this.syllable();
    }
    return this.voice.tick(this.kind);
  }
}

export class WhaleClicks implements BedSource {
  pan = 0;
  private readonly random: Rng;
  private readonly noise: WhiteNoise;
  private readonly upper: Lowpass;
  private readonly lower: Lowpass;
  private readonly pulse: Impact;
  private readonly echo: Impact;
  private readonly tail: Impact;
  private next: number;
  private echoDelay = 0;
  private tailDelay = 0;
  private frequency = 0;
  private gap = 1;
  private remaining = 0;

  constructor(private readonly sr: number, seed: number) {
    this.random = new Rng(seed);
    this.noise = new WhiteNoise(seed + 1);
    this.upper = new Lowpass(2050, sr);
    this.lower = new Lowpass(380, sr);
    this.pulse = new Impact(sr);
    this.echo = new Impact(sr);
    this.tail = new Impact(sr);
    this.next = sr * this.random.range(2, 6);
  }

  tick(): number {
    if (--this.next <= 0) {
      const r = this.random;
      if (this.remaining === 0) {
        this.remaining = 6 + r.int(10);
        this.gap = r.range(0.55, 1.17);
        this.pan = r.range(-0.54, 0.54);
      }
      this.remaining--;
      this.frequency = r.range(530, 1150);
      this.pulse.start(this.frequency, r.range(0.036, 0.081), r.range(0.25, 0.43), 0, 0.34);
      this.echoDelay = Math.round(this.sr * r.range(0.017, 0.039));
      this.tailDelay = Math.round(this.sr * r.range(0.055, 0.086));
      this.next = this.sr * (this.remaining ? this.gap * r.range(0.85, 1.11) : r.range(4, 12));
      this.gap *= 0.96;
    }
    if (this.echoDelay > 0 && --this.echoDelay === 0) this.echo.start(this.frequency * 0.82, 0.17, 0.28, 0, 0.26);
    if (this.tailDelay > 0 && --this.tailDelay === 0) this.tail.start(this.frequency * 0.61, 0.42, 0.30, 0, 0.24);
    if (!(this.pulse.left || this.echo.left || this.tail.left)) return 0;
    const white = this.noise.tick();
    const band = this.upper.tick(white) - this.lower.tick(white);
    return 1.38 * (this.pulse.tick(band) + this.echo.tick(band) + this.tail.tick(band));
  }
}
