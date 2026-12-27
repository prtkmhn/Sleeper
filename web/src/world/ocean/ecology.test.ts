import { describe, expect, it } from 'vitest';
import { current, habitats, plantBed, sunRest, tintWorld } from './ecology';
import { KINDS, PLACES, PLANT } from './ground';
import type { Palette } from '../ride/sky';

describe('the water and the light', () => {
  it('each world has a distinct sight and local plants with a clear lane', () => {
    expect(Object.keys(habitats).sort()).toEqual(Object.keys(PLACES).sort());
    expect(new Set(Object.values(habitats).map(h => h.landmark)).size).toBe(18);
    for (const [id,h] of Object.entries(habitats)) {
      const home = PLACES[id].home;
      if (home === 'sky') { expect(h.sky).toBeGreaterThan(0); continue; }
      for (const name of [h.landmark,h.undergrowth]) {
        const plant = [...KINDS, PLANT].find(k => k.id === name)!;
        expect(plant.home).toBe(home);
        const bed: number[] = [];
        const add = (x: number) => bed.push(Math.abs(x));
        plantBed(h, name, 2, plant.size[1], add);
        expect(bed).toHaveLength(0);
        plantBed(h, name, 0, plant.size[1], add);
        expect(bed.length).toBeGreaterThan(3);
        expect(Math.min(...bed)).toBeGreaterThan(3.8);
      }
    }
  });

  it('carries bubbles and swimmers with the derivative of the drifting water', () => {
    const a = new Float32Array(4), b = a.slice(), c = a.slice();
    for (const full of [0,.5,1]) {
      current(a,0,full); current(b,3600,full);
      for (let i=0;i<4;i++) expect(a[i]).toBeCloseTo(b[i],5);
      for (const t of [0,1,17,113,1700]) {
        current(a,t-.01,full); current(b,t+.01,full); current(c,t,full);
        for (let i=0;i<2;i++) expect((b[i]-a[i])/.02).toBeCloseTo(c[i+2],4);
      }
    }
  });

  it('separates morning from evening and lets the clock put the animals to rest', () => {
    const lit = (hour: number, sleep: number) => {
      const p: Palette = { top:[1,1,1], hor:[1,1,1], lit:[1,1,1], shade:[1,1,1], sunc:[1,1,1] };
      tintWorld(p, habitats.lullaby.dye, hour, .6, sleep);
      return p;
    };
    expect(lit(7,0).top[2]).toBeGreaterThan(lit(18,0).top[2]);
    expect(lit(7,0).sunc[0]).toBeLessThan(lit(18,0).sunc[0]);
    expect(lit(20,1).lit[0]).toBeLessThan(lit(20,0).lit[0]);
    expect(sunRest(0,false)).toBe(0);
    expect(sunRest(.5,true)).toBe(0);
    expect(sunRest(.105,true)).toBeCloseTo(.5);
    expect(sunRest(0,true)).toBe(1);
  });
});
