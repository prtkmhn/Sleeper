import { describe, expect, it } from 'vitest';
import { Hands } from './hands';

const SR = 24000, STEP = 32, HZ = [70, 220, 440, 900];
/** Four parts, each a tone of its own, through the hands. Returns how loud each tone is at the end, against how it came in. */
function play(faders: number[][], seconds = 1.5): number[] {
  const h = new Hands(), n = Math.round(seconds * SR), parts = Array.from({ length: 8 }, (_, c) => Float32Array.from({ length: n }, (_, i) => .1 * Math.sin(2 * Math.PI * HZ[c >> 1] * i / SR)));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) { if (i % STEP === 0) { h.faders = faders[Math.min(faders.length - 1, Math.floor(i / n * faders.length))]; h.ease(STEP / SR); } h.tick(parts, i); out[i] = h.left; }
  const from = n - SR / 2;
  return HZ.map((hz) => { let a = 0, b = 0; for (let i = from; i < n; i++) { a += out[i] * Math.sin(2 * Math.PI * hz * i / SR); b += out[i] * Math.cos(2 * Math.PI * hz * i / SR); } return Math.hypot(a, b) / (SR / 4) / .1; });
}
describe('the four real parts in the animals\' hands', () => {
  it('leaves the song exactly as it was recorded when nobody touches it', () => { for (const g of play([[1, 1, 1, 1]])) expect(g).toBeCloseTo(1, 3); });
  it('takes one instrument away completely and leaves the others as they were', () => {
    const [a, b, c, d] = play([[1, 1, 0, 1]]);
    expect(c).toBeLessThan(.001); for (const g of [a, b, d]) expect(g).toBeCloseTo(1, 2);
  });
  it('gives it back when it is turned up again', () => { for (const g of play([[1, 1, 0, 1], [1, 1, 1, 1]], 4)) expect(g).toBeCloseTo(1, 2); });
  it('brings one well in front, and the whole does not get much louder', () => {
    const g = play([[1, 2, 1, 1]], 5), all = Math.sqrt(g.reduce((s, x) => s + x * x, 0) / 4);
    expect(20 * Math.log10(g[1] / g[0])).toBeGreaterThan(8); expect(20 * Math.log10(all)).toBeLessThan(3);
  });
  it('tells each animal how loud its own part is', () => {
    const h = new Hands(), parts = Array.from({ length: 8 }, (_, c) => new Float32Array(SR).fill(c >> 1 === 2 ? .1 : 0));
    for (let i = 0; i < SR; i++) { if (i % STEP === 0) h.ease(STEP / SR); h.tick(parts, i); }
    expect(h.level[2]).toBeGreaterThan(.5); expect(h.level[0]).toBe(0);
  });
  it('glides: no step a loudspeaker would click on', () => {
    const h = new Hands(), parts = Array.from({ length: 8 }, () => new Float32Array(SR).fill(.1)); let before = -1, most = 0;
    for (let i = 0; i < SR; i++) { if (i % STEP === 0) { h.faders = i < SR / 2 ? [1, 1, 1, 1] : [0, 2, 1, 0]; h.ease(STEP / SR); } h.tick(parts, i); if (before >= 0) most = Math.max(most, Math.abs(h.left - before)); before = h.left; }
    expect(most).toBeLessThan(.006);
  });
});
