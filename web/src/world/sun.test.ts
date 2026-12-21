import { expect, it } from 'vitest';
import { shadowSizes, sunCamera } from './sun';

it('snaps the sun camera to whole texels', () => {
  const camera = (x:number) => sunCamera([0,1,0],[x,0,0],64,1024);
  expect(camera(.02).every((entry,i) => entry === camera(0)[i])).toBe(true);
  expect(camera(.04)[12]).toBe(2/1024);
  expect(Math.abs(camera(0)[0]*32)).toBe(1);
  expect(shadowSizes).toEqual([4096,2048,1024,1024]);
});
