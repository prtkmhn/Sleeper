import { Rng } from '../core/rng';
import { TWO_PI } from './primitives';

export interface BedSource {
  tick(): number;
  pan: number;
}

export function pole(hz: number, sampleRate: number): number {
  return 1 - Math.exp(-TWO_PI * hz / sampleRate);
}

export function ease(t: number): number {
  return t * t * (3 - 2 * t);
}

export class Lowpass {
  private value = 0;
  private readonly coefficient: number;

  constructor(hz: number, sr: number) {
    this.coefficient = pole(hz, sr);
  }

  tick(input: number): number {
    this.value += (input - this.value) * this.coefficient;
    return this.value;
  }
}

/** Nonperiodic smooth drift. Duration and destination are redrawn independently. */
export class Drift {
  private position = 1;
  private step = 0;
  private from: number;
  private to: number;

  constructor(
    private readonly random: Rng,
    private readonly sr: number,
    private readonly minSeconds: number,
    private readonly maxSeconds: number,
  ) {
    this.from = this.to = random.next();
  }

  tick(): number {
    if (this.position >= 1) {
      this.position = 0;
      this.from = this.to;
      this.to = this.random.next();
      this.step = 1 / (this.sr * this.random.range(this.minSeconds, this.maxSeconds));
    }
    this.position += this.step;
    return this.from + (this.to - this.from) * ease(Math.min(1, this.position));
  }
}

/** Reusable zero-start, zero-end impact or bubble with an optional upward pitch contour. */
export class Impact {
  left = 0;
  private phase = 0;
  private step = 0;
  private pitchRise = 0;
  private envelope = 0;
  private attenuation = 0;
  private duration = 1;
  private attack = 1;
  private noise = 0;

  constructor(private readonly sr: number) {}

  start(hz: number, seconds: number, gain: number, rise = 0, noise = 0): void {
    this.left = this.duration = Math.max(4, Math.round(seconds * this.sr));
    this.phase = 0;
    this.step = TWO_PI * Math.min(hz, this.sr * 0.3) / this.sr;
    this.pitchRise = this.step * rise / this.duration;
    this.envelope = gain;
    this.attenuation = Math.exp(-4.5 / this.duration);
    this.attack = Math.min(Math.round(this.sr * 0.004), this.duration * 0.25);
    this.noise = noise;
  }

  tick(filteredNoise: number): number {
    if (this.left === 0) return 0;
    const age = this.duration - this.left;
    const edge = Math.min(1, age / this.attack, (this.left - 1) / (this.duration * 0.2));
    const result = (Math.sin(this.phase) * (1 - this.noise) + filteredNoise * this.noise) * this.envelope * edge;
    this.phase += this.step;
    if (this.phase >= TWO_PI) this.phase -= TWO_PI;
    this.step += this.pitchRise;
    this.envelope *= this.attenuation;
    this.left--;
    return result;
  }
}
