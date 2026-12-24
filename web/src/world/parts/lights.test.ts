import { describe, expect, it } from 'vitest';
import { Lights, LIGHTS, STRIDE, type Glass } from './lights';
import type { Stroke } from '../../core/shapes';

const glass: Glass = { eye: [0, -8, 45], ahead: [0, 0, -1], right: [1, 0, 0], up: [0, 1, 0], wide: .4, middle: [0, -8, 0], time: 0 };
const lights = () => new Lights({} as WebGL2RenderingContext);
const run = (l: Lights, seconds: number, dt = 1 / 30) => { for (let t = 0; t < seconds; t += dt) l.step(dt, glass); };
const sound = (l: Lights) => { for (const n of l.seen) if (!Number.isFinite(n)) return false; return true; };
const bright = (l: Lights) => { let n = 0; for (let i = 7; i < l.seen.length; i += STRIDE) n += l.seen[i]; return n; };
const ring: Stroke = Array.from({ length: 60 }, (_, i) => (i % 2 ? .2 * Math.sin((i >> 1) / 28 * 6.28) : .4 * Math.cos((i >> 1) / 28 * 6.28)));

describe('living light', () => {
  it('lets a word go, letter by letter, until the water is empty', () => {
    const l = lights(), pen = l.pen(1), told: number[] = [];
    for (let i = 0; i < 90; i++) pen.put(-.5 + i / 90, .1, Math.floor(i / 30));
    run(l, 1); expect(bright(l)).toBeGreaterThan(20);
    pen.letGo((n) => told.push(n)); run(l, 30);
    expect(told).toEqual([0, 1, 2, -1]);
    expect(l.writing).toBeUndefined(); expect(l.busy).toBe(false); expect(sound(l)).toBe(true);
  });
  it('keeps at most three drawings, each alive, and frees them when asked', () => {
    const l = lights();
    for (let i = 0; i < 5; i++) { expect(l.wake([ring], 0, true)).toBe(true); run(l, 1); }
    expect(l.drawn).toHaveLength(3); run(l, 8); expect(sound(l)).toBe(true);
    l.drawn[0].touch(); run(l, 3); expect(sound(l)).toBe(true);
    l.free(); run(l, 4); expect(l.count).toBe(0);
    expect(l.wake([], 0, true)).toBe(false);
  });
  it.each([0, 1, 2, 3])('breathes and sinks at level %s within its share of lights', (level) => {
    const l = lights();
    for (let t = 0; t < 20; t += 1 / 20) { l.breathe(.5 - .5 * Math.cos(t), level); l.sink(1, 1, level, () => [[0, 0], [.2, .1], [-.3, 0]]); l.step(1 / 20, glass); }
    expect(l.count).toBe(LIGHTS[level].jelly + LIGHTS[level].stars); expect(sound(l)).toBe(true);
    l.breathe(null, level); l.sink(0, 1, level, () => []); run(l, 4); expect(l.count).toBe(0);
  });
  it('survives a long pause between two frames', () => {
    const l = lights(); l.pen(0).put(0, 0, 0); l.wake([ring], 0, true); l.breathe(1, 0);
    l.step(.25, glass); l.step(.001, glass); expect(sound(l)).toBe(true);
  });
});
