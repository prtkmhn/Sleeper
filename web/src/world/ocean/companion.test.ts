import { expect, it } from 'vitest';
import { OCEAN_SONGS } from '../../core/stage';
import { carryMix, songMix } from '../../core/mix';
import { seaMix } from './heard';
import { effects, skyWorld } from './ensemble';
import { Life, seen } from './life';
import { CLOUDS } from './layers';

it('keeps the family leaders alongside on their own shoulder in each world', () => {
  for (const song of OCEAN_SONGS) {
    const sky = skyWorld(song), life = new Life();
    const initial = carryMix(song, { ocean: .5, ambience: .25, mixes: {} });
    life.sounds = effects(sky, 'white', seaMix(song, songMix(initial.mix), initial.trims)).filter(f => f.level > 0);
    life.play(song);
    const o = { x: 0, y: sky ? CLOUDS + 4 : 0, z: 0, way: 0, climb: 0, speed: 2, wide: .285,
      levels: [1, 1, 1, 1], notes: [0, 0, 0, 0], full: .5, rest: 0, still: 1, floor: { land: () => -8 }, sky };
    // After the five-second arrival, sample 55 s at 20 Hz. Each leader
    // should be within 10 m ahead to 3 m behind on its own side at least
    // 80% of the time and on the opposite flank at most 5%.
    const along = [0, 0, 0, 0], across = [0, 0, 0, 0];
    for (let frame = 0; frame < 1200; frame++) {
      o.z -= .1;
      life.step(.05, o);
      if (frame < 100) continue;
      for (const a of life.all) if (!a.nth && !a.sound && !a.guest) {
        const [x, , z] = seen(a.p, o);
        const side = (a.band % 2 ? 1 : -1) * x;
        if (side > .54 && z > -10 && z < 3) along[a.band]++;
        if (side < -.54) across[a.band]++;
      }
    }
    expect(Math.min(...along), song).toBeGreaterThanOrEqual(880);
    expect(Math.max(...across), song).toBeLessThanOrEqual(55);
  }
}, 30000);

it('brings every enabled family back on arrival even after a long swim without notes', () => {
  const life = new Life();
  life.sounds = [];
  const o = { x: 0, y: 0, z: 0, way: 0, climb: 0, speed: 2, wide: .285,
    levels: [1, 1, 1, 1], notes: [0, 0, 0, 0], full: .5, rest: 0, still: 1, floor: { land: () => -8 }, sky: false };
  const bands = () => new Set(life.all.filter(a => !a.sound && !a.guest && !a.leaving).map(a => a.band));
  for (const song of [...OCEAN_SONGS, 'ice', 'ice']) {
    life.all.length = 0;
    life.play(song);
    o.sky = skyWorld(song);
    o.y = o.sky ? CLOUDS + 4 : 0;
    for (let i = 0; i < 80; i++) {
      o.z -= .1;
      life.step(.05, o);
      if (i === 4 || i === 79) expect(bands(), song).toEqual(new Set([0, 1, 2, 3]));
    }
  }
  life.all.length = 0;
  life.play('lullaby');
  o.levels[1] = 0;
  for (let i = 0; i < 60; i++) life.step(.05, o);
  expect(bands()).toEqual(new Set([0, 2, 3]));
});
