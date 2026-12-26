import { afterEach, describe, expect, it, vi } from 'vitest';
import { Breath } from '../../../core/breath';
import { TOOL_NAMES } from '../../Tools';
import { MOVES } from '../hand';
import { guess, type Box } from '../kit';
import { beat } from './Body';
import { PACES, paceOf, partOf, place } from './Breathe';
import { CLOSE, GO, GONE, home, path, SWEPT } from './LetGo';
import { WHERE } from './where';

const SIZES: [number, number][] = [[390, 844], [320, 568], [844, 390], [820, 1180], [1440, 900]];
const boxes = (): Box[] => SIZES.map(([w, h]) => { vi.stubGlobal('innerWidth', w); vi.stubGlobal('innerHeight', h); return guess(); });
afterEach(() => { vi.unstubAllGlobals(); });

/** One whole breath, and how long each of its four parts was. */
function whole(id: string) {
  const p = PACES[id], b = new Breath(p), long = [0, 0, 0, 0], k: number[][] = [[], [], [], []], dt = 1 / 60;
  for (let t = 0; t < p.in + p.hold + p.out + p.rest - .05; t += dt) { b.step(dt); const i = partOf(b); long[i] += dt; k[i].push(b.b); }
  return { p, long, k };
}
describe('Breathe', () => {
  it.each(Object.keys(PACES))('%s keeps its own time, and the pause is really a pause', (id) => {
    const { p, long, k } = whole(id);
    [p.in, p.hold, p.out, p.rest].forEach((s, i) => expect(long[i], `part ${i}`).toBeCloseTo(s, 0));
    expect(Math.min(...k[1])).toBeGreaterThan(.99); expect(Math.max(...k[3])).toBeLessThan(.01);
  });
  it('opens and closes softly: slow at both ends, never a jump', () => {
    const { k } = whole('calm'), step = k[0].map((v, i) => v - (k[0][i - 1] ?? 0)), most = Math.max(...step);
    expect(Math.min(...step)).toBeGreaterThanOrEqual(-1e-9);
    expect(step[2]).toBeLessThan(most * .5); expect(step[step.length - 3]).toBeLessThan(most * .5);
    expect(most).toBeLessThan(.02);
  });
  it('has the three paces, and a pace nobody knows is the calm one', () => {
    expect(Object.values(PACES).map((p) => p.name)).toEqual(['Calm', 'Even', 'Deep sleep']);
    expect([PACES.calm.in, PACES.calm.hold, PACES.calm.out, PACES.sleep.in, PACES.sleep.hold, PACES.sleep.out]).toEqual([4, 2, 6, 4, 7, 8]);
    expect(paceOf('nothing')).toBe(PACES.calm);
  });
  it('fits on every screen: the ring wide open leaves the edges and the pills alone', () => {
    for (const b of boxes()) {
      const { x, y, big, small } = place(b);
      expect(x - big).toBeGreaterThan(b.x0); expect(x + big).toBeLessThan(b.x1); expect(y - big).toBeGreaterThan(0); expect(y + big).toBeLessThan(b.y1 - 60 * b.u);
      expect(small).toBeGreaterThan(48); expect(small).toBeLessThan(big);
    }
  });
});
describe('Let go', () => {
  it('is gone within three seconds', () => { expect(GONE).toBe(CLOSE + GO); expect(GONE).toBeLessThan(2.5); expect(SWEPT).toBeLessThan(3); });
  it('goes up and to the right from its ring, on every screen', () => {
    for (const b of boxes()) {
      const { x, y, r } = home(b), way = path(b, x, y), i = way.findIndex(([X, Y]) => Math.hypot(X - x, Y - y) < 1);
      expect(i).toBeGreaterThan(-1); expect(r).toBeGreaterThan(36); expect(x - r).toBeGreaterThan(b.x0); expect(y + r).toBeLessThan(b.y1 - 56);
      for (let j = i + 1; j < way.length; j++) { expect(way[j][0]).toBeGreaterThanOrEqual(way[j - 1][0] - .5); expect(way[j][1]).toBeLessThanOrEqual(way[j - 1][1] + 2); }
      expect(way[way.length - 1][0]).toBeGreaterThan(b.w); expect(way[way.length - 1][1]).toBeLessThan(b.h * .3);
    }
  });
});
describe('the rest', () => {
  it('beats like a heart: flat, one high point, flat', () => {
    expect(Math.abs(beat(-.5))).toBeLessThan(.02); expect(Math.abs(beat(.5))).toBeLessThan(.02);
    const all = Array.from({ length: 201 }, (_, i) => beat((i - 100) / 200)); expect(Math.min(...all)).toBeLessThan(-.8); expect(all.indexOf(Math.min(...all))).toBeCloseTo(100, -1);
  });
  it('has a place for every tool, and a word for every move', () => {
    expect(Object.keys(WHERE).sort()).toEqual(Object.keys(TOOL_NAMES).sort());
    for (const m of MOVES) expect(m.move && m.does, m.id).toBeTruthy();
  });
});
