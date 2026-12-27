import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { V3 } from '../math';
import { type Around, Life, seen } from './life';
import { ALONE, Play, TOGETHER, type Tune } from './play';

// The same chances every time.
beforeEach(() => { let n = 7; vi.spyOn(Math, 'random').mockImplementation(() => (n = n * 16807 % 2147483647) / 2147483647); });
afterEach(() => vi.restoreAllMocks());
const start = (song = 'study') => {
  const env: Around = { x: 0, y: -.4, z: 0, way: 0, climb: 0, speed: 1.6, wide: .285, levels: [1, 1, 1, 1], notes: [0, 0, 0, 0], full: .5, rest: 0, still: 1, floor: { land: () => -5 }, has: () => false };
  const life = new Life(), told: Tune[] = [], play = new Play(life, (t) => { told.push(t); }), at: V3 = [0, 0, 0]; life.play(song);
  const run = (seconds: number, each?: () => void) => { for (let t = 0; t < seconds; t += .033) { env.z -= env.speed * .033; play.step(.033, (_, x, y) => { at[0] = x * 2.4; at[1] = .4 + y * 3; at[2] = -4; return at; }); life.step(.033, env); each?.(); } };
  run(10); const one = (band: number) => life.all.find((a) => a.band === band && !a.leaving && !a.guest)!; return { env, life, play, told, run, one };
};
const far = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('playing with the animals', () => {
  it('one that a finger leads comes to it, follows it, and swims on by itself when it lets go', () => {
    const { env, play, told, run, one } = start(), a = one(2); play.tow(a.id, .6, .5); run(4); const p = seen(a.p, env); expect(far(p, [1.44, 1.5, -4]), String(p)).toBeLessThan(1);
    for (let i = 0; i <= 60; i++) { play.tow(a.id, .6 - i * .02, .5); run(.05); } run(1.2); expect(seen(a.p, env)[0]).toBeLessThan(-.6);
    play.tow(a.id, null); expect(a.hand).toBe(null); expect(told[told.length - 1]).toEqual({ slot: 2, up: null }); run(6); expect(seen(a.p, env)[2]).toBeLessThan(3);
    // It is told at once, and not with every small tremble of the hand.
    expect(told[0]).toMatchObject({ slot: 2 }); expect(told.length).toBeLessThan(8);
  });
  it('two of them swim round each other, near, and it ends by itself', () => {
    const { play, told, run, one } = start('ice'), a = one(0), b = one(2); expect(play.pair(a.id, b.id)).toBe(true); expect(play.pair(a.id, a.id)).toBe(false); expect(play.pair(a.id, 999)).toBe(false);
    expect(told).toContainEqual({ slot: 0, with: 2, seconds: TOGETHER }); run(5); let most = 0, round = 0, was = Math.atan2(a.p[2] - b.p[2], a.p[0] - b.p[0]);
    run(6, () => { most = Math.max(most, far(a.p, b.p)); const w = Math.atan2(a.p[2] - b.p[2], a.p[0] - b.p[0]); let d = w - was; d -= 2 * Math.PI * Math.round(d / 2 / Math.PI); round += d; was = w; });
    expect(most).toBeLessThan(6.5); expect(Math.abs(round)).toBeGreaterThan(1.5); // Later they may find each other again of their own accord: here only that it ends counts.
    let apart = false; run(TOGETHER, () => { apart ||= a.mate < 0 && b.mate < 0; }); expect(apart).toBe(true);
  });
  it('one that learns a rhythm shows every tap', () => {
    const { play, told, run, one } = start(), a = one(3), taps = [0, .3, .9]; play.teach(a.id, taps); expect(told).toContainEqual({ slot: 3, taps }); let hops = 0, had = 0; run(1.4, () => { if (a.nudge > had + .2) hops++; had = a.nudge; }); expect(hops).toBe(3); run(3); expect(a.nudge).toBeLessThan(.01);
  });
  it('one that is let go looks at you, leaves, and nobody takes its place until a while later or until you call', () => {
    const many = (l: Life) => l.all.filter((q) => q.band === 2 && !q.leaving).length;
    const { life, play, run, one } = start(), a = one(2); play.free(a.id); expect(a.leaving).toBe(false); run(1.6); expect(a.leaving).toBe(true); run(12); expect(many(life)).toBe(0); expect(life.of(a.id)).toBe(undefined); life.gather(); run(6); expect(many(life)).toBe(1);
    const b = one(2); play.free(b.id); run(ALONE + 6); expect(many(life)).toBe(1);
  });
  it('survives whoever is led when the song changes', () => { const { life, play, run, one } = start(), a = one(3); play.tow(a.id, 0, 0); life.play('fire'); run(3); expect(play.led).toBe(undefined); expect(a.hand).toBe(null); });
});
