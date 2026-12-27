import { describe, expect, it } from 'vitest';
import { STAGE_IDS, STAGES } from '../../../core/stage';
import { halfHigh, homeAt, layNames, settle, type NameAt, type Room } from './laying';

/** As wide as the letters are on that screen. */
const all = (size: number, h = 22): NameAt[] => STAGE_IDS.map((id) => ({ id, x: 0, y: 0, w: STAGES[id].name.length * size * .23 + 9, h }));
const SCREENS: [string, number, number, number, number, number][] = [['390 by 844', 390, 844, 62, 176, 27], ['320 by 568', 320, 568, 48, 160, 22], ['430 by 932', 430, 932, 66, 190, 30], ['844 by 390', 844, 390, 30, 116, 24]];
const free = (names: NameAt[]) => { for (const a of names) for (const b of names) if (a !== b) expect(Math.abs(a.x - b.x) >= a.w + b.w - 1 || Math.abs(a.y - b.y) >= a.h + b.h - 1, `${a.id} and ${b.id}`).toBe(true); };
const inside = (names: NameAt[], r: Room) => { for (const a of names) { expect(a.x - a.w, a.id).toBeGreaterThanOrEqual(r.x0 - .1); expect(a.x + a.w, a.id).toBeLessThanOrEqual(r.x1 + .1); expect(a.y - a.h, a.id).toBeGreaterThanOrEqual(r.y0 - .1); expect(a.y + a.h, a.id).toBeLessThanOrEqual(r.y1 + .1); } };

describe('the names over the whole ocean', () => {
  for (const [name, w, h, top, foot, size] of SCREENS) {
    const room = { x0: 10, x1: w - 10, y0: top, y1: h - foot };
    it(`all sixteen can be read and touched on ${name}, whatever the picture shows`, () => {
      const names = all(size, halfHigh(room)); layNames(names, new Map(), room); free(names); inside(names, room);
      const heap = all(size, halfHigh(room)); layNames(heap, new Map(STAGE_IDS.map((id, i) => [id, { x: w / 2 + i, y: h / 2 }])), room); free(heap); inside(heap, room);
    });
    it(`the back button keeps its place on ${name}`, () => { const names = all(size, halfHigh(room)), wall = { id: '', x: 34, y: top + 20, w: 28, h: 28 }; layNames(names, new Map(), room, [wall]); free([...names, wall]); });
    // Wherever the sun is: over the reef, over the forest, or in the middle of the sky.
    it.each([[.85, .29], [.9, .4], [.1, .28], [.5, .2]])(`no name lies under the sun at %s, %s on ${name}`, (x, y) => {
      const names = all(size, halfHigh(room)), sun = { id: '', x: x * w, y: y * h, w: h * .031, h: h * .031 }, wall = { id: '', x: 34, y: top + 20, w: 28, h: 28 }; layNames(names, new Map(), room, [wall, sun]); free([...names, sun]); inside(names, room);
    });
  }
  it('do not go to and fro while the picture sways', () => {
    const room = { x0: 10, x1: 380, y0: 62, y1: 668 }, spots = (n: number) => new Map(STAGE_IDS.map((id, i) => [id, { x: i < n ? i % 2 ? 100 : 290 : 900, y: 90 + i * 36 }])); let there = layNames(all(27), spots(16), room); expect(there).toBe(true);
    for (const n of [15, 12, 13]) expect(there = layNames(all(27), spots(n), room, [], there)).toBe(true);
    there = layNames(all(27), spots(8), room, [], there); expect(there).toBe(false); for (const n of [12, 13, 12]) expect(there = layNames(all(27), spots(n), room, [], there)).toBe(false);
  });
  it('stand where the songs lie in the picture, when that shows them well', () => {
    const room = { x0: 10, x1: 380, y0: 62, y1: 668 }, spots = new Map(STAGE_IDS.map((id, i) => [id, { x: i % 2 ? 100 : 290, y: 90 + i * 36 }])), names = all(27); layNames(names, spots, room); free(names);
    for (const a of names) expect(Math.hypot(a.x - spots.get(a.id)!.x, a.y - spots.get(a.id)!.y), a.id).toBeLessThan(40);
  });
  it('the sky is on top, the forest left, the reef right, the deep below', () => {
    const room = { x0: 0, x1: 390, y0: 60, y1: 680 }, at = (id: string) => homeAt(id, room);
    for (const sky of ['wake', 'ocean', 'move', 'skipping']) for (const id of ['study', 'relax', 'rain', 'nature', 'focus', 'uplift', 'deeperfocus', 'recovery']) { expect(at(sky).y).toBeLessThan(at(id).y); for (const deep of ['sleep', 'lullaby', 'hibernation', 'odyssey']) expect(at(id).y).toBeLessThan(at(deep).y); }
    for (const l of ['study', 'relax', 'rain', 'nature']) for (const r of ['focus', 'uplift', 'deeperfocus', 'recovery']) expect(at(l).x).toBeLessThan(at(r).x);
  });
  it('says when there is no room', () => { const names = all(27); expect(settle(names, { x0: 0, x1: 200, y0: 0, y1: 120 })).toBe(false); });
});
