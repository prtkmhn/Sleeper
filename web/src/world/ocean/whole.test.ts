import { describe, expect, it } from 'vitest';
import { layerOf, PLACES } from './layers';
import { CROSS, crossing, onGlass, share, sightOf, SPOTS, spotAt } from './whole';

const W = 390, H = 844, px = ([x, y]: readonly [number, number]) => [(x + 1) / 2 * W, (1 - y) / 2 * H], open = sightOf(1, [.5, .5], [.5, .6]);
const names = Object.keys(SPOTS).map((id) => ({ id, p: px(onGlass(open, SPOTS[id])) }));
describe('the whole ocean in one picture', () => {
  it('has a spot for every song, and for the ice and the fire', () => { expect(Object.keys(SPOTS).sort()).toEqual(Object.keys(PLACES).sort()); });
  it('no name lies on another on a phone, none at the edge, none where the words are', () => {
    for (const a of names) { expect(a.p[0]).toBeGreaterThan(64); expect(a.p[0]).toBeLessThan(W - 64); expect(a.p[1]).toBeGreaterThan(44); expect(a.p[1]).toBeLessThan(H - 190); for (const b of names) if (a.id < b.id) expect(Math.abs(a.p[0] - b.p[0]) >= 128 || Math.abs(a.p[1] - b.p[1]) >= 42, a.id + ' ' + b.id).toBe(true); }
  });
  it('the sky is on top, forest left, reef right, the deep below', () => {
    for (const { id, p } of names) { const { home } = PLACES[id]; if (layerOf(id) === 'sky') expect(p[1]).toBeLessThan(H * .25); else expect(p[1]).toBeGreaterThan(H * .27); if (home === 'kelp') expect(p[0]).toBeLessThan(W / 2); if (home === 'reef') expect(p[0]).toBeGreaterThan(W / 2); if (home === 'deep') expect(p[1]).toBeGreaterThan(H * .6); }
  });
  it('you are on the spot of the place you are in, and between two places your light goes over without a jump', () => {
    for (const id in PLACES) { const { x, y, z } = PLACES[id], s = spotAt(x, y, z); expect(Math.hypot(s[0] - SPOTS[id][0], s[1] - SPOTS[id][1])).toBeLessThan(.01); }
    const a = PLACES.focus, b = PLACES.sleep; let was = spotAt(a.x, a.y, a.z); for (let t = 0; t <= 1; t += .002) { const s = spotAt(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t); expect(Math.hypot(s[0] - was[0], s[1] - was[1])).toBeLessThan(.03); was = s; }
  });
  it('opens around you: your light stays where it was, and then goes to its spot', () => {
    const c = SPOTS.rain, from = [.52, .61] as const, at = (far: number) => { const g = onGlass(sightOf(far, c, from), c); return [(g[0] + 1) / 2, (1 - g[1]) / 2]; };
    expect(share(.2)).toBe(0); expect(share(.5)).toBe(1); expect(at(.2)[0]).toBeCloseTo(from[0]); expect(at(.2)[1]).toBeCloseTo(from[1]); expect(at(1)[0]).toBeCloseTo(c[0]); expect(at(1)[1]).toBeCloseTo(c[1]);
  });
  it('who crosses it comes in and goes out beyond the edge', () => { for (const c of CROSS) for (let t = 0; t < 900; t += .5) { const x = crossing(c, t), y = crossing(c, t + .5); expect(x).toBeGreaterThanOrEqual(-.25); expect(x).toBeLessThan(1.25); if (Math.abs(x - y) > .5) expect(Math.min(Math.abs(x + .25), Math.abs(x - 1.25))).toBeLessThan(.02); } });
});
