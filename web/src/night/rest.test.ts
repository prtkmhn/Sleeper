import { describe, expect, it } from 'vitest';
import { dawnAt, DIM, isNight } from './rest';

describe('the light of the night', () => {
  it('comes up with the alarm, never goes back, and stands high at the time you set', () => {
    const all = Array.from({ length: 31 }, (_, m) => dawnAt(m / 30));
    expect(all[0]).toBeLessThan(.06); expect(all[20]).toBeGreaterThan(.6); expect(all[30]).toBe(all[20]);
    all.slice(1).forEach((v, i) => { expect(v).toBeGreaterThanOrEqual(all[i]); expect(v - all[i]).toBeLessThan(.06); });
  });
  it('is dim only at night', () => { expect(DIM).toBeLessThan(.2); expect([23, 0, 4].every((h) => isNight(new Date(2026, 0, 5, h).getTime()))).toBe(true); expect([5, 12, 20].some((h) => isNight(new Date(2026, 0, 5, h).getTime()))).toBe(false); });
});
