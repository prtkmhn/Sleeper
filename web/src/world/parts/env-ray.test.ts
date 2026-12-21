import { describe, expect, it } from 'vitest';
import { GardenRay } from './env-ray';

describe('garden picking', () => {
  const pos = new Float32Array([-2,-2,-6, 2,-2,-6, 0,2,-6, -1,-1,-3, 0,1,-3, 1,-1,-3]);
  const indices = new Uint32Array([0,1,2,3,4,5]);
  const mat = new Float32Array([1,1,1,2,2,2]);
  const ray = new GardenRay(pos, indices, mat, [[],[],[]]);
  it('uses the nearest two-sided triangle', () => {
    expect(ray.cast([0,0,0],[0,0,-1])).toEqual({kind:'coral',p:[0,0,-3]});
    expect(ray.cast([0,0,-4],[0,0,-1]).kind).toBe('sand');
  });
  it('resolves misses and the overhead surface', () => {
    expect(ray.cast([0,0,0],[1,0,0]).kind).toBe('water');
    expect(ray.cast([0,0,0],[0,1,0],4)).toEqual({kind:'surface',p:[0,4,0]});
  });
  it('finds a planted strip in front of the rocks', () => {
    const kelp = new GardenRay(pos,indices,mat,[[0,-3,-2,6],[0,1,0,0],[.2,.5,5,0]]);
    expect(kelp.cast([0,0,0],[0,0,-1]).kind).toBe('kelp');
  });
  it('distinguishes rigid materials at the same depth', () => {
    for (const [i,kind] of ['rock','sand','coral','crystal','rock','coral','sponge'].entries()) {
      const mesh = new GardenRay(pos,indices,new Float32Array(6).fill(i),[[],[],[]]);
      expect(mesh.cast([0,0,0],[0,0,-1]).kind).toBe(kind);
    }
  });
  it('does not let occluded tentacles steal a tap', () => {
    const tentacles = (z:number) => new GardenRay(pos,indices,mat,[[0,-1,z,2],[0,1,0,0],[.12,.4,1,0]]);
    expect(tentacles(-2).cast([0,0,0],[0,0,-1]).kind).toBe('anemone');
    expect(tentacles(-4).cast([0,0,0],[0,0,-1]).kind).toBe('coral');
  });
  it('addresses triangles beyond the first block', () => {
    const blocks = new Uint32Array(195);
    blocks.set([3,4,5],192);
    expect(new GardenRay(pos,blocks,mat,[[],[],[]]).cast([0,0,0],[0,0,-1]).kind).toBe('coral');
  });
});
