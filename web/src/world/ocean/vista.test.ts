import { describe, expect, it } from 'vitest';
import { palette } from '../ride/sky';
import { Drive } from './drive';
import { crescent, Ground, KINDS, PLANT } from './ground';
import { PLACES, UP } from './layers';
import { grows, setting, VISTAS, vistaOf } from './vista';

const bright = (c: readonly number[]) => c[0] * .21 + c[1] * .72 + c[2] * .07;
describe('a country of its own', () => {
  it.each(Object.entries(VISTAS))('%s: a day, an evening and a night that you can tell apart, and a dark to fall asleep in', (world, { stops, dim, grows: own, shore }) => {
    let last = -1; for (let h = 0; h <= 1.0001; h += .02) { const p = palette(h, stops), now = bright(p.lit) + bright(p.hor); expect(now).toBeGreaterThanOrEqual(last - .012); last = now; }
    const [dark, night, evening, noon] = [0, .06, .34, 1].map((h) => palette(h, stops));
    expect(bright(dark.hor)).toBeLessThan(.045); for (const id of own) expect(KINDS.some((k) => k.id === id), id).toBe(true);
    if (dim) {
      // Dusk at every hour: never bright, but noon is still more than half as bright again as night, and whoever swims there stands out all day long.
      expect(bright(noon.hor)).toBeLessThan(.30); expect(bright(noon.hor)).toBeGreaterThan(bright(night.hor) * 1.5); expect(bright(dark.hor)).toBeLessThan(bright(night.hor) * .35);
      for (const p of [night, evening, noon]) expect(bright(p.lit) / bright(p.hor)).toBeGreaterThan(2.2); return;
    }
    expect(bright(noon.hor)).toBeGreaterThan(shore ? .26 : .55);
    // A world of the shelf keeps its own colour all day: what has to be true is that noon is by far brighter than its night.
    if (shore) expect(bright(noon.hor)).toBeGreaterThan(bright(night.hor) * 3.5);
    // At night whoever swims before the water stands out from it: what the light falls on is more than twice as bright.
    expect(bright(night.lit) / bright(night.hor)).toBeGreaterThan(2); expect(evening.hor[0]).toBeGreaterThan(evening.hor[1] * 1.3); expect(night.hor[2]).toBeGreaterThan(night.hor[0] * 1.8);
    if (!['uplift', 'relax', 'nature', 'recovery'].includes(world)) expect(noon.hor[2]).toBeGreaterThan(noon.hor[0]); for (const id of own) expect([...KINDS, PLANT].some((k) => k.id === id), id).toBe(true);
  });
  it('what belongs to one world never grows in another', () => {
    for (const world of Object.keys(PLACES)) for (const k of KINDS) if (k.only) expect(grows(world, k), `${k.id} in ${world}`).toBe(k.only.includes(world));
    expect(vistaOf('nowhere', 1, 1).vista[0]).toBe(0); expect(vistaOf('lullaby', 1, 1).vista[0]).toBe(1);
    expect(vistaOf('lullaby', 1, 0).pearl[3]).toBeLessThan(vistaOf('lullaby', 1, 1).pearl[3] * .2);
  });
  it('its light goes down with the timer, slowly and all the way', () => {
    let last = setting(1); expect(last).toBeGreaterThan(.4);
    for (let h = .98; h >= -1e-9; h -= .02) { const now = setting(h); expect(now).toBeLessThan(last); expect(last - now).toBeLessThan(.05); last = now; }
    expect(setting(0)).toBeLessThan(-.09);
  });
});

/** A flat floor with one thing on it. */
const flat = () => { const g = new Ground(new Float32Array(4), 1); g.land = () => -48; g.roof = () => 99; return g; };
const through = (g: Ground, y: number, x: number, hand = 0) => {
  const d = new Drive(); d.local('lullaby'); d.x = x; d.z = 26; d.y = y; d.way = 0; let bad = 0;
  for (let i = 0; i < 520 && d.z > -26; i++) { d.step(.05, { stick: { x: 0, y: hand }, cruise: 2.2, size: 3.4, beat: 1, song: 'lullaby', floor: g, pillars: g.columns, still: 1 }); if (!g.clear(d.x, d.y, d.z)) bad++; expect(d.y).toBeLessThan(UP); }
  return { bad, z: d.z, y: d.y };
};
describe('stone in the way', () => {
  it('leads under the lintel of a gate, or over all of it, and never through', () => {
    for (const hand of [-.2, 0, .2]) for (const y of [-46, -42, -39, -36, -33, -28]) for (const x of [0, 2.5]) {
      const g = flat(), q = { x: 0, y: -48, z: 0, a: 0, t: 0, s: 18, id: 1 }; g.arches.push(q); for (const sign of [-1, 1]) g.columns.push({ x: sign * .465 * 18, z: 0, r: .205 * 18, top: -48 + .72 * 18 });
      const r = through(g, y, x, hand); expect(r.bad, `from ${y}, ${x}, ${hand}`).toBe(0); expect(r.z).toBeLessThan(-14);
    }
  });
  it('leads through the hollow of the crescent', () => {
    expect(crescent(-.105, .555)).toBeGreaterThan(.3); expect(crescent(.35, .3)).toBeLessThan(0); expect(crescent(0, .05)).toBeLessThan(0);
    for (const y of [-45, -40, -35, -30]) for (const x of [-4, -2, 0]) {
      const g = flat(), q = { x: 0, y: -48, z: 0, a: 0, t: 0, s: 21, id: 1 }; g.moons.push(q); for (const [at, r, top] of [[.36, .115, .84], [-.375, .07, .45]]) g.columns.push({ x: at * 21, z: 0, r: r * 21, top: -48 + 21 * top });
      const r = through(g, y, x); expect(r.bad, `from ${y}, ${x}`).toBe(0); expect(r.z).toBeLessThan(-14);
    }
  });
});
