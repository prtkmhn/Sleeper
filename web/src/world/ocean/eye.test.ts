import { beforeAll, describe, expect, it } from 'vitest';
import { clouds, type GL } from '../ride/gl';
import { Eye, slide } from './below';
import { Drive } from './drive';
import { around, Ground, KINDS, PLACES, UP } from './ground';
import { HOME_RIDE, RIDES } from './kinds';
import { layerOf } from './layers';

// The eye that follows you never ends up in the shell of the animal that carries you, whatever stands behind it.
let grain!: Float32Array;
beforeAll(async () => {
  const frame = globalThis.requestAnimationFrame; globalThis.requestAnimationFrame = ((f: FrameRequestCallback) => setTimeout(() => f(0), 0)) as unknown as typeof requestAnimationFrame;
  const nothing = new Proxy({}, { get: () => () => ({}) }) as unknown as GL; await clouds(nothing, (a) => { grain = a; }); globalThis.requestAnimationFrame = frame;
}, 60000);
const LIFT = 23 * Math.PI / 180;

describe('the eye behind you', () => {
  it.each(Object.keys(PLACES).filter((id) => layerOf(id) !== 'sky'))('%s: two minutes among everything that stands there, and it is never inside your animal', (world) => {
    const g = new Ground(grain), d = new Drive(), eye = new Eye(), size = RIDES.find((r) => r.id === HOME_RIDE[world])!.size, least = Eye.least(size), dt = 1 / 25;
    g.world = world; d.enter(world, g); let nearest = 99, before = 0, jump = 0, r = world.length * 7919; const chance = () => (r = (r * 16807) % 2147483647) / 2147483647;
    let stick: { x: number; y: number } | null = null, until = 0, px = 1e9, pz = 0;
    for (let t = 0; t < 120; t += dt) {
      // Straight through the thick of it, where nothing has made room: columns wherever the dice have put a rock.
      if (Math.hypot(d.x - px, d.z - pz) > 8) { px = d.x; pz = d.z; g.columns.length = 0; for (const k of KINDS) if (k.thick && k.home === g.home) for (const s of around(g, k, px, pz, 34)) if (s.s > 2) g.columns.push({ x: s.x, z: s.z, r: s.s * k.thick, top: s.y + s.s * (k.thick < .3 ? .95 : .5) }); }
      if (t > until) { until = t + 1 + 4 * chance(); stick = chance() < .4 ? null : { x: 2 * chance() - 1, y: .3 * (2 * chance() - 1) }; }
      d.step(dt, { stick, cruise: 2, size, beat: 1, song: world, floor: g, pillars: g.columns, still: 1 }); slide(g, d, size, dt); if (d.dry) continue;
      eye.step(dt, g, d, d.y, 5, LIFT, false, 0, least);
      const a = LIFT + eye.rise, l = 5 * eye.tight, [, up, back] = eye.held(g, d, d.y + .3, [0, Math.min(UP - .75 - d.y - .3, Math.sin(a) * l), Math.cos(a) * l], 0, least), far = Math.hypot(up, back);
      nearest = Math.min(nearest, far); if (t > .2) jump = Math.max(jump, Math.abs(far - before)); before = far;
    }
    expect(nearest).toBeGreaterThan(least - .05); expect(nearest).toBeGreaterThan(size * .6); expect(jump).toBeLessThan(.55);
  });
  it('a wall right behind you: it rises over you, slowly, and comes down again when there is room', () => {
    const g = new Ground(new Float32Array(4), 1); g.land = () => -8; g.roof = () => 99; g.aboveLand = (_x, _z, h) => h > -8; g.columns.push({ x: 0, z: 3, r: 1.8, top: -3.2 });
    const eye = new Eye(), at = { x: 0, z: 0, way: 0, speed: 0, rate: 0 }, least = Eye.least(3), look = () => { eye.step(.04, g, at, -5, 5, LIFT, false, 0, least); const a = LIFT + eye.rise, l = 5 * eye.tight; return eye.held(g, at, -4.7, [0, Math.sin(a) * l, Math.cos(a) * l], 0, least); };
    let p = look(), quick = 0; for (let i = 0; i < 150; i++) { const n = look(); quick = Math.max(quick, Math.hypot(n[1] - p[1], n[2] - p[2])); p = n; }
    expect(Math.hypot(p[1], p[2])).toBeGreaterThan(least - .02); expect(g.clear(0, -4.7 + p[1], p[2])).toBe(true); expect(quick).toBeLessThan(.8);
    g.columns.length = 0; for (let i = 0; i < 400; i++) p = look(); expect(p[2]).toBeGreaterThan(4.4); expect(p[1]).toBeLessThan(2.2);
  });
});
