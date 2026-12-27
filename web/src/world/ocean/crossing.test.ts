import { beforeAll, describe, expect, it } from 'vitest';
import { clouds, type GL } from '../ride/gl';
import { Drive } from './drive';
import { Ground } from './ground';
import { layerAt, layerOf, PLACES, songAt, UP } from './layers';

// The floor of the ocean itself, out of the same numbers as in the app, and not a drawing of it.
let floor: Ground;
beforeAll(async () => {
  const frame = globalThis.requestAnimationFrame; globalThis.requestAnimationFrame = ((f: FrameRequestCallback) => setTimeout(() => f(0), 0)) as unknown as typeof requestAnimationFrame;
  const nothing = new Proxy({}, { get: () => () => ({}) }) as unknown as GL; await clouds(nothing, (a) => { floor = new Ground(a); }); globalThis.requestAnimationFrame = frame;
}, 60000);
const still = { stick: null, cruise: 1.6, size: 3, beat: 1.2, pillars: [], still: 1 } as const;

describe('through the real ocean, from layer to layer', () => {
  it('from every layer the way leads to every song, never through the floor, and never in a jump', () => {
    for (const from of ['ocean', 'focus', 'rain', 'lullaby', 'fire']) for (const to in PLACES) {
      if (to === from) continue; const d = new Drive(); d.settle(from, floor); d.go(to); let t = 0, least = 9, leap = 0, song = from;
      for (; t < 150 && d.going; t += .05) { const [x, y, z] = [d.x, d.y, d.z]; d.step(.05, { ...still, song: from, floor }); least = Math.min(least, d.y - floor.land(d.x, d.z)); leap = Math.max(leap, Math.hypot(d.x - x, d.y - y, d.z - z)); song = songAt(d.x, d.z, song, d.y); }
      expect([from, to, d.going, song]).toEqual([from, to, null, to]); expect(least, `${from} ${to}`).toBeGreaterThan(.2); expect(leap).toBeLessThan(1); expect(layerAt(d.y, layerOf(to))).toBe(layerOf(to));
    }
  }, 60000);
  it('one finger is enough: down from the sky to the deep, and up again to the sky', () => {
    const d = new Drive(); d.settle('ocean', floor); const seen: string[] = []; let was = layerAt(d.y); const hold = (y: number, stop: string) => { let t = 0; for (; t < 120 && was !== stop; t += .05) { d.step(.05, { ...still, stick: { x: 0, y }, song: 'ocean', floor }); const now = layerAt(d.y, was); if (now !== was) seen.push(now); was = now; } return t; };
    expect(hold(-1, 'deep')).toBeLessThan(70); expect(hold(1, 'sky')).toBeLessThan(60); expect(seen).toEqual(['shelf', 'deep', 'shelf', 'sky']); expect(d.y).toBeGreaterThan(UP);
  }, 60000);
});
