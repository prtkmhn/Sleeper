import { expect, it } from 'vitest';
import { shapeOf } from './crowd';
import { coarser } from './cells';

const planes = [[1, 0, 0, 5], [-1, 0, 0, 5]]; // a view from x = -5 to x = 5

it('gives near copies the full shape, far ones the light one, and skips what is out of view', () => {
  const ball = new Float32Array([0, 0, 0, 1, 0, 0, -40, 1, 9, 0, 0, 1, 5.5, 0, 0, 1]);
  const pick = (i: number) => shapeOf(ball, i, planes, [0, 0, 5], [10, Infinity]);
  expect([0, 1, 2, 3].map(pick)).toEqual([0, 1, -1, 0]);
});

it('joins only far corners, and keeps near rock and fans whole', () => {
  const at = (z: number) => [0, 0, z, .1, 0, z, 0, .1, z];
  const pos = [...at(45), ...at(0), 9, 0, 0], idx = [0, 1, 2, 3, 4, 5, 3, 4, 6];
  expect([...coarser(pos, idx, () => 0, () => false)]).toEqual([0, 1, 2]);
  expect([...coarser(pos, idx, () => 0, () => true)]).toEqual(idx);
});
