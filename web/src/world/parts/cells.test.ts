import { describe, expect, it } from 'vitest';
import { lookAt, mul, perspective } from '../math';
import { inView, intoCells } from './cells';

const tri = (x: number, y: number, z: number) => [x, y, z, x + 1, y, z, x, y + 1, z];
const pos = [...tri(0, 0, -20), ...tri(0, 0, 20), ...tri(1, 0, -20), ...tri(60, 0, -20), ...tri(0, 0, -50)];
const idx = pos.map((_, i) => i).slice(0, 15);
const view = mul(perspective(55, .5, .1, 420), lookAt([0, 0, 0], [0, 0, -1], [0, 1, 0]));

describe('reef cells', () => {
  it('keeps every triangle once, in its own group', () => {
    const { idx: out, cells } = intoCells(pos, idx, v => v < 3 ? 1 : 0, 2);
    const sets = (a: ArrayLike<number>) => Array.from({ length: a.length / 3 }, (_, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]].join()).sort();
    expect(sets(out)).toEqual(sets(idx));
    expect(cells[1].map(c => out[c.start])).toEqual([0]);
    expect(cells.flat().reduce((n, c) => n + c.count, 0)).toBe(idx.length);
  });
  it('draws what is ahead, nearest first, and skips what is behind or beside', () => {
    const { cells } = intoCells(pos, idx, () => 0);
    const seen = inView(cells[0], view, [0, 0, 0]);
    expect(seen.map(c => Math.round(c.z))).toEqual([-20, -50]);
    expect(seen[0].count).toBe(6);
  });
  it('never drops a cell that crosses the edge of the view', () => {
    const wide = [...[-40, 0, -20, 40, 0, -20, 0, 1, -20]];
    expect(inView(intoCells(wide, [0, 1, 2], () => 0).cells[0], view)).toHaveLength(1);
  });
});
