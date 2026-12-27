import { describe, expect, it } from 'vitest';
import { JOURNEY, journeyScene, sceneFor } from '../../core/garden';
import { palette, type Palette } from '../ride/sky';
import { realm as REEF } from '../ride/realms/reef';
import { AGES, ageOf, Ages, FALLS, HOME, TURNS } from './ages';

const OWN = palette(.5, REEF.stops), inp = { date: new Date(2026, 5, 1, 12), daylight: 1 };
const run = (a: Ages, seconds: number, each?: () => void, morning = 0) => { let said = 0; for (let t = 0; t < seconds; t += 1 / 30) { if (a.step(1 / 30, morning)) said++; each?.(); } return said; };
const bright = (P: Palette) => P.lit[0] + P.lit[1] + P.top[1] + P.hor[2];

describe('the ages of the Journey', () => {
  it('are the seven of the Journey, in its order, each with a name', () => { expect(AGES.map((a) => a.id)).toEqual(JOURNEY.map((e) => e.realm)); for (const a of AGES) expect(a.name.length).toBeGreaterThan(1); });
  it('come one after the other while it plays, and never go back', () => { let was = -1; const met = new Set<number>(); for (let p = 0; p <= 1; p += .005) { const i = ageOf(journeyScene(p, inp).mode); expect(i).toBeGreaterThanOrEqual(was); was = i; met.add(i); } expect(met.size).toBe(7); expect(ageOf(sceneFor('focus', inp).mode)).toBe(-1); });
  it('life grows: first only rock, at the end the reef of today, and always more of it', () => {
    const a = new Ages(), sizes: number[] = []; AGES.forEach((_, i) => { a.set(i); run(a, 60); sizes.push(['staghorn', 'table', 'fan', 'sponge', 'anemone', 'garden'].reduce((s, k) => s + Math.min(1, a.size(k)), 0)); });
    expect(sizes[0]).toBeLessThan(.05); expect(sizes[6]).toBeCloseTo(6, 1); for (let i = 1; i < 7; i++) expect(sizes[i]).toBeGreaterThanOrEqual(sizes[i - 1] - .02);
  });
  it('the light turns slowly from one to the next', () => { const a = new Ages(); a.set(0); run(a, 20); let was = bright(a.light(OWN, .5)); a.set(1); run(a, TURNS + 2, () => { const now = bright(a.light(OWN, .5)); expect(Math.abs(now - was)).toBeLessThan(.03); was = now; }); });
  it('from far away it takes you there in the dark, once; from close by nobody has to be moved', () => {
    const a = new Ages(); a.set(0, 400); let dark = 1; expect(run(a, FALLS + .2, () => { dark = Math.min(dark, bright(a.light(OWN, .5)) / bright(OWN)); })).toBe(1); expect(dark).toBeLessThan(.06); expect(run(a, 10)).toBe(0); const b = new Ages(); b.set(0, 5); expect(run(b, 10)).toBe(0);
  });
  it('the end is your own sea, without a step', () => {
    const a = new Ages(); a.set(6); run(a, 30, undefined, 1); let was = a.light(OWN, .5); expect(Math.abs(bright(was) - bright(OWN))).toBeLessThan(.05); a.set(-1); run(a, HOME + 1, () => { const now = a.light(OWN, .5); expect(Math.abs(bright(now) - bright(was))).toBeLessThan(.02); was = now; }); expect(a.much).toBe(0); expect(a.light(OWN, .5)).toBe(OWN); expect(a.size('fan')).toBe(1); expect(a.name).toBeUndefined();
  });
  it('those of today wait until their time has come', () => { const a = new Ages(); expect(a.early).toBe(false); a.set(2); run(a, 30); expect(a.early).toBe(true); expect(a.fish).toBeLessThan(.05); a.set(5); run(a, 60); expect(a.early).toBe(false); expect(a.fish).toBeCloseTo(1, 1); });
});
