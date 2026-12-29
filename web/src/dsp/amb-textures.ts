import { Rng } from '../core/rng';
import { ColoredNoise, TWO_PI, WhiteNoise } from './primitives';
import { type BedSource, Drift, ease, Impact, Lowpass, pole } from './amb-primitives';

/** Nature is made of things that happen, and of the quiet between them. A steady bed of filtered noise under them would be
 * the Noise slider once more, so what lies under them here stays far down. */

/** One wave after another: it comes near, breaks, and runs back over the sand, darker as it goes, with a little fizz. */
export class Surf implements BedSource {
  pan = 0;
  private readonly random: Rng;
  private readonly body: Lowpass;
  private readonly bottom: Lowpass;
  private readonly foamBottom: Lowpass;
  private readonly noise: WhiteNoise;
  private readonly current: Drift;
  private readonly fizz: Impact[];
  private foam = 0;
  private soft = 0;
  private bright = 0;
  private due = 0;
  private turn = 0;
  private phase = 0;
  private period = 1;
  private size = 0;

  constructor(private readonly sr: number, seed: number) {
    this.random = new Rng(seed);
    this.noise = new WhiteNoise(seed + 1);
    this.body = new Lowpass(420, sr);
    this.bottom = new Lowpass(48, sr);
    this.foamBottom = new Lowpass(700, sr);
    this.current = new Drift(this.random, sr, 2, 8);
    this.fizz = Array.from({ length: 5 }, () => new Impact(sr));
    this.newWave();
    this.phase = this.random.range(0.1, 0.4);
  }

  private newWave(): void {
    this.period = this.sr * this.random.range(6, 11);
    this.size = this.random.range(0.62, 1);
  }

  tick(): number {
    this.phase += 1 / this.period;
    if (this.phase >= 1) {
      this.phase -= 1;
      this.newWave();
    }
    const p = this.phase, rise = Math.min(1, p / 0.36), fall = p < 0.36 ? 0 : (p - 0.36) / 0.64;
    const swell = p < 0.36 ? ease(rise) ** 2 : (1 - fall) ** 2.2, wash = p < 0.3 ? 0 : p < 0.38 ? ease((p - 0.3) / 0.08) : (1 - (p - 0.38) / 0.62) ** 2.6;
    const current = this.current.tick();
    this.pan = (current - 0.5) * 0.5 + (p - 0.4) * 0.3;
    // The foam opens as the wave breaks and closes while the water runs back.
    if (--this.due <= 0) { this.due = 64; this.bright = pole(700 + 3300 * wash, this.sr); }
    const white = this.noise.tick();
    const body = this.body.tick(white) - this.bottom.tick(white);
    this.foam += (white - this.foamBottom.tick(white) - this.foam) * this.bright;
    this.soft += (this.foam - this.soft) * this.bright;
    if (wash > 0.03 && fall > 0.12 && this.random.chance(26 * wash / this.sr)) {
      const voice = this.fizz[this.turn = (this.turn + 1) % this.fizz.length];
      if (!voice.left) voice.start(this.random.range(700, 2100), this.random.range(0.012, 0.04), this.random.range(0.03, 0.09) * this.size, 0.5, 0);
    }
    let fizz = 0;
    for (const voice of this.fizz) if (voice.left) fizz += voice.tick(0);
    return this.size * (body * (0.03 + swell * 1.15) + this.soft * wash * 0.5 + fizz);
  }
}

/** Quiet water against a boat or a stone: a soft lap, a round drop or two, and then nothing for a while. */
export class Lapping implements BedSource {
  pan = 0;
  private readonly random: Rng;
  private readonly noise: WhiteNoise;
  private readonly body: Lowpass;
  private readonly bottom: Lowpass;
  private readonly laps = Array.from({ length: 2 }, () => ({ age: 1, step: 0, size: 0 }));
  private readonly drops: Impact[];
  private next = 0;
  private drop = 0;
  private left = 0;
  private turn = 0;

  constructor(private readonly sr: number, seed: number) {
    this.random = new Rng(seed);
    this.noise = new WhiteNoise(seed + 1);
    this.body = new Lowpass(520, sr);
    this.bottom = new Lowpass(110, sr);
    this.drops = Array.from({ length: 4 }, () => new Impact(sr));
    this.next = sr * 0.3;
  }

  tick(): number {
    const r = this.random;
    if (--this.next <= 0) {
      const lap = this.laps.find((x) => x.age >= 1);
      if (lap) { lap.age = 0; lap.step = 1 / (this.sr * r.range(1.3, 2.4)); lap.size = r.range(0.55, 1); }
      this.pan = r.range(-0.55, 0.55);
      this.left = 1 + r.int(4);
      this.drop = this.sr * r.range(0.35, 0.8);
      this.next = this.sr * r.range(2.1, 4.4);
    }
    if (this.left > 0 && --this.drop <= 0) {
      const voice = this.drops[this.turn = (this.turn + 1) % this.drops.length], deep = r.next();
      if (!voice.left) voice.start(280 + 620 * deep * deep, r.range(0.07, 0.19), r.range(0.05, 0.13), r.range(0.25, 0.7), 0);
      this.left--;
      this.drop = this.sr * r.range(0.09, 0.42);
    }
    const white = this.noise.tick(), water = this.body.tick(white) - this.bottom.tick(white);
    let swell = 0.012, drops = 0;
    for (const lap of this.laps) if (lap.age < 1) {
      lap.age += lap.step;
      swell += lap.size * (lap.age < 0.3 ? ease(lap.age / 0.3) : Math.max(0, 1 - (lap.age - 0.3) / 0.7) ** 2);
    }
    for (const voice of this.drops) if (voice.left) drops += voice.tick(0);
    return water * swell * 1.1 + drops;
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
  private readonly warm: Lowpass;
  private round = 0;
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
    this.warm = new Lowpass(260, sr);
    this.drift = new Drift(this.random, sr, 0.7, 4.4);
    this.voices = Array.from({ length: kind === 'rain' ? 14 : kind === 'stream' ? 12 : 5 }, () => new Impact(sr));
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
        // Mostly small drops on leaves, and now and then a round one close by.
        const near = r.chance(0.07);
        if (available && near) voice.start(r.range(420, 820), r.range(0.05, 0.1), r.range(0.22, 0.42), 0.5, 0.05);
        else if (available) voice.start(2700 - size * 2000, 0.01 + size * 0.03, 0.05 + 0.27 * r.next() ** 2, 0.14, 0.3);
        this.next = this.sr * r.range(0.004, 0.05) / (0.7 + flow * 0.6);
        break;
      }
      case 'stream': {
        const size = r.next();
        if (available) voice.start(320 + 1150 * size * size, 0.04 + (1 - size) * 0.16, 0.05 + 0.25 * r.next() ** 1.5, r.range(0.2, 0.8), 0.04);
        this.next = this.sr * r.range(0.012, 0.13) / (0.45 + flow * 1.2);
        break;
      }
      case 'reef':
        if (available) voice.start(r.range(1650, 3650), r.range(0.005, 0.025), r.range(0.18, 0.46), 0.07, 0.22);
        if (this.cluster === 0 && r.chance(0.29)) this.cluster = 2 + r.int(4);
        this.next = this.sr * (this.cluster > 0 ? r.range(0.008, 0.045) : r.range(0.032, 0.32));
        if (this.cluster > 0) this.cluster--;
        break;
      case 'vinyl':
        if (available) voice.start(r.range(500, 2300), r.range(0.004, 0.02), 0.1 + 0.6 * r.next() ** 3, 0, 0.3);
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
      case 'rain': return band * (0.012 + 0.022 * flow) + this.body.tick(white) * 0.03 + impacts * 1.15;
      case 'stream': return low * (0.05 + 0.07 * flow) + band * 0.02 + impacts * 1.12;
      case 'reef': return this.body.tick(band) * (0.045 + 0.05 * flow) + impacts * 1.65;
      case 'vinyl': {
        // The groove comes round at 33 turns a minute: a low breath each time, and crackle.
        this.round += 1 / (this.sr * 1.8); if (this.round >= 1) this.round -= 1;
        const breath = ease(Math.max(0, 1 - Math.abs(this.round - 0.4) / 0.4));
        return this.warm.tick(this.pink.tick()) * (0.05 + 0.75 * breath) + impacts * 0.8;
      }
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

  constructor(private readonly sr: number, seed: number) {
    this.pink = new ColoredNoise(sr, seed);
    this.bottom = new Lowpass(15, sr);
    this.cutoff = new Lowpass(138, sr);
    this.water = new Drift(new Rng(seed + 1), sr, 4, 18);
  }

  tick(): number {
    const drift = this.water.tick();
    const pink = this.pink.tick();
    const band = this.cutoff.tick(pink) - this.bottom.tick(pink);
    this.pan = (drift - 0.5) * 0.19;
    this.phase += (31 + drift * 10) * TWO_PI / this.sr;
    this.overtone += (53 - drift * 7) * TWO_PI / this.sr;
    if (this.phase > TWO_PI) this.phase -= TWO_PI;
    if (this.overtone > TWO_PI) this.overtone -= TWO_PI;
    return Math.sin(this.phase) * (0.060 + 0.037 * drift)
      + Math.sin(this.overtone) * 0.023 + band * 0.76;
  }
}
