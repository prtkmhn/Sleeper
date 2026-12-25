import { describe, expect, it } from 'vitest';
import { FAR, farness, LENS_SHADERS, NEAR, nearness, zone } from './lens';

describe('the lens of the ride', () => {
  it('keeps the animal you sit on fully sharp, from its tail to its nose', () => {
    const [from, to] = zone(5.2, 2.2);
    for (let m = 3; m <= 7.4; m += .1) expect(nearness(m, from) + farness(m, to)).toBeCloseTo(0, 5);
  });
  it('gets softer the closer something comes and the further it goes, never past the widest disc', () => {
    const [from, to] = zone(5.2, 2.2);
    let was = -1;
    for (let m = 3; m > .1; m -= .1) { const n = nearness(m, from); expect(n).toBeGreaterThanOrEqual(was); expect(n).toBeLessThanOrEqual(1); was = n; }
    was = -1;
    for (let m = 7; m < 100; m += 3) { const f = farness(m, to); expect(f).toBeGreaterThanOrEqual(was); expect(f).toBeLessThan(1); was = f; }
    expect(nearness(1.5, from)).toBeGreaterThan(.5);
    expect(NEAR).toBeGreaterThan(FAR * 4);
  });
  it('names its shaders so they never meet the others', () => { for (const k of Object.keys(LENS_SHADERS)) expect(k).toMatch(/^lens[A-Z]/); });
});
