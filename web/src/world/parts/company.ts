// Company: what two animals do when they meet. They come together face to face, then swim side by side, one behind the
// other, round each other, or take turns at chasing, and part again. All of it slow, and only ever a place to swim to.
import { add, cross, norm, scale, sub, type V3 } from '../math';
import { drift } from './motion';

const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export type Together = 'side' | 'follow' | 'circle' | 'chase';

export interface Guest {
  pos: V3; heading: V3; speed: number;
  /** Its length, or the width of its shoal. */
  own: number;
  /** Many little ones at once: they go round a body, never across its back. */
  cloud?: boolean;
}
export interface Glass { right: V3; up: V3; fwd: V3; /** The widest circle this window has room for. */ room: number }

/** How long they look at each other before they swim off together. */
export const HELLO = 5;
/** A chase changes sides after this long. */
export const TURNS = 8;

/** What suits these two. A big one is followed or escorted; two quick ones play; whoever drifts goes round and round. */
export function pick(ratio: number, quick: boolean, floats: boolean, gentle: boolean, last: Together | undefined, roll: number): Together {
  let fits: Together[] = floats ? ['circle'] : ratio > 1.8 ? ['follow', 'side'] : quick && !gentle ? ['chase', 'side', 'circle'] : ['side', 'circle', 'follow'];
  if (fits.length > 1) fits = fits.filter((k) => k !== last);
  return fits[Math.min(fits.length - 1, Math.floor(roll * fits.length))];
}

/**
 * Where one of the two wants to be, `age` seconds after they saw each other; undefined where it keeps to its own way.
 * `lead` is the bigger one, and `side` is 1 when it was to the right of the other on the glass.
 */
export function beside(kind: Together, lead: boolean, side: number, age: number, turn: number, me: Guest, mate: Guest, at: V3, glass: Glass): V3 | undefined {
  const way = (lead ? side : -side), both = (me.own + mate.own) * .5;
  if (age < HELLO) {
    // A giant does not turn round for a little one: that one comes up to its eye.
    if (lead && me.own > mate.own * 1.8) return undefined;
    if (mate.own > me.own * 1.8) {
      const out = norm(cross(mate.heading, [0, 1, 0]));
      return add(mate.pos, add(scale(mate.heading, mate.speed * 1.2 + mate.own * .34), add(scale(out, side * (mate.own * .22 + me.own * .5 + 1)), [0, .4 * Math.sin(age * 1.7), 0])));
    }
    // Nose to nose with a little water between them. The small one bobs.
    const gap = Math.min(glass.room, both * .55 + 1.4), nod = lead ? .15 : .5;
    return add(at, add(scale(glass.right, way * gap), scale(glass.up, nod * Math.sin(age * 1.7))));
  }
  const t = age - HELLO;
  if (kind === 'side' || kind === 'follow') {
    if (lead) return undefined;
    const ahead = scale(mate.heading, mate.speed * 1.2), out = norm(cross(mate.heading, [0, 1, 0]));
    // Over to the other shoulder once in a while.
    const over = me.cloud ? side : Math.tanh(2.5 * Math.sin(t * .16 + (side > 0 ? .5 : 2.6)));
    const along = kind === 'follow' ? -(mate.own * .5 + me.own * .6 + .8) : mate.own * .06;
    const off = kind === 'follow' && !me.cloud ? .25 * over : over;
    return add(mate.pos, add(ahead, add(scale(mate.heading, along),
      add(scale(out, off * (mate.own * .3 + me.own * .5 + .8)), [0, (kind === 'follow' ? -.1 : .12 * (1 - over * over) + .05) * mate.own + .4 * drift(side * 3, t * .3), 0]))));
  }
  if (kind === 'chase') {
    const first = Math.floor(t / TURNS) % 2 === 0, runs = first !== lead;
    if (!runs) return sub(add(mate.pos, scale(mate.heading, mate.speed * .5)), scale(mate.heading, me.own * .4 + mate.own * .5 + .6));
    const R = clamp(both * .7 + 3, 3, glass.room), a = turn * 2.1 + (side > 0 ? 0 : Math.PI);
    return add(at, add(scale(glass.right, R * Math.cos(a)), add(scale(glass.fwd, R * .8 * Math.sin(a)), scale(glass.up, R * .32 * Math.sin(a * 2)))));
  }
  const R = clamp(both * .5 + 1.4, 2, glass.room), a = turn + (way > 0 ? 0 : Math.PI);
  return add(at, add(scale(glass.right, R * Math.cos(a)), add(scale(glass.fwd, R * Math.sin(a)), scale(glass.up, .5 * Math.sin(a * .8)))));
}

/** How much one wants to get there: a chase is a game, the rest is an amble. */
export const haste = (kind: Together, age: number): number => age < HELLO ? .2 : kind === 'chase' ? .42 : kind === 'circle' ? 0 : .28;

/** Now and then one of a family swims once round its leader. `k` is how far it has left its place, `out` where it then is. */
export class Frolic {
  who = 0; k = 0;
  private from = -1; private long = 7; private next: number;
  constructor(seed: number) { this.next = 6 + 5 * Math.abs(drift(seed, 1.3)); }
  /** Moves it on; `n` is how many companions there are. */
  step(time: number, n: number, free: boolean, gentle: boolean, roll: () => number): void {
    if (this.from < 0) {
      if (!free || !n || time < this.next) { this.k = 0; return; }
      this.from = time; this.who = 1 + Math.min(n - 1, Math.floor(roll() * n)); this.long = gentle ? 13 : 7.5;
    }
    const u = (time - this.from) / this.long;
    if (u >= 1 || !free) { this.from = -1; this.k = 0; this.next = time + (gentle ? 14 : 8) + 8 * roll(); return; }
    this.u = u; this.k = Math.sin(Math.PI * u) ** .7;
  }
  private u = 0;
  spot(leader: Guest, own: number): V3 {
    const out = norm(cross(leader.heading, [0, 1, 0])), up = cross(out, leader.heading), a = this.u * Math.PI * 2 + (this.who % 2 ? 0 : Math.PI);
    const R = leader.own * .32 + own * .45 + .7;
    return add(leader.pos, add(scale(leader.heading, leader.speed * 1.1 + leader.own * .2 * Math.sin(a)), add(scale(out, R * Math.cos(a)), scale(up, R * .75 * Math.sin(a)))));
  }
}
