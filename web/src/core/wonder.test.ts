import { describe, expect, it } from 'vitest';
import { Breath, REST_IN, REST_OUT } from './breath';
import { along } from './shapes';

describe('lights along a line', () => {
  it('lie at even steps, however the line was written down', () => {
    const at = along([Array.from({ length: 4000 }, (_, i) => i % 2 ? Math.sin(i / 700) * .4 : i / 4000 - .5)], 100);
    expect(at.length).toBeGreaterThan(95); expect(at.length).toBeLessThan(106);
    for (let i = 1; i < at.length; i++) expect(Math.hypot(at[i][0] - at[i - 1][0], at[i][1] - at[i - 1][1])).toBeLessThan(.05);
    expect(along([], 50)).toEqual([]);
  });
});

describe('a breath kept together', () => {
  const run = (b: Breath, seconds: number) => { for (let i = 0; i < seconds * 30; i++) { const was = b.b; b.step(1 / 30); expect(Math.abs(b.b - was)).toBeLessThan(.06); } };
  it('leads by itself, and gets slower until it is four in and six out', () => {
    const b = new Breath(); run(b, 60);
    expect(b.count).toBeGreaterThanOrEqual(6); expect(b.count).toBeLessThanOrEqual(8);
    run(b, 400);
    expect(b.in).toBeCloseTo(REST_IN, 0); expect(b.out).toBeCloseTo(REST_OUT, 0);
  });
  it('learns the pace of a hand, never jumps, and carries on when the hand is gone', () => {
    const b = new Breath();
    for (let i = 0; i < 8; i++) { b.press(); run(b, 2); b.release(); run(b, 2.6); }
    expect(b.in).toBeCloseTo(2, 0); expect(b.out).toBeCloseTo(2.6, 0); expect(b.yours).toBe(true);
    const had = b.count; run(b, 30);
    expect(b.yours).toBe(false); expect(b.count).toBeGreaterThan(had + 2);
  });
  it('holds as long as you hold', () => { const b = new Breath(); b.press(); run(b, 9); expect(b.b).toBeCloseTo(1, 2); });
});
