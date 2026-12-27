import { beforeAll, describe, expect, it } from 'vitest';
import { clouds, type GL } from '../ride/gl';
import { Eye, slide } from './below';
import { Drive } from './drive';
import { Ground, PLACES } from './ground';

// Among ice and rock: you are never inside, and neither is the eye behind you nor the way between the two.
let g: Ground;
beforeAll(async () => {
  const frame = globalThis.requestAnimationFrame; globalThis.requestAnimationFrame = ((f: FrameRequestCallback) => setTimeout(() => f(0), 0)) as unknown as typeof requestAnimationFrame;
  const nothing = new Proxy({}, { get: () => () => ({}) }) as unknown as GL; await clouds(nothing, (a) => { g = new Ground(a); }); globalThis.requestAnimationFrame = frame;
}, 60000);
const inside = (x: number, y: number, z: number, room: number) => y < g.land(x, z) + room || g.roof(x, z) < 50 && y > g.roof(x, z) - room;

describe('walls', () => {
  it.each([['ice', 3.4, 1], ['ice', 7.5, 2], ['fire', 7.5, 3], ['sleep', 3.4, 4]] as const)('%s, an animal of %s m: a minute of swimming here and there', (song, size, seed) => {
    let r = seed * 7919; const chance = () => (r = (r * 16807) % 2147483647) / 2147483647, d = new Drive(), eye = new Eye(); d.settle(song, g); d.way = chance() * 6;
    let bad = 0, blind = 0, n = 0, until = 0, stick: { x: number; y: number } | null = null; const dt = 1 / 30, dist = 5.8, lift = .4;
    for (let t = 0; t < 60; t += dt) {
      if (t > until) { until = t + 1 + chance() * 3; stick = chance() < .3 ? null : { x: chance() * 2 - 1, y: (chance() * 2 - 1) * .24 }; }
      d.step(dt, { stick, cruise: 2.6, size, beat: 1, song: PLACES[song] ? song : 'focus', floor: g, pillars: [], still: 1 }); slide(g, d, size, dt); if (d.dry) continue; n++;
      if (inside(d.x, d.y, d.z, .2)) bad++;
      eye.step(dt, g, d, d.y, dist, lift, false); const l = lift + eye.rise, near = dist * eye.tight, [a, up, back] = eye.held(g, d, d.y + .3, [0, Math.sin(l) * near, Math.cos(l) * near]), s = Math.sin(d.way), c = Math.cos(d.way);
      for (const f of [.3, .5, .7, .85, 1]) if (inside(d.x + (c * a - s * back) * f, d.y + .3 + up * f, d.z + (s * a + c * back) * f, .05)) { blind++; break; }
    }
    expect(n).toBeGreaterThan(900); expect(bad / n).toBeLessThan(.005); expect(blind / n).toBeLessThan(.01);
  });
});
