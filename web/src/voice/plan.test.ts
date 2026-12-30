import { describe, expect, it } from 'vitest';
import { apart, hushFor, loudFor, nearEnd, pauseFor, shuffled, wayThrough } from './plan';
import { mulberry } from './test-rand';

describe('the order of kind words', () => {
  it('never ends, says every line in every round and never one that was just said', () => {
    for (const n of [2, 3, 5, 14, 40]) for (let seed = 1; seed <= 6; seed++) {
      const next = shuffled(n, mulberry(seed)), said = Array.from({ length: n * 60 }, next);
      for (let r = 0; r < 60; r++) expect(new Set(said.slice(r * n, r * n + n)).size).toBe(n);
      said.forEach((s, i) => expect(said.slice(Math.max(0, i - apart(n)), i)).not.toContain(s));
    }
  });
  it('goes on with a single line too', () => { const next = shuffled(1); expect([next(), next(), next()]).toEqual([0, 0, 0]); });
  it('is another order each time', () => { const of = (s: number) => { const n = shuffled(14, mulberry(s)); return Array.from({ length: 14 }, n).join(); }; expect(of(1)).not.toBe(of(2)); });
});

describe('the way to the end of the timer', () => {
  const min = 60_000;
  it('leaves 8 to 20 seconds between two lines, and more the nearer the end', () => {
    for (let near = 0; near <= 1; near += .1) for (const r of [0, .5, 1]) { const p = pauseFor(near, r); expect(p).toBeGreaterThanOrEqual(8); expect(p).toBeLessThanOrEqual(20); }
    expect(pauseFor(1, 0)).toBeGreaterThanOrEqual(pauseFor(0, 1));
  });
  it('knows no end without a timer, comes nearer over the last twenty minutes, and is there when the music fades', () => {
    expect(nearEnd(0, 0, 30)).toBe(0); expect(nearEnd(0, 60 * min, 60)).toBe(0); expect(nearEnd(50 * min, 60 * min, 60)).toBeCloseTo(.5); expect(nearEnd(60 * min, 60 * min, 60)).toBe(1); expect(nearEnd(0, 0, 60, true)).toBe(1);
    // A short timer: over all of its length.
    expect(nearEnd(5 * min, 10 * min, 10)).toBeCloseTo(.5);
  });
  it('only ever gets quieter on the way, by a good half', () => { let last = 2; for (let n = 0; n <= 1; n += .1) { expect(hushFor(n)).toBeLessThan(last); last = hushFor(n); } expect(hushFor(0)).toBe(1); expect(hushFor(1)).toBeCloseTo(.447, 2); });
  it('has its place in the middle of the bow, almost nothing at the left, and never crackles at the right', () => { expect(20 * Math.log10(loudFor(.5))).toBeCloseTo(-2); expect(loudFor(0)).toBeLessThan(.15); expect(loudFor(1)).toBeLessThan(1.13); for (let v = .05; v <= 1; v += .05) expect(loudFor(v)).toBeGreaterThan(loudFor(v - .05)); });
});

describe('a guide', () => {
  it('goes from the first line to the last with its own quiet, once', () => {
    const next = wayThrough([5, 9, 30], true), all = [next()!, next()!, next()!]; expect(all.map((n) => n.i)).toEqual([0, 1, 2]); expect(all.map((n) => n.rest(1))).toEqual([5, 9, 30]); expect(next()).toBeNull(); expect(next()).toBeNull();
  });
  it('can go on from where another voice takes over', () => expect(wayThrough([5, 9, 30], true, 2)()!.i).toBe(2));
});
