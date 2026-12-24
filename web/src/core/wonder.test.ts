import { describe, expect, it } from 'vitest';
import { Breath, REST_IN, REST_OUT } from './breath';
import { along, inflate, thin, type Stroke } from './shapes';

const seeded = () => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
/** A fish as a child draws it: a body with a tail, and an eye. */
const fish = (way: 1 | -1): Stroke[] => {
  const body: Stroke = [], eye: Stroke = [];
  for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.283; body.push(way * .5 * Math.cos(a), .24 * Math.sin(a)); }
  for (let i = 0; i <= 8; i++) { const a = i / 8 * 6.283; eye.push(way * .32 + .03 * Math.cos(a), .06 + .03 * Math.sin(a)); }
  return [[...body.slice(20), ...body.slice(0, 22)], eye];
};

describe('a drawing gets a body', () => {
  it('has a round belly inside its line, and none outside', () => {
    const b = inflate(fish(1), 200, 120, seeded())!;
    let belly = 0;
    for (let i = 0; i < b.count; i++) {
      const [x, y, z, , , inside] = b.points.subarray(i * 6);
      if (!inside) continue;
      expect((x / .5) ** 2 + (y / .24) ** 2).toBeLessThan(1.15);
      belly = Math.max(belly, Math.abs(z));
    }
    expect(belly).toBeGreaterThan(.1); expect(belly).toBeLessThan(.3);
    expect(b.upright).toBe(false); expect(b.size).toBeCloseTo(1, 1);
  });
  it.each([1, -1] as const)('knows its head by its eye (%s)', (way) => expect(inflate(fish(way), 80, 10, seeded())!.head).toBe(way));
  it('lets a tall drawing drift, and does not mind a scribble, a line, a dot or nothing', () => {
    expect(inflate([[0, -.5, .1, 0, 0, .5]], 50, 50, seeded())!.upright).toBe(true);
    expect(inflate([], 50, 50, seeded())).toBeNull();
    expect(inflate([[.1, .1]], 50, 50, seeded())).toBeNull();
    for (const p of inflate([Array.from({ length: 200 }, (_, i) => Math.sin(i * i))], 60, 60, seeded())!.points) expect(Number.isFinite(p)).toBe(true);
  });
  it('keeps the same shape in far fewer numbers', () => {
    const long = [Array.from({ length: 4000 }, (_, i) => i % 2 ? Math.sin(i / 700) * .4 : i / 4000 - .5)];
    const kept = thin(long);
    expect(kept.flat().length).toBeLessThan(300);
    expect(along(kept, 100).length).toBeGreaterThan(95);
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
