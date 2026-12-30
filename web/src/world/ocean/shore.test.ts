import { describe, expect, it } from 'vitest';
import { palette } from '../ride/sky';
import { ARCHES, type Kind, KINDS, PLANT } from './ground';
import { shoreOf, VISTAS } from './vista';

const SHORES = ['uplift', 'focus', 'recovery', 'deeperfocus', 'relax', 'nature', 'study', 'rain'], kindOf = (id: string): Kind => [...KINDS, PLANT].find((k) => k.id === id)!;
/** Half as wide as it is, of its size, at the height you swim at. */
const WIDE: Record<string, number> = { 'coral-terrace': .62, 'coral-fan': .5, 'coral-leather': .5, 'coral-wall': .30, 'coral-needle': .16, 'kelp-pillar': .10, 'shore-shell': .52, 'moss-stones': .5 };
type Put = { id: string; across: number; forward: number; size: number };
const at = (world: string, how: 'garden' | 'wayside', index: number, long = 42) => { const out: Put[] = [], v = VISTAS[world]; for (const id of v.grows) { const add = (across: number, forward: number, size: number) => { out.push({ id, across, forward, size }); }; if (how === 'garden') v.garden!(id, index, add); else v.wayside!(id, index, long, add); } return out; };

describe('the eight shores', () => {
  it('each has water of its own: no two could be taken for each other, by day or at night', () => {
    for (const h of [.06, .62, 1]) for (const a of SHORES) for (const b of SHORES) {
      if (a >= b) continue; const [p, q] = [a, b].map((w) => palette(h, VISTAS[w].stops)), far = Math.hypot(...[0, 1, 2].flatMap((i) => [p.hor[i] - q.hor[i], p.top[i] - q.top[i], p.shade[i] - q.shade[i]]));
      expect(far, `${a} and ${b} at ${h}`).toBeGreaterThan(h < .1 ? .028 : .17);
    }
  });
  it.each(SHORES)('%s: something great waits at every sight, the way to it is never empty and never blocked', (world) => {
    expect(shoreOf(world).length).toBe(40); expect(shoreOf(world)[23]).toBe(1);
    for (let index = 0; index < 24; index++) {
      const here = at(world, 'garden', index), way = at(world, 'wayside', index);
      expect(here.some((q) => q.size >= 4), `sight ${index}`).toBe(true);
      // On every ten metres of the way at least one thing stands near enough to be seen.
      for (let z = 0; z < 40; z += 10) expect(way.some((q) => Math.abs(q.across) < 14 && q.forward >= z - 5 && q.forward < z + 15), `way ${index} at ${z}`).toBe(true);
      expect(here.length + way.length, `how many at ${index}`).toBeLessThan(230);
      for (const q of [...here, ...way]) {
        const k = kindOf(q.id); expect(q.size, `${q.id}`).toBeLessThanOrEqual(k.size[1] * 1.05);
        if (ARCHES.includes(q.id) && !q.across) { expect(.26 * q.size).toBeGreaterThan(2.5); continue; }
        if (ARCHES.includes(q.id)) { if (Math.abs(q.forward) < 12 && here.includes(q)) expect(Math.abs(q.across)).toBeGreaterThan(9); continue; }
        if (WIDE[q.id]) expect(Math.abs(q.across) - WIDE[q.id] * q.size, `${q.id} at ${index}, ${q.across.toFixed(1)}, size ${q.size.toFixed(1)}`).toBeGreaterThan(1.6);
      }
    }
  });
});
