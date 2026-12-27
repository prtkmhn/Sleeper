import { describe, expect, it } from 'vitest';
import { OCEAN_SONGS } from '../../core/stage';
import { formOf } from '../parts/forms';
import { sculpt } from '../parts/sculpt';
import { effects, skyWorld } from './ensemble';
import { CAST, HOME_RIDE, KIND } from './kinds';

// Project the actual triangles, including legs, bills, tail and primaries.
// All birds use the same 60 pixel wingspan. No colouring or labels.
function print(id: string) {
  const { pos, idx } = sculpt(formOf(KIND[id].body)!, .22, { most: 4800, slim: 2.2 });
  let left = Infinity, right = -Infinity, tip = -Infinity, tail = Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    left = Math.min(left, pos[i+2]); right = Math.max(right, pos[i+2]);
    tail = Math.min(tail, pos[i]); tip = Math.max(tip, pos[i]);
  }
  const scale = 60 / (right - left), centre = (tail + tip) * .5;
  const x = (i: number) => (pos[i*3+2] - left) * scale;
  const y = (i: number) => 36 + (centre - pos[i*3]) * scale;
  const mask = new Set<number>();
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i+1], c = idx[i+2];
    const ax = x(a), bx = x(b), cx = x(c), ay = y(a), by = y(b), cy = y(c);
    for (let u = Math.floor(Math.min(ax,bx,cx)) + .5; u < Math.max(ax,bx,cx); u++)
      for (let v = Math.floor(Math.min(ay,by,cy)) + .5; v < Math.max(ay,by,cy); v++) {
        const ab = (u-ax)*(by-ay) - (v-ay)*(bx-ax);
        const bc = (u-bx)*(cy-by) - (v-by)*(cx-bx);
        const ca = (u-cx)*(ay-cy) - (v-cy)*(ax-cx);
        if (Math.min(ab,bc,ca) >= 0 || Math.max(ab,bc,ca) <= 0) mask.add(Math.floor(u) + 60 * Math.floor(v));
      }
  }
  return mask;
}

describe('flight', () => {
  it('gives every role above the clouds to a bird', () => {
    const skies = OCEAN_SONGS.filter(skyWorld);
    expect(skies.sort()).toEqual(['move','ocean','skipping','wake']);
    for (const id of skies) {
      expect(HOME_RIDE[id]).toBe('albatross');
      const players = CAST[id].map(k => k.kind);
      expect(players).toEqual(['swan','goose','crane','tern']);
      const birds = [HOME_RIDE[id], ...players, ...effects(true,'pink').map(a => a.kind)];
      expect(new Set(birds).size).toBe(13);
      for (const bird of birds) expect(KIND[bird].gait).toBe('flight');
    }
  });

  it('keeps each black silhouette distinct at 60 pixels across', () => {
    const shapes = Object.values(KIND).filter(k => k.gait === 'flight').map(k => ({ id: k.id, mask: print(k.id) }));
    for (const [i, a] of shapes.entries()) {
      expect(a.mask.size, a.id).toBeGreaterThan(100);
      for (const b of shapes.slice(0,i)) {
        let shared = 0;
        for (const p of a.mask) if (b.mask.has(p)) shared++;
        const overlap = shared / (a.mask.size + b.mask.size - shared);
        expect(overlap, a.id + ' / ' + b.id).toBeLessThan(.90);
      }
    }
  });
});
