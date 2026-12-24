import { describe, expect, it } from 'vitest';
import { dot, len, sub, type V3 } from '../math';
import { beside, Frolic, haste, HELLO, pick, TURNS, type Guest, type Together } from './company';

const glass = { right: [1, 0, 0] as V3, up: [0, 1, 0] as V3, fwd: [0, 0, -1] as V3, room: 7 };
const big: Guest = { pos: [6, 0, -20], heading: [1, 0, 0], speed: 2, own: 8 }, small: Guest = { pos: [-4, 0, -20], heading: [1, 0, 0], speed: 3, own: 2 };
const mid: Guest = { ...big, own: 3 };
const at: V3 = [0, 0, -20];

describe('company', () => {
  it('starts every meeting face to face, each on its own side', () => {
    for (const kind of ['side', 'follow', 'circle', 'chase'] as Together[]) for (const side of [1, -1]) for (let age = 0; age < HELLO; age += .5) {
      const a = beside(kind, true, side, age, 0, mid, small, at, glass)!, b = beside(kind, false, side, age, 0, small, mid, at, glass)!;
      expect(Math.sign(a[0])).toBe(side); expect(Math.sign(b[0])).toBe(-side);
      expect(len(sub(a, b))).toBeGreaterThan((mid.own + small.own) * .45);
    }
  });
  it('lets a little one come up to the eye of a giant, which does not turn round for it', () => {
    expect(beside('side', true, 1, 2, 0, big, small, at, glass)).toBeUndefined();
    const to = sub(beside('side', false, 1, 2, 0, small, big, at, glass)!, big.pos);
    expect(dot(to, big.heading)).toBeGreaterThan(big.own * .3); expect(len(to)).toBeLessThan(big.own);
  });
  it('lets the big one keep its way while the small one swims at its shoulder or behind it', () => {
    for (let age = HELLO; age < 30; age += 1) {
      expect(beside('side', true, 1, age, 0, big, small, at, glass)).toBeUndefined();
      const near = sub(beside('side', false, 1, age, 0, small, big, at, glass)!, big.pos), back = sub(beside('follow', false, 1, age, 0, small, big, at, glass)!, big.pos);
      expect(len(near)).toBeLessThan(big.own); expect(dot(near, big.heading)).toBeGreaterThan(0);
      expect(dot(back, big.heading) - big.speed * 1.2).toBeLessThan(-big.own / 2);
    }
  });
  it('takes turns in a chase', () => {
    const chaser = (lead: boolean, age: number) => { const me = lead ? big : small, mate = lead ? small : big; return len(sub(beside('chase', lead, 1, age, 1, me, mate, at, glass)!, mate.pos)) < 6; };
    expect(chaser(true, HELLO + 1)).toBe(true); expect(chaser(false, HELLO + TURNS + 1)).toBe(true);
  });
  it('never chases at bedtime, never makes a whale play tag, and does not do the same thing twice', () => {
    for (let r = 0; r < 1; r += .05) {
      expect(pick(1.1, true, false, true, undefined, r)).not.toBe('chase');
      expect(['follow', 'side']).toContain(pick(4, true, false, false, undefined, r));
      expect(pick(1, false, true, true, 'circle', r)).toBe('circle');
      for (const last of ['chase', 'side', 'circle'] as Together[]) expect(pick(1.1, true, false, false, last, r)).not.toBe(last);
    }
    expect(haste('chase', 9)).toBeLessThan(.5);
  });
  it('sends one of a family once round its leader and home again, without a jump', () => {
    const f = new Frolic(3); let was: V3 | undefined, most = 0, went = 0;
    for (let t = 0; t < 60; t += 1 / 30) {
      f.step(t, 2, true, false, () => .4);
      if (!f.k) { was = undefined; continue; }
      went = Math.max(went, f.k);
      const p = f.spot(big, 2); if (was) most = Math.max(most, len(sub(p, was)) * 30); was = p;
    }
    expect(went).toBeGreaterThan(.99); expect(most).toBeLessThan(6);
    f.step(61, 2, false, false, () => .4); expect(f.k).toBe(0);
  });
});
