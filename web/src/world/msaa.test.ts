import { it,expect } from 'vitest';
import { samples } from './msaa';

it('requires matching color and depth counts within the selected quality budget',()=>{
  expect([0,1,2,3].map(level=>samples(level,[4,2],[4,2]))).toEqual([4,4,2,0]);
  expect(samples(0,[4,2],[2])).toBe(2);
  expect(samples(0,[],[4])).toBe(0);
});
