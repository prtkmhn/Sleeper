import { describe, expect, it } from 'vitest';
import { carryMix, mixFor, NATURE_NAMES, natureLevel, savedMix } from '../../core/mix';
import { OCEAN_SONGS } from '../../core/stage';
import { worldSongs } from '../../core/worlds';
import { CAST, KIND } from './kinds';
import { castList, effects, PLAYERS, skyWorld, WATER } from './ensemble';

const settings = { ocean: .5, ambience: .25, look: 'ride', whole: true, mixes: {}, trims: {} };

describe('each sound has one animal', () => {
  for (const at of OCEAN_SONGS) it(at + ' has distinct names, parts and animals', () => {
    const sky = skyWorld(at), list = castList(at, 'white');
    expect(new Set(list.map(s => s.id)).size).toBe(list.length);
    expect(new Set(list.map(s => s.animal)).size).toBe(list.length);
    expect(list.slice(0, 4).map(x => x.id)).toEqual(PLAYERS.map(p => 'player-' + p));
    expect(list.some(x => x.name === 'White noise')).toBe(true);
    if (!sky) {
      for (const { kind } of CAST[at]) expect(Object.values(WATER)).not.toContain(kind);
      for (const k of effects(false, 'brown')) if (k.id !== 'birds' && k.id !== 'gulls') expect(KIND[k.kind]).toBeDefined();
    } else {
      expect(effects(true, 'white').find(t => t.id === 'stream')).toBeUndefined();
    }
  });

  it('opens with at most two sounds of nature, then carries even the silences across 103 songs', () => {
    const all = [...OCEAN_SONGS, ...worldSongs().flatMap(w => w.songs.map(s => s.id))];
    expect(all).toHaveLength(103);
    for (const id of all) {
      const oceanMix = carryMix(id, settings);
      expect(Object.values(oceanMix.trims).filter(Boolean).length).toBeLessThanOrEqual(2);
      const st = { ...settings, oceanMix };
      const next = all[(all.indexOf(id) + 1) % all.length];
      for (const key of NATURE_NAMES) {
        expect(natureLevel(next, key, mixFor(next, st), oceanMix.trims)).toBe((oceanMix.trims as Record<string, number>)[key]);
      }
    }
  });

  it('accepts legacy song saves without replacing the original or waking other layers', () => {
    const old = { ...settings, mixes: { lullaby: { animals: .34 } }, trims: { lullaby: { waves: .38, bells: 1.8 } } };
    const oceanMix = carryMix('lullaby', old);
    const st = { ...old, oceanMix };
    expect(mixFor('study', st).animals).toBe(.34);
    expect(savedMix('study', st).trims.bells).toBe(1.8);
    expect(savedMix('study', st).trims.waves).toBe(.38);
    expect(savedMix('lullaby', { ...st, whole: false }).trims).toEqual({ waves: .38, bells: 1.8 });
  });
});
