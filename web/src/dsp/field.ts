import { Rng } from '../core/rng';
import { pole } from './amb-primitives';

/** A real recording of nature on its way to the engine: both sides, sixteen bits. `gain` sets it as loud as the sound it stands for. */
export interface FieldSound { rate: number; gain: number; left: Int16Array; right: Int16Array }

/** Seconds: how long one stretch of the recording is heard, how long two of them overlap, and how long it takes to arrive. */
const STRETCH = [17, 41] as const, JOIN = 5, ARRIVE = 4;

/**
 * Plays a recording without end and never the same way twice: it wanders. A stretch from somewhere in it is heard, and before
 * that is over another one from somewhere else has come in, as loud together as one. The generated sound plays until the
 * recording is here, and goes out as it comes in.
 */
export class Field {
  /** How much of what is heard is the recording, 0..1. */
  share = 0;
  left = 0;
  right = 0;
  private sound?: FieldSound;
  private readonly random: Rng;
  private readonly heads = [{ at: 0, age: 0, long: 1, on: false }, { at: 0, age: 0, long: 1, on: false }];
  private readonly low = [0, 0, 0, 0, 0, 0];
  private readonly dc: number;
  private step = 1;
  private join = 1;
  private readonly arrive: number;

  constructor(private readonly sr: number, seed: number) { this.random = new Rng(seed); this.dc = pole(9, sr); this.arrive = 1 / (ARRIVE * sr); }

  /** Null: give the memory back. Only for one that is not heard. */
  load(sound: FieldSound | null): void {
    if (sound && sound.left.length < sound.rate * (JOIN * 2 + 4)) return;
    this.sound = sound ?? undefined; this.share = this.left = this.right = 0; this.low.fill(0);
    for (const h of this.heads) h.on = false;
    if (this.sound) { this.step = this.sound.rate / this.sr; this.join = JOIN * this.sr; this.begin(0, 0); }
  }
  /** One head goes to another place in the recording, as far from the other one as that is possible. */
  private begin(k: number, age: number): void {
    const size = this.sound!.left.length - 2, other = this.heads[1 - k], room = size / this.step;
    const long = Math.min(room, this.random.range(STRETCH[0], STRETCH[1]) * this.sr), last = Math.max(0, size - long * this.step);
    let at = 0, best = -1;
    for (let i = 0; i < 4; i++) { const p = this.random.next() * last, far = other.on ? Math.abs(p - other.at) : 1; if (far > best) { best = far; at = Math.floor(p); } }
    const h = this.heads[k]; h.at = at; h.age = age; h.long = long; h.on = true;
  }

  /** `filter`: how open the place lets it sound, as in the mix. */
  tick(filter: number): void {
    const s = this.sound; if (!s) return;
    if (this.share < 1) this.share = Math.min(1, this.share + this.arrive);
    let l = 0, r = 0;
    for (let k = 0; k < 2; k++) {
      const h = this.heads[k]; if (!h.on) continue;
      const left = h.long - h.age, up = h.age < this.join ? Math.sin(h.age / this.join * Math.PI / 2) : 1, down = left < this.join ? Math.sin(Math.max(0, left) / this.join * Math.PI / 2) : 1;
      const i = h.at | 0, f = h.at - i, g = up * down / 32768;
      l += (s.left[i] + (s.left[i + 1] - s.left[i]) * f) * g; r += (s.right[i] + (s.right[i + 1] - s.right[i]) * f) * g;
      h.at += this.step; h.age++;
      if (left <= this.join && !this.heads[1 - k].on) this.begin(1 - k, 0);
      if (h.age >= h.long) h.on = false;
    }
    const p = this.low, d = this.dc;
    p[0] += (l - p[0]) * filter; p[1] += (p[0] - p[1]) * filter; p[2] += (p[1] - p[2]) * d;
    p[3] += (r - p[3]) * filter; p[4] += (p[3] - p[4]) * filter; p[5] += (p[4] - p[5]) * d;
    const g = s.gain * Math.sin(this.share * Math.PI / 2);
    this.left = (p[1] - p[2]) * g; this.right = (p[4] - p[5]) * g;
  }
  /** What is left of the generated sound. */
  get rest(): number { return this.share === 0 ? 1 : this.share === 1 ? 0 : Math.cos(this.share * Math.PI / 2); }
}
