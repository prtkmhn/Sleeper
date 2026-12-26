// How a great animal turns. The head goes first, at once; the body follows and banks into the turn, it slides to that side of
// the picture, the tail comes after, and the view and the way ahead swing round last of all. A song that begins turns it the
// same way, for a moment. When the hand lifts, everything settles softly, and nothing here can ever swing over or jump.
import { clamp } from './sky';

/** How quickly this animal answers, 1 for the first whale: small and quick ones sooner, the largest later. `rate`: how fast it beats. */
export const agility = (size: number, rate: number) => clamp((Math.max(.2, rate) / 1.15) ** .35 * (3.7 / size) ** .5, .6, 1.5);

/** Where something is, and how fast it moves. */
type Spring = [number, number];
/** Goes to a goal as something heavy does: it speeds up, and slows down before it arrives. Worked out exactly, so a late picture never shakes it. */
export function spring(s: Spring, goal: number, w: number, dt: number): void {
  const off = s[0] - goal, t = (s[1] + w * off) * dt, e = Math.exp(-w * dt);
  s[1] = (s[1] - w * t) * e; s[0] = goal + (off + t) * e;
}

/** Seconds a new song turns you, and how far. */
const NUDGE = 1.5, FAR = .85;

export class Helm {
  /** Everything here goes from -1, hard left, to 1, hard right. */
  head = 0;
  private yaw_: Spring = [0, 0]; private bank_: Spring = [0, 0]; private side_: Spring = [0, 0]; private tail_: Spring = [0, 0]; private view_: Spring = [0, 0];
  private dir = 0; private t = 1;

  get yaw() { return this.yaw_[0]; }
  get bank() { return this.bank_[0]; }
  /** Where it is on the glass, and how quickly it slides there. */
  get side() { return this.side_[0]; }
  get drift() { return this.side_[1]; }
  get tail() { return this.tail_[0]; }
  /** The view and the way ahead. */
  get view() { return this.view_[0]; }
  get moving() { return this.t < 1 || Math.abs(this.head) + Math.abs(this.side) + Math.abs(this.view) + Math.abs(this.drift) > .012; }

  /** A new song: a short turn to that side. */
  nudge(dir: number): void { this.dir = Math.sign(dir); this.t = 0; }

  /** `hand`: where the finger holds it, null when it does not. `quick`: see `agility`. */
  step(dt: number, hand: number | null, quick: number): void {
    const push = this.t < 1 ? this.dir * FAR * Math.sin(Math.PI * this.t) ** 1.5 : 0, goal = clamp((hand ?? 0) + push, -1, 1), held = hand !== null || this.t < 1, k = quick * (held ? 1 : .62);
    this.t = Math.min(1, this.t + dt / NUDGE);
    this.head += (goal - this.head) * (1 - Math.exp(-dt * (held ? 13 : 4.5) * quick));
    spring(this.yaw_, goal, 7 * k, dt); spring(this.bank_, goal, 5.6 * k, dt); spring(this.side_, goal, 5 * k, dt); spring(this.tail_, goal, 3.2 * k, dt); spring(this.view_, goal, 2.4 * Math.sqrt(k), dt);
  }
}
