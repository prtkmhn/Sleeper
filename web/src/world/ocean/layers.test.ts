import { describe, expect, it } from 'vitest';
import { STAGE_IDS } from '../../core/stage';
import { DEEP_FROM, layerAt, PLACES, sharesAt, SKY_FROM, songAt } from './layers';

describe('one ocean from the clouds to the deep', () => {
  it('every song has a place, and so have the ice and the fire', () => { expect(Object.keys(PLACES).sort()).toEqual([...STAGE_IDS, 'ice', 'fire'].sort()); });
  it('in the place of a song you hear that song, whole', () => {
    for (const [id, p] of Object.entries(PLACES)) { expect(songAt(p.x, p.z, undefined, p.y)).toBe(id); expect(songAt(p.x + 500, p.z - 250, undefined, p.y)).toBe(id); expect(sharesAt(p.x, p.y, p.z)).toEqual([{ song: id, share: 1 }]); }
  });
  it('up is the sky and down is the deep, and nothing flickers at the edge', () => {
    expect(layerAt(0)).toBe('shelf'); expect(layerAt(SKY_FROM + .1)).toBe('sky'); expect(layerAt(DEEP_FROM - .1)).toBe('deep');
    expect(layerAt(SKY_FROM - 1, 'sky')).toBe('sky'); expect(layerAt(SKY_FROM - 1)).toBe('shelf'); expect(layerAt(DEEP_FROM + 1, 'deep')).toBe('deep');
    expect(songAt(0, -62, 'focus', 25)).toBe('ocean'); expect(songAt(0, -31, 'study', -30)).toBe('lullaby');
  });
  it('crossing over, one song goes as the other comes, and never jumps', () => {
    const line = (a: string, b: string) => Array.from({ length: 401 }, (_, i) => { const p = PLACES[a], q = PLACES[b], k = i / 400; return sharesAt(p.x + (q.x - p.x) * k, p.y + (q.y - p.y) * k, p.z + (q.z - p.z) * k); });
    for (const [a, b] of [['study', 'focus'], ['focus', 'ocean'], ['study', 'lullaby'], ['sleep', 'lullaby']]) {
      let was: Record<string, number> = { [a]: 1 };
      for (const s of line(a, b)) { const now = Object.fromEntries(s.map((q) => [q.song, q.share])); expect(s.reduce((n, q) => n + q.share, 0)).toBeCloseTo(1, 6); for (const id of new Set([...Object.keys(was), ...Object.keys(now)])) expect(Math.abs((now[id] ?? 0) - (was[id] ?? 0))).toBeLessThan(.09); was = now; }
      expect(was).toEqual({ [b]: 1 });
    }
  });
});
