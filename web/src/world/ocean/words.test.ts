import { describe, expect, it } from 'vitest';
import { APART, LIVES, START, wideOf, Words } from './words';

const gl = () => new Proxy({}, { get: (_, k) => typeof k === 'string' && /^[A-Z_0-9]+$/.test(k) ? 1 : () => ({}) }) as WebGL2RenderingContext;
const per = 2 / 844, asp = 390 / 844;
describe('words of light', () => {
  it('drops are as wide as their neighbours are near, never thinner than a stroke, never a blot', () => { expect(wideOf(8.5 * per, per)).toBeLessThanOrEqual(8.6 * per); expect(wideOf(100 * per, per)).toBeCloseTo(8.6 * per); expect(wideOf(.1 * per, per)).toBeCloseTo(2.4 * per); });
  it('are gone in two seconds', () => { expect(START + LIVES + .06).toBeLessThanOrEqual(2); expect(APART).toBeLessThan(.5); });
  it('go one group after the other, the first first, and say when all is over', () => {
    const w = new Words(gl()); for (const g of [2, 0, 1]) for (let i = 0; i < 20; i++) w.put(-.5 + g * .3 + i * .01, .2, g, 0, asp, per);
    const told: [number, number][] = []; w.letGo(1, (g, u) => told.push([g, u])); expect(w.any).toBe(true); for (let t = 1; t < 3.2; t += .02) w.step(t);
    expect(told.map((x) => x[0])).toEqual([0, 1, 2, -1]); expect(told[0][1]).toBeCloseTo(-.405, 2); expect(w.any).toBe(false);
  });
  it('wiped, nothing is left and nobody is told', () => { const w = new Words(gl()); let told = 0; w.put(0, 0, 0, 0, asp, per); w.letGo(0, () => { told++; }); w.wipe(); w.step(9); expect(told).toBe(0); expect(w.any).toBe(false); });
});
