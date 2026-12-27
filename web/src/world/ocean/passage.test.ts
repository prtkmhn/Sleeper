import { beforeAll, describe, expect, it } from 'vitest';
import { clouds, type GL } from '../ride/gl';
import { Eye, slide } from './below';
import { Drive } from './drive';
import { around, Ground, KINDS, ROUND } from './ground';
import { CLOUDS, layerOf, PLACES, UP } from './layers';
import { cruiseAt, Voyage } from './passage';

let floor: Ground;
beforeAll(async () => {
  const frame = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = ((f: FrameRequestCallback) => setTimeout(() => f(0), 0)) as unknown as typeof frame;
  try {
    await clouds(new Proxy({}, { get: () => () => ({}) }) as unknown as GL, a => { floor = new Ground(a); });
  } finally { globalThis.requestAnimationFrame = frame; }
});

const step = (d: Drive, cruise: number, stick: { x: number; y: number } | null, dt = .05) => {
  const { x, y, z } = d;
  d.step(dt, { stick, cruise, size: 3, beat: 1.2, song: d.place, floor, pillars: [], still: 1 });
  slide(floor, d, 3, dt);
  d.limitStep(x, y, z, dt);
  return Math.hypot(d.x - x, d.y - y, d.z - z) / dt;
};

describe('a chosen ocean', () => {
  it('changing songs leaves the map alone and visiting a world leaves a chosen song alone', () => {
    const v = new Voyage('lullaby');
    v.song = 'move';
    expect(v.at).toBe('lullaby');
    v.choose('fire');
    expect(v.advance(5, false)).toBe(false);
    expect(v.at).toBe('lullaby');
    expect(v.advance(2, true)).toBe(true);
    expect([v.at, v.song]).toEqual(['fire', 'move']);
  });
  it('uses the three cruise speeds and reserves a leap for a flick', () => {
    expect([0, .5, 1].map(cruiseAt)).toEqual([1.2, 2, 3.5]);
    const d = new Drive();
    floor.world = 'focus'; d.enter(floor.world, floor);
    for (let i = 0; i < 400; i++) step(d, 2, { x: 0, y: 1 });
    expect(d.y).toBeLessThan(UP);
    d.leap();
    let crossings = 0;
    for (let i = 0; i < 400; i++) {
      const wet = !d.dry;
      step(d, 2, null);
      if (wet && d.dry) crossings++;
    }
    expect(crossings).toBe(1);
    expect(d.dry).toBe(false);
  });

  for (const world of Object.keys(PLACES)) it(world + ' stays itself for ten minutes each, guided and free', () => {
    floor.world = world;
    const sky = layerOf(world) === 'sky';
    for (const manual of [false, true]) {
      const v = new Voyage(world), d = new Drive();
      d.enter(world, floor);
      let seed = 8217;
      const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
      let stick = null, peak = 0, min = Infinity, max = -Infinity;
      const sights = new Set<number>();
      for (let i = 0; i < 12000; i++) {
        if (manual && i % 50 === 0) stick = random() < .2 ? null : { x: random() * 2 - 1, y: random() * 2 - 1 };
        const speed = step(d, manual ? 3.5 : 2, stick);
        peak = Math.max(peak, speed, d.speed);
        min = Math.min(min, d.y); max = Math.max(max, d.y);
        if (d.passage.sights.length) sights.add(d.passage.sights[d.passage.sights.length - 1].index);
        if (v.advance(.05, false) || v.at !== world || v.song !== world || d.place !== world || floor.home !== PLACES[world].home) throw Error('left ' + world);
        if (i % 100 === 0) {
          expect(floor.land(d.x, d.z)).toBeCloseTo(floor.land(d.x + ROUND, d.z - ROUND), 4);
          expect(floor.roof(d.x, d.z)).toBeCloseTo(floor.roof(d.x - ROUND, d.z + ROUND), 4);
        }
      }
      expect(peak).toBeLessThanOrEqual(4.000001);
      expect(sky ? min > CLOUDS : max < UP).toBe(true);
      if (!manual) expect(sights.size).toBeGreaterThanOrEqual(23);
    }
  });
});

describe('clearance and the local floor on both sides of a repeat', () => {
  it('enters the ice hall from the map without squeezing the camera into the animal', () => {
    floor.world = 'ice';
    const d = new Drive(), eye = new Eye();
    d.way = 1.8;
    d.enter('ice', floor);
    let least = 5;
    for (let i = 0; i < 240; i++) {
      d.step(.05, { stick: null, cruise: 2, size: 3.2, beat: 1, song: 'ice', floor, pillars: [], still: 1 });
      slide(floor, d, 3.2, .05);
      eye.step(.05, floor, d, d.y, 5, .4, false);
      const a = .4 + eye.rise, l = 5 * eye.tight;
      const at = eye.held(floor, d, d.y + .3, [0, Math.sin(a) * l, Math.cos(a) * l]);
      least = Math.min(least, at[2]);
    }
    expect(least).toBeGreaterThan(3);
    expect(d.z).toBeLessThan(PLACES.ice.z - 15);
  });
  it('leaves room behind the mount on every heading into Odyssey', () => {
    floor.world = 'odyssey';
    const { x, z } = PLACES.odyssey;
    for (const k of KINDS) {
      if (k.id !== 'deep-arch' && !k.thick) continue;
      const rocks = around(floor, k, x, z, 32);
      if (k.id === 'deep-spire') expect(rocks.length).toBeGreaterThanOrEqual(4);
      for (const q of rocks) {
        if (q.s <= 2) continue;
        const clearance = Math.hypot(q.x - x, q.z - z) - q.s * (k.thick ?? .67);
        expect(clearance, k.id).toBeGreaterThanOrEqual(18);
      }
    }
  });
  it('keeps the sight line under a lintel and between the supports', () => {
    const g = new Ground(new Float32Array(4), 1);
    g.arches.push({ x: 0, y: -48, z: 0, a: 0, t: 0, s: 18, id: 1 });
    expect(g.clear(0, -42, 0)).toBe(true);
    expect(g.clear(0, -39, 0)).toBe(false);
    expect(g.clear(8, -44, 0)).toBe(false);
    expect(g.clear(0, -39, 6)).toBe(true);
  });
  it('keeps the selected habitat across the old boundaries in every direction', () => {
    for (const world of Object.keys(PLACES)) {
      floor.world = world;
      const { home } = PLACES[world];
      for (let x = -1000; x <= 1000; x += 25) for (const z of [-125, 0, 125, 250]) {
        expect(floor.islands(x, z)).toEqual([Number(home === 'ice'), Number(home === 'fire')]);
        expect(floor.wood(x, z)).toBe(Number(home === 'kelp'));
        expect(floor.land(x, z) < -30).toBe(layerOf(world) === 'deep');
        expect(Math.abs(floor.land(x - .001, z) - floor.land(x + .001, z))).toBeLessThan(.04);
      }
    }
  });
});
