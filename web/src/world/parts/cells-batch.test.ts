import { expect, it } from 'vitest';
import { cellSteps, coarserSteps } from './cells';

function collect<T>(work: Generator<void, T>) {
  let step = work.next();
  expect(step.done).toBe(false);
  while (!step.done) step = work.next();
  return step.value;
}

it('returns to the dive scheduler while building one dense cell, preserving triangle order', () => {
  const pos = new Float32Array(5000 * 9), idx = Uint32Array.from({ length: 5000 * 3 }, (_, i) => i);
  for (let i = 0; i < pos.length; i += 9) pos.set([0, 0, 45, 1, 0, 45, 0, 1, 45], i);
  const triangles = collect(coarserSteps(pos, idx, () => 0, () => false));
  const result = collect(cellSteps(pos, triangles, () => 0));
  expect(result.cells[0]).toHaveLength(1);
  expect(result.cells[0][0].count).toBe(idx.length);
  expect(result.idx.every((v, i) => v === i)).toBe(true);
});
