// The animals you meet. They come out of the haze, swim with you for a while, and go on. Touch one and it joins you: it takes a
// place beside you and adds its note to the song. Touch it again and it waves goodbye.
import type { V3 } from '../math';
import type { Friend } from './realm';
import { clamp } from './sky';

export type Going = 'coming' | 'near' | 'with' | 'going';
export interface Pal {
  id: number; who: Friend; going: Going;
  /** Its place in the chord, 0..4, once it has joined. */
  slot: number;
  at: V3; pace: V3;
  /** Left -1 or right 1, seconds in this state, its own swimming clock. */
  side: number; since: number; swim: number;
  /** 0..1 through a somersault of joy; below 0: none. */
  hop: number; glow: number; seed: number;
}
/** Where friends swim: right, up, forward. Near ones first, always clear of you. */
export const SLOTS: V3[] = [[1.12, .28, -1.2], [-1.12, .34, -1.7], [1.42, 1.02, -3.3], [-1.45, 1.1, -3.9], [.12, 1.62, -5.6]];
const NEAR = 24, MOST = 5;

export class Company {
  pals: Pal[] = [];
  private count = 0;
  private wait = 0;
  private turn = 0;

  get with(): Pal[] { return this.pals.filter((p) => p.going === 'with'); }

  /** The places a friend can take on this glass: `wide` is how far you see to one side, per metre ahead of the camera. */
  private seat(slot: number, wide: number): V3 {
    const [x, y, z] = SLOTS[slot], room = Math.max(.5, wide * (5.2 - z) - .55);
    return [clamp(x, -room, room), y, z];
  }

  /** Somebody new swims up: from the haze ahead, or past you from behind. */
  private arrive(pool: readonly Friend[], wide: number, near = false): void {
    if (!pool.length) return;
    const who = pool[this.turn++ % pool.length], others = this.pals.filter((p) => p.going !== 'going'), right = others.filter((p) => p.side > 0).length;
    const side = right * 2 > others.length ? -1 : right * 2 < others.length ? 1 : this.count % 2 ? -1 : 1, id = this.count++;
    const behind = id % 3 === 2, at: V3 = near ? [side * wide * 6, .5, -2.4] : behind ? [side * 1.9, 1.1, 6.6] : [side * 3.4, .9, -26];
    this.pals.push({ id, who, going: near ? 'near' : 'coming', slot: -1, at, pace: [0, 0, 0], side, since: 0, swim: id * 1.7, hop: -1, glow: 0, seed: (id * .618) % 1 });
  }

  /** Joins you, or says goodbye. Tells which place in the chord it took or left. */
  touch(id: number): { slot: number; joined: boolean; pal: Pal } | undefined {
    const p = this.pals.find((q) => q.id === id);
    if (!p) return undefined;
    if (p.going === 'with') { const slot = p.slot; p.going = 'going'; p.slot = -1; p.since = 0; p.hop = 0; return { slot, joined: false, pal: p }; }
    const taken = this.with.map((q) => q.slot), free = SLOTS.findIndex((_, i) => !taken.includes(i) && (i > 1 || Math.sign(SLOTS[i][0]) === p.side)), slot = free >= 0 && (free < 2 || taken.length >= 2) ? free : SLOTS.findIndex((_, i) => !taken.includes(i));
    if (slot < 0) { p.hop = 0; return undefined; }
    p.going = 'with'; p.slot = slot; p.since = 0; p.hop = 0; p.glow = 1;
    return { slot, joined: true, pal: p };
  }

  /** Everyone who has not joined swims on: another place, or a fright. */
  leave(): void { for (const p of this.pals) if (p.going === 'coming' || p.going === 'near') { p.going = 'going'; p.since = 0; } }

  step(dt: number, o: { pool: readonly Friend[]; wide: number; fast: number; near: number; away: number; /** How far you have slid to a side, in metres. */ lean: number; low: number; open: boolean; still: number }): void {
    const joined = this.with.length, strangers = this.pals.filter((p) => p.going === 'coming' || p.going === 'near').length;
    this.wait -= dt;
    // There is always somebody to meet, until the chord is full.
    const want = !o.open || joined >= MOST ? 0 : joined >= 3 ? 1 : 2;
    if (strangers < want && this.wait <= 0) { this.arrive(o.pool, o.wide, !this.count); this.wait = strangers ? 5 : 1.2; }
    for (const p of this.pals) {
      p.since += dt; p.swim += dt * (.8 + .7 * o.fast);
      if (p.hop >= 0 && (p.hop += dt / 1.9) > 1) p.hop = -1;
      p.glow *= Math.exp(-dt * .9);
      if (p.going === 'near' && p.since > NEAR + 10 * p.seed) { p.going = 'going'; p.since = 0; }
      const t = p.since, s = p.seed * 6.283, drift = o.still;
      let to: V3, quick = 1.1;
      if (p.going === 'with') {
        to = this.seat(p.slot, o.wide);
        to = [to[0] * (1 - .14 * o.near) + .09 * Math.sin(p.swim * .43 + s) * drift + Math.sign(to[0] || 1) * o.away * 1.6, to[1] + .10 * Math.sin(p.swim * .71 + s) * drift + .1 * o.near, to[2] * (1 - .3 * o.near) + .35 * Math.sin(p.swim * .27 + s) * drift - o.away * 3];
        quick = t < 3 ? 1.9 : 1.3;
      } else if (p.going === 'going') to = [p.side * (3 + t * 1.2), .8 + .1 * t, -8 - t * 6];
      else {
        const z = -2.6 - 1.5 * p.seed - .8 * Math.sin(p.swim * .21 + s) * drift + 1.2 * o.near, room = Math.max(.45, o.wide * (5.1 - z) - .45 * p.who.size);
        to = [p.side * Math.min(room, 1.55 + .5 * Math.sin(p.swim * .33 + s) * drift - .4 * o.near) + p.side * o.away * 2, .55 + .5 * p.seed + .22 * Math.sin(p.swim * .5 + s) * drift, z - o.away * 4];
        if (p.going === 'coming' && Math.hypot(p.at[0] - to[0], p.at[1] - to[1], p.at[2] - to[2]) < 1.2) { p.going = 'near'; p.since = 0; }
        quick = .8;
      }
      to[1] += o.low;
      // When you slide to a side they make room, as far as the glass allows.
      if (o.lean && p.going !== 'going') { const room = Math.max(.6, o.wide * (5.1 - to[2]) - .3 * p.who.size); to[0] = clamp(to[0] + o.lean, Math.min(to[0], -room), Math.max(to[0], room)); }
      // Swims there like a living thing: it speeds up, never jumps, and slows down before it arrives.
      for (let k = 0; k < 3; k++) { p.pace[k] += ((to[k] - p.at[k]) * quick * quick - p.pace[k] * 2 * quick) * dt; p.at[k] += p.pace[k] * dt; }
      const fastest = p.going === 'with' && t < 3 ? 5 : 4.2, v = Math.hypot(...p.pace);
      if (v > fastest) for (let k = 0; k < 3; k++) p.pace[k] *= fastest / v;
    }
    this.pals = this.pals.filter((p) => p.going !== 'going' || p.at[2] > -30 && p.since < 14);
  }
}
