import { Rng } from '../core/rng';
import { ColoredNoise, TWO_PI, WhiteNoise } from './primitives';
import { type BedSource, Drift, ease, Impact, Lowpass } from './amb-primitives';

export class Surf implements BedSource {
  pan = 0;
  private readonly random: Rng;
  private readonly body: Lowpass;
  private readonly bottom: Lowpass;
  private readonly foam: Lowpass;
  /** A second slope: water far off, not hiss in the ear. */
  private readonly soft: Lowpass;
  private readonly foamBottom: Lowpass;
  private readonly noise: WhiteNoise;
  private readonly current: Drift;
  private phase = 0;
  private period = 1;
  private size = 0;

  constructor(private readonly sr: number, seed: number) {
    this.random = new Rng(seed);
    this.noise = new WhiteNoise(seed + 1);
    this.body = new Lowpass(620, sr);
    this.bottom = new Lowpass(48, sr);
    this.foam = new Lowpass(5200, sr);
    this.soft = new Lowpass(4200, sr);
    this.foamBottom = new Lowpass(910, sr);
    this.current = new Drift(this.random, sr, 2, 8);
    this.newWave();
    this.phase = this.random.range(0.1, 0.6);
  }

  private newWave(): void {
    this.period = this.sr * this.random.range(6, 13);
    this.size = this.random.range(0.58, 1);
  }

  tick(): number {
    this.phase += 1 / this.period;
    if (this.phase >= 1) {
      this.phase -= 1;
      this.newWave();
    }
    const envelope = this.phase < 0.59 ? ease(this.phase / 0.59) : ease((1 - this.phase) / 0.41);
    const crest = Math.max(0, (envelope - 0.59) / 0.41);
    const current = this.current.tick();
    this.pan = (current - 0.5) * 0.38;
    const white = this.noise.tick();
    const body = this.body.tick(white) - this.bottom.tick(white);
    const foam = this.soft.tick(this.foam.tick(white) - this.foamBottom.tick(white));
    return body * (0.39 + this.size * envelope * 0.72)
      + foam * (0.036 + this.size * crest * crest * (0.18 + current * 0.08));
  }
}

type WaterKind = 'rain' | 'stream' | 'reef' | 'vinyl';

/** Sparse independent arrivals over diffuse texture. Grain sizes are randomized per arrival. */
export class WaterTexture implements BedSource {
  pan = 0;
  private readonly random: Rng;
  private readonly noise: WhiteNoise;
  private readonly pink: ColoredNoise;
  private readonly upper: Lowpass;
  private readonly lower: Lowpass;
  private readonly body: Lowpass;
  private readonly drift: Drift;
  private readonly voices: Impact[];
  private readonly activeVoices: Impact[] = [];
  private next = 0;
  private voiceIndex = 0;
  private cluster = 0;

  constructor(private readonly kind: WaterKind, private readonly sr: number, seed: number) {
    this.random = new Rng(seed);
    this.noise = new WhiteNoise(seed + 1);
    this.pink = new ColoredNoise(sr, seed + 2);
    const edges = { rain: [320, 3600], stream: [190, 1400], reef: [1250, 4300], vinyl: [550, 5100] }[kind];
    this.lower = new Lowpass(edges[0], sr);
    this.upper = new Lowpass(edges[1], sr);
    this.body = new Lowpass(kind === 'reef' ? 3800 : 830, sr);
    this.drift = new Drift(this.random, sr, 0.7, 4.4);
    this.voices = Array.from({ length: kind === 'rain' ? 8 : kind === 'stream' ? 8 : 4 }, () => new Impact(sr));
  }

  private drop(flow: number): void {
    const r = this.random;
    // The short round-robin pool covers normal overlaps. Drop arrivals before stealing a tail.
    const voice = this.voices[this.voiceIndex];
    const available = voice.left === 0;
    this.voiceIndex = (this.voiceIndex + 1) % this.voices.length;
    switch (this.kind) {
      case 'rain': {
        const size = r.next();
        if (available) voice.start(3200 - size * 2740, 0.012 + size * 0.040, r.range(0.16, 0.33), 0.14, 0.25);
        this.next = this.sr * r.range(0.0025, 0.023) / (0.85 + flow * 0.42);
        break;
      }
      case 'stream': {
        const size = r.next();
        if (available) voice.start(350 + 1500 * size * size, 0.035 + (1 - size) * 0.17, r.range(0.12, 0.28), 0.42, 0.18);
        this.next = this.sr * r.range(0.012, 0.098) / (0.65 + flow * 0.85);
        break;
      }
      case 'reef':
        if (available) voice.start(r.range(1650, 3650), r.range(0.005, 0.025), r.range(0.18, 0.46), 0.07, 0.22);
        if (this.cluster === 0 && r.chance(0.29)) this.cluster = 2 + r.int(4);
        this.next = this.sr * (this.cluster > 0 ? r.range(0.008, 0.045) : r.range(0.032, 0.32));
        if (this.cluster > 0) this.cluster--;
        break;
      case 'vinyl':
        if (available) voice.start(r.range(760, 4500), r.range(0.003, 0.022), r.range(0.042, 0.20), 0, 0.64);
        if (this.cluster === 0 && r.chance(0.18)) this.cluster = 2 + r.int(4);
        this.next = this.sr * (this.cluster > 0 ? r.range(0.008, 0.067) : r.range(0.05, 0.48));
        if (this.cluster > 0) this.cluster--;
        break;
    }
    if (available) this.activeVoices.push(voice);
  }

  tick(): number {
    const flow = this.drift.tick();
    this.pan = (flow - 0.5) * 0.42;
    if (--this.next <= 0) this.drop(flow);
    const white = this.noise.tick();
    const low = this.lower.tick(white);
    const band = this.upper.tick(white) - low;
    let impacts = 0;
    for (let i = this.activeVoices.length - 1; i >= 0; i--) {
      const voice = this.activeVoices[i];
      impacts += voice.tick(band);
      if (voice.left === 0) {
        const last = this.activeVoices.length - 1;
        this.activeVoices[i] = this.activeVoices[last];
        this.activeVoices.length = last;
      }
    }
    switch (this.kind) {
      case 'rain': return band * (0.08 + 0.065 * flow) + this.body.tick(white) * 0.21 + impacts * 1.15;
      case 'stream': return low * 0.64 + band * 0.11 + impacts * 1.12;
      case 'reef': return this.body.tick(band) * (0.29 + 0.11 * flow) + impacts * 1.65;
      case 'vinyl': return this.pink.tick() * 0.43 + band * 0.08 + impacts;
    }
  }
}

export class Thunder implements BedSource {
  pan = 0;
  private readonly random: Rng;
  private readonly noise: WhiteNoise;
  private readonly low: Lowpass;
  private readonly upper: Lowpass;
  private readonly bottom: Lowpass;
  private readonly distance: Lowpass;
  private position = 1;
  private age = 0;
  private length = 1;
  private delay: number;
  private roll = 0.5;
  private reflection = 0;
  private gap: readonly [number, number] = [40, 90];
  private asked = false;
  strikes = 0;

  /** A storm overhead: the first clap comes soon and the next ones follow closer. */
  near(level: number): void {
    const over = level > 0.2;
    if (over && this.gap[0] !== 11) this.delay = Math.min(this.delay, this.sr * this.random.range(5, 7));
    this.gap = over ? [11, 19] : this.asked ? [18, 40] : [40, 90];
  }

  /** Someone put thunder into the song: they hear it soon, and more often than a storm far away. */
  ask(on: boolean): void {
    if (on === this.asked) return;
    this.asked = on;
    if (this.gap[0] !== 11) this.gap = on ? [18, 40] : [40, 90];
    if (on) this.delay = Math.min(this.delay, this.sr * this.random.range(2, 4));
  }

  constructor(private readonly sr: number, seed: number) {
    this.random = new Rng(seed);
    this.noise = new WhiteNoise(seed + 1);
    this.low = new Lowpass(77, sr);
    this.upper = new Lowpass(210, sr);
    this.bottom = new Lowpass(14, sr);
    this.distance = new Lowpass(235, sr);
    this.delay = sr * this.random.range(3, 8);
  }

  tick(): number {
    // Light arrives before sound.
    if (Math.floor(this.delay) === Math.floor(this.sr * 1.4)) this.strikes++;
    if (--this.delay <= 0) {
      this.delay = this.sr * this.random.range(this.gap[0], this.gap[1]);
      this.length = this.random.range(12, 18) * this.sr;
      this.age = 0;
      this.position = 0;
      this.roll = this.random.range(0.34, 0.62);
      this.reflection = this.random.range(0.12, 0.28);
      this.pan = this.random.range(-0.42, 0.42);
    }
    if (this.position >= 1) return 0;
    this.position = ++this.age / this.length;
    const p = this.position;
    const attack = ease(Math.min(1, p / 0.12));
    const remaining = 1 - p;
    const main = attack * remaining * remaining;
    const reflected = Math.max(0, 1 - Math.abs(p - this.roll) / this.reflection);
    const white = this.noise.tick();
    const bottom = this.bottom.tick(white);
    const lows = this.low.tick(white) - bottom;
    const detail = this.upper.tick(white) - bottom - lows;
    return this.distance.tick(lows * (4.9 * main + 1.46 * ease(reflected)) + detail * attack * remaining ** 4 * 0.43);
  }
}

export class StillWater implements BedSource {
  pan = 0;
  private readonly pink: ColoredNoise;
  private readonly bottom: Lowpass;
  private readonly cutoff: Lowpass;
  private readonly water: Drift;
  private phase = 0;
  private overtone = 0;

  constructor(private readonly kind: 'deepHum' | 'softHush', private readonly sr: number, seed: number) {
    this.pink = new ColoredNoise(sr, seed);
    this.bottom = new Lowpass(kind === 'deepHum' ? 15 : 58, sr);
    this.cutoff = new Lowpass(kind === 'deepHum' ? 138 : 2800, sr);
    this.water = new Drift(new Rng(seed + 1), sr, 4, 18);
  }

  tick(): number {
    const drift = this.water.tick();
    const pink = this.pink.tick();
    const band = this.cutoff.tick(pink) - this.bottom.tick(pink);
    this.pan = (drift - 0.5) * 0.19;
    if (this.kind === 'softHush') return band * (0.55 + drift * 0.13);
    this.phase += (31 + drift * 10) * TWO_PI / this.sr;
    this.overtone += (53 - drift * 7) * TWO_PI / this.sr;
    if (this.phase > TWO_PI) this.phase -= TWO_PI;
    if (this.overtone > TWO_PI) this.overtone -= TWO_PI;
    return Math.sin(this.phase) * (0.060 + 0.037 * drift)
      + Math.sin(this.overtone) * 0.023 + band * 0.76;
  }
}
