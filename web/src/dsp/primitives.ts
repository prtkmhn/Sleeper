// Small DSP building blocks. No allocation inside per-sample methods.
// The Swift port (ios/LullCore/Sources/LullCore/DSP.swift) mirrors these line for line.

import type { NoiseColor } from '../core/types';

export const TWO_PI = Math.PI * 2;

/** PolyBLEP correction for band-limited saw. */
export function polyBlep(t: number, dt: number): number {
  if (t < dt) {
    const x = t / dt;
    return x + x - x * x - 1;
  }
  if (t > 1 - dt) {
    const x = (t - 1) / dt;
    return x * x + x + x + 1;
  }
  return 0;
}

/** Topology-preserving state variable filter (Simper). */
export class Svf {
  private ic1 = 0;
  private ic2 = 0;
  private g = 0;
  private k = 1;
  private a1 = 0;
  private a2 = 0;
  private a3 = 0;
  lp = 0;
  bp = 0;
  hp = 0;
  constructor(private sr: number) {}
  set(cutoff: number, q: number): void {
    const c = Math.min(cutoff, this.sr * 0.45);
    this.g = Math.tan((Math.PI * c) / this.sr);
    this.k = 1 / q;
    this.a1 = 1 / (1 + this.g * (this.g + this.k));
    this.a2 = this.g * this.a1;
    this.a3 = this.g * this.a2;
  }
  tick(v0: number): void {
    const v3 = v0 - this.ic2;
    const v1 = this.a1 * this.ic1 + this.a2 * v3;
    const v2 = this.ic2 + this.a2 * this.ic1 + this.a3 * v3;
    this.ic1 = 2 * v1 - this.ic1;
    this.ic2 = 2 * v2 - this.ic2;
    this.lp = v2;
    this.bp = v1;
    this.hp = v0 - this.k * v1 - v2;
  }
  reset(): void {
    this.ic1 = 0;
    this.ic2 = 0;
  }
}

/** One-pole lowpass, also used as a parameter smoother. */
export class OnePole {
  y = 0;
  private a = 0;
  constructor(sr: number, hz: number) {
    this.setHz(sr, hz);
  }
  setHz(sr: number, hz: number): void {
    this.a = Math.exp((-TWO_PI * hz) / sr);
  }
  tick(x: number): number {
    this.y = x + this.a * (this.y - x);
    return this.y;
  }
}

/** White noise from a xorshift32 so it is identical on every platform. */
export class WhiteNoise {
  private s: number;
  constructor(seed: number) {
    this.s = (seed >>> 0) || 0x9e3779b9;
  }
  tick(): number {
    let x = this.s;
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    this.s = x;
    return (x / 4294967296) * 2 - 1;
  }
}

/** Nine noise colours from one white source. Output roughly normalised to similar loudness. */
export class ColoredNoise {
  private w: WhiteNoise;
  // pink (Paul Kellet economy)
  private b0 = 0;
  private b1 = 0;
  private b2 = 0;
  private b3 = 0;
  private b4 = 0;
  private b5 = 0;
  private b6 = 0;
  private brown = 0;
  private lastW = 0;
  private lastPink = 0;
  private f1: Svf;
  private f2: Svf;
  color: NoiseColor = 'pink';
  constructor(sr: number, seed: number) {
    this.w = new WhiteNoise(seed);
    this.f1 = new Svf(sr);
    this.f2 = new Svf(sr);
    this.setColor('pink');
  }
  setColor(c: NoiseColor): void {
    this.color = c;
    if (c === 'green') this.f1.set(500, 0.7);
    if (c === 'grey') {
      this.f1.set(220, 0.6); // low lift
      this.f2.set(7000, 0.6); // high lift
    }
    if (c === 'deep') this.f1.set(140, 0.6);
    if (c === 'soft') this.f1.set(1800, 0.6);
  }
  private pink(): number {
    const white = this.w.tick();
    this.b0 = 0.99886 * this.b0 + white * 0.0555179;
    this.b1 = 0.99332 * this.b1 + white * 0.0750759;
    this.b2 = 0.969 * this.b2 + white * 0.153852;
    this.b3 = 0.8665 * this.b3 + white * 0.3104856;
    this.b4 = 0.55 * this.b4 + white * 0.5329522;
    this.b5 = -0.7616 * this.b5 - white * 0.016898;
    const p = this.b0 + this.b1 + this.b2 + this.b3 + this.b4 + this.b5 + this.b6 + white * 0.5362;
    this.b6 = white * 0.115926;
    this.lastW = white;
    return p * 0.11;
  }
  private brownTick(): number {
    const white = this.w.tick();
    this.brown = (this.brown + 0.02 * white) / 1.02;
    this.lastW = white;
    return this.brown * 3.5;
  }
  tick(): number {
    switch (this.color) {
      case 'white':
        return this.w.tick() * 0.5;
      case 'pink':
        return this.pink();
      case 'brown':
        return this.brownTick();
      case 'blue': {
        const p = this.pink();
        const d = p - this.lastPink;
        this.lastPink = p;
        return d * 1.6;
      }
      case 'violet': {
        const w = this.w.tick();
        const d = w - this.lastW;
        this.lastW = w;
        return d * 0.32;
      }
      case 'grey': {
        const p = this.pink();
        this.f1.tick(p);
        this.f2.tick(p);
        return (p * 0.6 + this.f1.lp * 1.1 + this.f2.hp * 0.9) * 0.8;
      }
      case 'green': {
        const p = this.pink();
        this.f1.tick(p);
        return this.f1.bp * 2.2;
      }
      case 'deep': {
        const b = this.brownTick();
        this.f1.tick(b);
        return this.f1.lp * 1.4;
      }
      case 'soft': {
        const p = this.pink();
        this.f1.tick(p);
        return this.f1.lp * 1.5;
      }
    }
  }
}

/** A single delay line with fractional read. */
export class DelayLine {
  private buf: Float32Array;
  private w = 0;
  constructor(len: number) {
    this.buf = new Float32Array(len);
  }
  write(x: number): void {
    this.buf[this.w] = x;
    this.w = (this.w + 1) % this.buf.length;
  }
  read(delay: number): number {
    const len = this.buf.length;
    let r = this.w - delay;
    while (r < 0) r += len;
    const i = Math.floor(r);
    const f = r - i;
    const a = this.buf[i % len];
    const b = this.buf[(i + 1) % len];
    return a + (b - a) * f;
  }
}

/**
 * 8-line feedback delay network reverb with damping and slow modulation.
 * Long, soft, and dense — the space every Lull sound lives in.
 */
export class FdnReverb {
  private lines: DelayLine[] = [];
  private lens: number[];
  private damp: OnePole[] = [];
  private out = new Float64Array(8);
  private pre: DelayLine;
  private modPhase = 0;
  private modInc: number;
  feedback = 0.86;
  constructor(private sr: number) {
    const base = [1559, 1787, 2003, 2269, 2459, 2687, 2903, 3121];
    const scale = sr / 44100;
    this.lens = base.map((b) => Math.round(b * scale * 1.35));
    for (const l of this.lens) {
      this.lines.push(new DelayLine(l + 64));
      this.damp.push(new OnePole(sr, 5200));
    }
    this.pre = new DelayLine(Math.round(sr * 0.05));
    this.modInc = (TWO_PI * 0.13) / sr;
  }
  setDamping(hz: number): void {
    for (const d of this.damp) d.setHz(this.sr, hz);
  }
  /** Mono in, stereo out written into the given 2-slot array. */
  tick(input: number, outLR: Float64Array): void {
    this.pre.write(input);
    const x = this.pre.read(this.sr * 0.025);
    this.modPhase += this.modInc;
    if (this.modPhase > TWO_PI) this.modPhase -= TWO_PI;
    const m = Math.sin(this.modPhase) * 6;
    const o = this.out;
    for (let i = 0; i < 8; i++) {
      const d = this.lens[i] + (i % 2 === 0 ? m : -m);
      o[i] = this.damp[i].tick(this.lines[i].read(d));
    }
    // Householder mixing: y = x - 2/N * sum
    let sum = 0;
    for (let i = 0; i < 8; i++) sum += o[i];
    const h = sum * 0.25;
    for (let i = 0; i < 8; i++) {
      this.lines[i].write(x * 0.35 + (o[i] - h) * this.feedback);
    }
    outLR[0] = (o[0] + o[2] + o[4] + o[6]) * 0.5;
    outLR[1] = (o[1] + o[3] + o[5] + o[7]) * 0.5;
  }
}

/** Gentle saturating limiter so nothing ever clips harshly. */
export function softClip(x: number): number {
  if (x > 1.5) return 1;
  if (x < -1.5) return -1;
  return x - (4 / 27) * x * x * x;
}

/** Equal-power pan. p in -1..1. Writes gains into out[0], out[1]. */
export function panGains(p: number, out: Float64Array): void {
  const a = ((p + 1) * Math.PI) / 4;
  out[0] = Math.cos(a);
  out[1] = Math.sin(a);
}
