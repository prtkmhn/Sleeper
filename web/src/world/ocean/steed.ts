// The one that carries you. Any of the riders' animals (kinds.ts): it swims by its own strokes on the beat of the music, and when you choose
// another one, this one dives away under you while the other comes up from below and behind. You float between them for a moment, and nobody is
// ever gone before the next one is there.
import type { V3 } from '../math';
import type { Value } from '../ride/gl';
import { clamp, ease, mix } from '../ride/sky';
import { gaitOf, hubsOf, type Moves, skin } from './gaits';
import { KIND, type Ride, rideOf, RIDES, type Species } from './kinds';

/** These strokes are made with the fins, so there the beat of the music is; with all others it is in the body. */
const FINS = new Set(['flight', 'wing', 'fly', 'lion', 'four', 'cross', 'mola', 'ribbon', 'arms', 'squid']);
/** Seconds until another one carries you. */
const CHANGE = 2.6;
const TAU = 2 * Math.PI;

export interface Going { /** Where the music is in its stroke, how wide it beats, how fast it is, 0..1. */ stroke: number; reach: number; fast: number; /** 0 calm .. 1 full, 0..1 it rests, metres a second. */ full: number; rest: number; speed: number; /** -1..1 */ turn: number; /** Over the clouds. */ sky: boolean }

export class Steed {
  readonly ride: Ride; readonly kind: Species; readonly m: Moves; readonly u: Record<string, Value>;
  /** Where its body and its fins are in their strokes. */
  stroke = 0; beat = 0;
  /** 0 it is only coming .. 1 it carries you. Where it is meanwhile, seen from where it will be, and how steeply it rises. */
  up = 1; off: V3 = [0, 0, 0]; nod = 0;
  private had = 0; private laid = 0; private spread = 0; private squeeze = 0; private side = Math.random() < .5 ? -1 : 1;

  constructor(id: string, comes = false) {
    this.ride = rideOf(id) ?? RIDES[0]; const k = this.kind = KIND[this.ride.id]; if (comes) this.up = 0;
    this.m = { gait: gaitOf(k.gait), K: [0, 0, k.side, 0], wave: k.wave, act: [0, 0, 0, 0], hub: k.hub ?? hubsOf(k.body, k.gait), ph: 0 };
    this.u = { gait: this.m.gait, K: this.m.K, wave: k.wave, act: this.m.act, hub: this.m.hub, ph: 0, S: this.ride.size, A: 1, bow: [0, 0], turnHead: [0, 0, 0], dry: k.gait === 'flight' ? 1 : 0 };
  }
  get body(): string { return this.kind.body; }
  /** How quickly it beats by itself, radians a second. */
  get rate(): number { const [, , tail, fin] = this.kind.swim; return FINS.has(this.kind.gait) ? fin : tail; }

  step(dt: number, o: Going): void {
    const { m, kind } = this, [tail, fin, rt, rf] = kind.swim, fins = FINS.has(kind.gait); let on = o.stroke - this.had; if (on < 0) on += TAU * 64; if (on > 3) on = 0; this.had = o.stroke;
    this.stroke = (this.stroke + (fins ? on * rt / rf : on)) % (TAU * 512); this.beat = (this.beat + (fins ? on : on * rf / rt)) % (TAU * 512);
    const hard = o.reach * (.8 + .45 * o.full + .25 * Math.abs(o.turn)) * (1 - .45 * o.rest), k = Math.min(1, dt * 3), f = this.beat / TAU % 1, jet = kind.way === 'jet';
    this.laid += (clamp((o.speed - 3.2) / 3.5) * (kind.gait === 'cruise' ? .7 : .45) - this.laid) * k; this.spread += ((kind.sail || kind.gait === 'sail' && o.sky ? 1 : jet && f > .6 ? .45 * Math.sin(Math.PI * (f - .6) / .4) : 0) - this.spread) * Math.min(1, dt * 5); this.squeeze += ((jet && f < .3 ? Math.sin(Math.PI * f / .3) : 0) - this.squeeze) * Math.min(1, dt * 12);
    m.K[0] = tail * hard; m.K[1] = fin * Math.min(1.15, .30 + .62 * hard); m.K[3] = this.beat; m.ph = this.u.ph = this.stroke; m.act[0] = this.laid; m.act[1] = this.squeeze; m.act[2] = this.spread; m.act[3] = clamp(o.turn, -1, 1);
    if (kind.gait === 'flight') {
      const burst = Math.max(0, Math.cos(this.stroke * .37));
      m.K[1] = .085 + .44 * burst ** 4 + .16 * Math.abs(o.turn);
      m.K[3] = this.stroke * 2.65;
    }
    if (this.up < 1) {
      this.up = Math.min(1, this.up + dt / CHANGE); const e = 1 - ease(clamp(this.up / .74));
      this.off[0] = this.side * 1.1 * Math.sin(Math.PI * e) * e; this.off[1] = -1.9 * e; this.off[2] = 5.2 * e * e; this.nod = .55 * Math.sin(Math.PI * clamp(e * 1.15));
    }
  }
  /** How much of your seat is already on this one, and how high you float meanwhile. */
  get seated(): number { return ease(clamp((this.up - .36) / .38)); }
  get float(): number { return .22 * Math.sin(Math.PI * clamp(this.up / .8)); }
  /** Where a point of its skin is now, in body lengths. `fin`: the end of a fin. */
  at(p: readonly number[], arc: readonly number[], fin = false): V3 { return skin(p, this.m, arc, fin); }
}
/** How large the one under you is, while one follows the other. */
export const between = (from: number, to: Steed) => mix(from, to.ride.size, ease(to.up));
