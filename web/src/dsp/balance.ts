import { atPower, shareAtRest } from '../core/nature-curve';
import { ColoredNoise } from './primitives';
import type { NatureName } from '../core/mix';
import type { NoiseColor } from '../core/types';

// Stereo K-weighted measurements of the filtered seeded generators at 24 and 48 kHz.
// Their spectra change with rate, particularly the leaky integrator for brown.
const floor: Record<NoiseColor, [number, number]> = {
  white: [-16.35, -19.89], pink: [-21.89, -22.16], brown: [-21.99, -20.88],
  blue: [-20.67, -26.15], violet: [-18.32, -25.46], grey: [-24.99, -25.38],
  green: [-23.83, -23.78], deep: [-23.44, -24.11], soft: [-20.91, -20.91],
};
/** The Noise slider: heard from the first quarter on, and as loud as ever at the top. */
export const noiseLevel = (v: number) => Math.max(0, v) ** 1.2;
/** The Animals slider, 0..2: silent, the balance the songs start with at a half, and on without a stop to in front of the music. */
export const animalsGain = (v: number) => v <= .5 ? 1.24 * Math.max(0, v) : .62 * (2 / .62) ** ((v - .5) / 1.5);
export const dbGain = (db: number) => 10 ** (db / 20);
export function noiseGain(color: NoiseColor, sr: number) {
  const [low, high] = floor[color], measured = low + (high - low) * Math.log2(sr / 24000);
  return .4 * dbGain(-19.65 - measured);
}

// Gain for one open source. Further down the fader preserve the written
// proportions, dividing power between the layers rather than adding peaks.
export const sourceGain: Record<NatureName, number> = {
  waves: 4.54, rain: 11.45, wind: 1.46, birds: 4.6, stream: 8.28, thunder: 6.25,
  fire: 1.85, crickets: 3.87, gulls: 4.3, reef: 14.43, whaleSong: 4.7,
  whaleClicks: 6, deepHum: 8.4, softHush: 7.78, vinyl: 10.62,
};
// Broadband textures lose low-frequency energy with rising sample rate.
// The level correction is computed at control changes, never per sample.
const rateLift: Partial<Record<NatureName, number>> = {
  waves: 2.94, rain: 0.68, stream: -0.47, thunder: 2.6, reef: 0.87, softHush: 3.01, vinyl: 0.06,
};
export function natureGain(name: NatureName, value: number, written: Readonly<Record<string, number>>, sr = 24000) {
  const own = written[name];
  let total = 0;
  if (own) for (const key in written) total += written[key];
  const rest = shareAtRest(own ? own / total : 1);
  return sourceGain[name] * dbGain((rateLift[name] ?? 0) * Math.log2(sr / 24000)) * atPower(value, rest);
}

// K-weighting for a running estimate of the accompaniment's energy. The
// analysis never enters the audible path. Two transposed biquads per channel.
class Filter {
  private z1 = 0;
  private z2 = 0;
  constructor(private b0: number, private b1: number, private b2: number, private a1: number, private a2: number) {}
  tick(x: number) {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }
}
class Ear {
  private shelf: Filter;
  private low: Filter;
  constructor(sr: number) {
    const w = 2 * Math.PI * 1681.97 / sr, A = 10 ** .1, c = Math.cos(w);
    const r = Math.sqrt(A) * Math.sin(w) / .7072, a = A + 1 - (A - 1) * c + r;
    this.shelf = new Filter(A * (A + 1 + (A - 1) * c + r) / a, -2 * A * (A - 1 + (A + 1) * c) / a,
      A * (A + 1 + (A - 1) * c - r) / a, 2 * (A - 1 - (A + 1) * c) / a, (a - 2 * r) / a);
    const v = 2 * Math.PI * 38.1 / sr, d = Math.cos(v), k = 1 + Math.sin(v), b = (1 + d) / (2 * k);
    this.low = new Filter(b, -2*b, b, -2*d/k, (2-k)/k);
  }
  power(x: number) {
    const y = this.low.tick(this.shelf.tick(x));
    return y*y;
  }
}

/** Compare the four players at their reference distance against the music.
 * Accumulate energy across a phrase. Ignore silence and let user gestures,
 * individual distances and Calm to Full act outside the feedback loop. */
export class Balance {
  private ml: Ear; private mr: Ear; private al: Ear; private ar: Ear;
  private remaining = 0;
  private m = 0; private a = 0;
  private music = .013; private animals = .0026;
  private seconds = 1;
  private heard = .0026;
  private target = 1;
  gain = 1;
  constructor(private sr: number) {
    this.ml = new Ear(sr); this.mr = new Ear(sr); this.al = new Ear(sr); this.ar = new Ear(sr);
    this.remaining = Math.round(sr * .2);
  }
  tick(l: number, r: number, left: number, right: number) {
    this.m += this.ml.power(l) + this.mr.power(r);
    this.a += this.al.power(left) + this.ar.power(right);
    if (--this.remaining <= 0) {
      const n = this.remaining = Math.round(this.sr * .2);
      if (this.m > n * .0002 && this.a > n * .00004) {
        this.seconds = Math.min(10, this.seconds + .2);
        this.music += (this.m / n - this.music) * .2 / this.seconds;
        this.animals += (this.a / n - this.animals) * .2 / this.seconds;
        // Correct a sustained error without chasing attacks or lifting rests.
        this.heard += (this.a / n * this.gain ** 2 - this.heard) * .2 / this.seconds;
        const wanted = .19 * this.music, error = Math.max(.56, Math.min(1.78, wanted / this.heard));
        this.target = Math.max(.55, Math.min(1.72, Math.sqrt(wanted / this.animals) * error));
      }
      this.m = this.a = 0;
    }
    this.gain += (this.target - this.gain) / (1.3 * this.sr);
  }
}

/** Keep the outgoing colour running until the incoming one takes its place.
 * Only the active generators advance. A new touch starts from today's gains. */
export class NoiseFader {
  left = 0;
  right = 0;
  // Limit the upper edge of masking noise before the volume ramp. Two
  // cascaded poles keep the spectrum soft even on 48 kHz devices.
  private l1 = 0; private l2 = 0;
  private r1 = 0; private r2 = 0;
  private readonly pole: number;
  private channels: { l: ColoredNoise; r: ColoredNoise; trim: number; color: NoiseColor; power: number }[] = [];
  private target: NoiseColor = 'pink';
  constructor(private sr: number, private seed: number) {
    this.pole = 1 - Math.exp(-2 * Math.PI * 6400 / sr);
  }
  choose(color: NoiseColor) {
    this.target = color;
    if (this.channels.some(c => c.color === color)) return;
    const index = this.channels.length;
    const l = new ColoredNoise(this.sr, this.seed * 7 + index * 103 + 1);
    const r = new ColoredNoise(this.sr, this.seed * 7 + index * 103 + 2);
    l.setColor(color); r.setColor(color);
    this.channels.push({ l, r, color, trim: noiseGain(color, this.sr), power: index ? 0 : 1 });
  }
  tick(gain: number) {
    let l = 0, r = 0;
    for (let i = 0; i < this.channels.length; i++) {
      const c = this.channels[i], want = +(c.color === this.target);
      if (want !== c.power) {
        c.power += (want - c.power) * 25 / this.sr;
        if (Math.abs(want - c.power) < 1e-6) c.power = want;
      }
      if (!c.power) continue;
      const g = c.trim * Math.sqrt(c.power);
      l += c.l.tick() * g; r += c.r.tick() * g;
    }
    this.l1 += (l - this.l1) * this.pole;
    this.r1 += (r - this.r1) * this.pole;
    this.l2 += (this.l1 - this.l2) * this.pole;
    this.r2 += (this.r1 - this.r2) * this.pole;
    this.left = this.l2 * gain; this.right = this.r2 * gain;
  }
}
