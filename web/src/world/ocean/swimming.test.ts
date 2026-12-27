import { afterEach, describe, expect, it, vi } from 'vitest';
import { carryMix, songMix } from '../../core/mix';
import { OCEAN_SONGS } from '../../core/stage';
import { effects, skyWorld } from './ensemble';
import { seaMix } from './heard';
import { CAST, KIND, Life, seen, type Around } from './life';
import { CLOUDS } from './layers';

afterEach(() => vi.restoreAllMocks());

describe('a minute in the current', () => {
  for (const song of OCEAN_SONGS) it(song + ' has room for a return pass', () => {
    let seed = 7;
    vi.spyOn(Math, 'random').mockImplementation(() => (seed = seed * 16807 % 2147483647) / 2147483647);
    const life = new Life(), sky = skyWorld(song);
    const o: Around = {
      x: 0, y: sky ? CLOUDS + 4 : 0, z: 0, way: 0, climb: 0, speed: 2, wide: .285,
      levels: [1, 1, 1, 1], notes: [0, 0, 0, 0], full: .5, rest: 0, still: 1, floor: { land: () => -8 }, sky,
    };
    const initial = carryMix(song, { ocean: .5, ambience: .25, mixes: {} });
    life.sounds = effects(sky, 'white', seaMix(song, songMix(initial.mix), initial.trims)).filter(f => f.level > 0);
    life.play(song);
    const tracks = new Map<number, { y: number; z: number; angle: number }>();
    const groups = new Map([...CAST[song], ...life.sounds].filter(f => KIND[f.kind]).map(f =>
      [f.kind, { min: Infinity, max: 0, yaw: 0, lo: 0, hi: 0 }]));
    let rise = 0, passed = 0, behind = 0, front = Infinity, gap = Infinity;
    for (let frame = 0; frame < 1800; frame++) {
      o.z -= o.speed / 30;
      life.step(1 / 30, o);
      for (const a of life.all) {
        const [x, y, z] = seen(a.p, o), last = tracks.get(a.id);
        if (last && sky) rise = Math.max(rise, Math.abs(y - last.y) * 30);
        if (last && z * last.z < 0) {
          if (z > 0) behind++;
          else passed++;
        }
        const distance = Math.hypot(x, y - o.y, z);
        if (z <= 0 && Math.abs(x) < .54) front = Math.min(front, distance);
        // Follow one individual throughout, so the changing size of a
        // school cannot counterfeit a change of angle or distance.
        if (!a.nth) {
          const stat = groups.get(a.kind.id)!;
          stat.min = Math.min(stat.min, distance);
          stat.max = Math.max(stat.max, distance);
          if (last) {
            const turn = a.way - last.angle;
            stat.yaw += Math.atan2(Math.sin(turn), Math.cos(turn));
          }
          stat.lo = Math.min(stat.lo, stat.yaw);
          stat.hi = Math.max(stat.hi, stat.yaw);
        }
        for (const b of life.all) if (a.id > b.id) {
          const separation = Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1], a.p[2] - b.p[2]);
          gap = Math.min(gap, separation / (a.u.S + b.u.S));
        }
        tracks.set(a.id, { y, z, angle: a.way });
      }
    }
    for (const [name, stat] of groups) {
      expect(stat.max, name).toBeGreaterThan(0);
      expect(1 - stat.min / stat.max, name).toBeGreaterThanOrEqual(.4);
      expect((stat.hi - stat.lo) * 180 / Math.PI, name).toBeGreaterThanOrEqual(35);
    }
    expect(passed).toBeGreaterThan(0);
    expect(behind).toBeGreaterThan(0);
    if (sky) expect(rise).toBeLessThan(4);
    expect(front).toBeGreaterThanOrEqual(2.5);
    // Inscribed body volumes. The live solver extends these along the
    // spine or wing axis, beyond this common minimum.
    expect(gap).toBeGreaterThanOrEqual(.285);
  });
});
