import { describe, expect, it } from 'vitest';
import { ARCH } from '../parts/props-air';
import { palette } from '../ride/sky';
import { Isles, morning, SKIES, sunOver } from './aloft';
import { Drive, type Pillar } from './drive';
import { effects, skyWorld } from './ensemble';
import { CLOUDS, PLACES, UP } from './layers';

const bright = (c: readonly number[]) => c[0] * .21 + c[1] * .72 + c[2] * .07;
const make = () => new Isles(undefined as unknown as WebGL2RenderingContext, undefined as unknown as WebGLVertexArrayObject);
const floor = { land: () => -8 };

describe('the four skies', () => {
  it('every world above the clouds has one, and none of the others', () => { for (const id of Object.keys(PLACES)) expect(id in SKIES, id).toBe(skyWorld(id)); expect(effects).toBeTypeOf('function'); });
  it.each(Object.entries(SKIES))('%s: night, evening and day follow one another, softly', (_, { stops, sun }) => {
    let last = -1; for (let h = 0; h <= 1.0001; h += .02) { const p = palette(h, stops), now = bright(p.lit) + bright(p.hor); expect(now).toBeGreaterThanOrEqual(last - .012); last = now; }
    const [night, evening, noon] = [0, .32, 1].map((h) => palette(h, stops)); expect(bright(night.hor)).toBeLessThan(.2); expect(bright(noon.hor)).toBeGreaterThan(.7);
    expect(evening.hor[0]).toBeGreaterThan(evening.hor[2] * 1.25); expect(night.hor[2]).toBeGreaterThan(night.hor[0] * 1.5);
    // The shade in a cloud is blue-violet and never dark by day.
    expect(noon.shade[2]).toBeGreaterThan(noon.shade[0]); expect(bright(noon.shade)).toBeGreaterThan(.33); expect(sun[1]).toBeGreaterThan(sun[0]);
  });
  it('no two of them have the same light', () => {
    const all = Object.values(SKIES).map((s) => palette(1, s.stops)); expect(new Set(Object.values(SKIES).map((s) => s.shape)).size).toBe(4);
    for (const [i, a] of all.entries()) for (const b of all.slice(0, i)) expect(Math.hypot(...a.top.map((v, k) => v - b.top[k]), ...a.hor.map((v, k) => v - b.hor[k]))).toBeGreaterThan(.22);
  });
  it('the morning in Wake grows slowly, and only there', () => {
    let last = morning(0); expect(last).toBe(0); for (let t = 1; t < 900; t++) { const now = morning(t); expect(now).toBeGreaterThanOrEqual(last); expect(now - last).toBeLessThan(.004); last = now; } expect(last).toBe(1);
    expect(sunOver('wake', .5, 600)).toBeGreaterThan(sunOver('wake', .5, 0) + 3); expect(sunOver('ocean', .5, 600)).toBe(sunOver('ocean', .5, 0));
  });
});

describe('what stands in the sea of the sky', () => {
  it.each(Object.keys(SKIES))('%s: six minutes by itself and with a hand: never into a stone, and an arch leads through', (world) => {
    const isles = make(), d = new Drive(), pillars: Pillar[] = []; d.enter(world, floor); let through = 0, seen = 0;
    for (let i = 0; i < 7200; i++) {
      pillars.length = 0; isles.pillars(pillars, d.x, d.z); const hand = i % 1600 > 1100 ? { x: Math.sin(i / 90) * .8, y: Math.cos(i / 70) * .6 } : null, x = d.x, y = d.y, z = d.z;
      d.step(.05, { stick: hand, cruise: 2.4, size: 1.72, beat: 1, song: world, floor, pillars, still: 1 }); d.limitStep(x, y, z, .05); isles.survey(world, d.x, d.z, i * .05, d.passage); seen = Math.max(seen, isles.all.length);
      expect(d.y).toBeGreaterThan(CLOUDS); for (const p of pillars) if (d.y < p.top) expect(Math.hypot(d.x - p.x, d.z - p.z), `${world} at ${(i * .05).toFixed(1)}`).toBeGreaterThan(p.r);
      for (const q of isles.all) if (q.id === 'sea-arch' && Math.hypot(d.x - q.x, d.z - q.z) < 4) { through++; if (q.s > 66) expect(d.y).toBeLessThan(UP + ARCH.top * q.s); }
    }
    if (world === 'ocean') expect(through).toBeGreaterThan(20);
    expect(seen > 0).toBe(SKIES[world].things.length > 0); expect(seen).toBeLessThan(230);
  });
  it.each([1.6, 2, 2.4, 3])('untouched at %s m/s you see an arch whole, and then go through the middle of it', (cruise) => {
    const isles = make(), d = new Drive(), pillars: Pillar[] = [], half = 393 / 760 / 1.62, met = new Map<object, { whole: boolean; cover: number; inner: number; d: number }>(); d.enter('ocean', floor);
    for (let i = 0; i < 9600; i++) {
      pillars.length = 0; isles.pillars(pillars, d.x, d.z); d.step(.05, { stick: null, cruise, size: 1.72, beat: 1, song: 'ocean', floor, pillars, still: 1 }); isles.survey('ocean', d.x, d.z, i * .05, d.passage);
      const s = Math.sin(d.way), c = Math.cos(d.way), ex = d.x - 5 * s, ez = d.z + 5 * c;
      for (const q of isles.all) if (q.id === 'sea-arch' && d.passage.sights.some((p) => Math.hypot(p.x - q.x, p.z - q.z) < 3)) {
        const legs = ARCH.legs.map(([at, r]) => { const x = q.x + Math.cos(q.a) * at * q.s - ex, z = q.z - Math.sin(q.a) * at * q.s - ez, on = x * s - z * c, w = half * on; return { on, w, l: x * c + z * s - r * q.s, r: x * c + z * s + r * q.s }; }).sort((a, b) => a.l - b.l), far = Math.hypot(q.x - d.x, q.z - d.z);
        let m = met.get(q); if (!m) met.set(q, m = { whole: false, cover: 0, inner: 9, d: 999 }); if (far > m.d + 1) continue; m.d = Math.min(m.d, far); if (legs.some((k) => k.on < 1)) continue; if (legs.every((k) => k.l > -k.w && k.r < k.w)) m.whole = true;
        for (const k of legs) if (far < 60) m.cover = Math.max(m.cover, (Math.min(k.w, k.r) - Math.max(-k.w, k.l)) / (2 * k.w));
        if (far < 60) m.inner = Math.min(m.inner, -legs[0].r / legs[0].w, legs[1].l / legs[1].w);
      }
    }
    const been = [...met.values()].filter((m) => m.d < 12);
    // Of its last sixty metres: no leg covers a third of the picture, and none comes into the middle third.
    expect(been.length).toBeGreaterThan(2);
    for (const m of been) { expect(m.whole).toBe(true); expect(m.cover).toBeLessThan(1 / 3); expect(m.inner).toBeGreaterThan(1 / 3); expect(m.d).toBeLessThan(3); }
  });
  it('coming back you find it as it was', () => {
    for (const world of ['ocean', 'wake', 'skipping']) {
      const [a, b] = [make(), make()], d = new Drive(); d.enter(world, floor); const list = (q: Isles) => q.all.map((t) => `${t.id} ${t.x.toFixed(2)} ${t.z.toFixed(2)} ${t.s.toFixed(2)}`).sort();
      a.survey(world, d.x, d.z, 0, d.passage); const first = list(a); a.survey(world, d.x + 60, d.z, 1, d.passage); a.survey(world, d.x, d.z, 2, d.passage); expect(list(a)).toEqual(first);
      b.survey(world, d.x, d.z, 0, d.passage); expect(list(b)).toEqual(first); expect(first.length).toBeGreaterThan(3);
    }
  });
});
