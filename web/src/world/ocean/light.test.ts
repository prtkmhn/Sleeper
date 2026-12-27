import { describe, expect, it } from 'vitest';
import { palette, restAt } from '../ride/sky';
import { realm as KELP } from '../ride/realms/kelp';
import { realm as REEF } from '../ride/realms/reef';
import { dayAt, duskAt, evening, lightUnder, moonlit } from './light';

const bright = (c: readonly number[]) => c[0] * .3 + c[1] * .5 + c[2] * .2;
describe('one light for every hour', () => {
  it('goes through the day without a jump, and midnight meets midnight', () => {
    for (let h = 0; h < 24; h += .1) expect(Math.abs(dayAt(h + .1) - dayAt(h))).toBeLessThan(.05);
    expect(dayAt(24)).toBe(dayAt(0)); expect(dayAt(13)).toBeGreaterThan(.9); expect(dayAt(2)).toBeLessThan(.1);
  });
  it('the resting sun takes nothing from the hour, and only a timer makes it darker', () => {
    for (const h of [2, 6, 13, 18, 20, 23]) { expect(lightUnder(dayAt(h), restAt(h), h)).toBeCloseTo(dayAt(h), 6); expect(lightUnder(dayAt(h), 1, h)).toBeCloseTo(dayAt(h), 6); }
    let was = 9; for (let s = .56; s >= 0; s -= .04) { const l = lightUnder(.92, s, 13); expect(l).toBeLessThanOrEqual(was); was = l; } expect(was).toBeGreaterThan(.2);
  });
  it('the night is dark blue, not black, until everything goes dark for sleep', () => {
    for (const { stops } of [REEF, KELP]) { const l = dayAt(23), p = palette(l, stops), m = moonlit(p, l); expect(bright(m.hor)).toBeGreaterThan(bright(p.hor) * 1.5); expect(m.hor[2]).toBeGreaterThan(m.hor[0] * 1.5); expect(moonlit(p, l, 0)).toBe(p); }
  });
  it('in the evening the light is warm and the water stays cool', () => {
    for (const [stops, kel] of [[REEF.stops, 0], [KELP.stops, 1], ...Object.values(REEF.places).map((p) => [p.stops ?? REEF.stops, 0] as const), ...Object.values(KELP.places).map((p) => [p.stops ?? KELP.stops, 1] as const)] as const) for (const h of [18, 19, 20, 21]) { const l = dayAt(h), p = evening(palette(l, stops), l, kel); expect(p.sunc[0]).toBeGreaterThan(p.sunc[2] * 1.2); expect(p.hor[2]).toBeGreaterThan(p.hor[0] * 1.25); expect(p.shade[2]).toBeGreaterThan(p.shade[0] * 1.5); }
    expect(duskAt(.92)).toBe(0); expect(duskAt(0)).toBe(0); expect(duskAt(.34)).toBeGreaterThan(.9);
  });
});
