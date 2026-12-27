import { expect, it } from 'vitest';
import { opening } from './opening';
import { SHARED } from '../ride/shaders';
import { SHADERS } from './water';
import { formOf } from '../parts/forms';
import { castKey, usable } from '../parts/model-cache';
import { sculpt } from '../parts/sculpt';

const pass: [string, string] = ['vertex', 'fragment'];
const water: typeof SHADERS = { ...SHADERS, body: pass, hollow: pass };

it('links only the needed lens and habitat before the first picture', () => {
  const deep = opening('deep', 3, SHARED, water);
  expect(deep.first.body).toBe(pass);
  expect(deep.first.lensPlain).toBe(SHARED.lensPlain);
  expect(deep.first.lensBright).toBeUndefined();
  expect(deep.first.blade).toBeUndefined();
  expect(deep.later.blade).toBe(water.blade);
  expect(deep.later.prop).toBe(water.prop);
  const kelp = opening('kelp', 0, SHARED, water);
  expect(kelp.first.lensBright).toBe(SHARED.lensBright);
  expect(kelp.first.blade).toBe(water.blade);
  const sky = opening('sky', 1, SHARED, water);
  expect(sky.first.hollow).toBe(pass);
  expect(sky.first.floor).toBeUndefined();
  expect(sky.later.floor).toBe(water.floor);
  for (const {first, later} of [deep, kelp, sky]) {
    for (const [id, source] of Object.entries(water)) {
      expect(first[id] ?? later[id]).toBe(source);
      expect(!!first[id]).not.toBe(!!later[id]);
    }
  }
});

it('distinguishes different shapes and rejects incomplete stored meshes', () => {
  const key = castKey('manta', [.26], { most: 6800 });
  expect(castKey('manta', [.26], { most: 6800 })).toBe(key);
  expect(castKey('manta', [.26, .1], { most: 6800 })).not.toBe(key);
  expect(castKey('manta', [.26], { most: 6800, slim: 2 })).not.toBe(key);
  expect(castKey('seal', [.26], { most: 6800 })).not.toBe(key);
  const mesh = sculpt(formOf('manta')!, .26, { most: 6800 });
  expect(usable(structuredClone([mesh]), 1)).toBe(true);
  expect(usable([mesh], 2)).toBe(false);
  expect(usable([{ ...mesh, fin: new Float32Array() }], 1)).toBe(false);
  expect(usable(undefined, 1)).toBe(false);
});
