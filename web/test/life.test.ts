import { describe, expect, it } from 'vitest';
import garden from '../../shared/garden.json';
import { Creatures, Formation, separateAnimals } from '../src/world/parts/creatures';
import { SPECIES, SCHOOLS, habitatShoals } from '../src/world/parts/species';
import { WORLDS, gardenMode } from '../src/core/garden';
import { LIMITS, STAGES } from '../src/core/stage';
import { PARTS } from '../src/core/voices';
import type { Frame } from '../src/world/frame';

describe('living cast', () => {
  it('keeps each sound’s cast within the animal and school limits', () => {
    for (const stage of Object.values(STAGES)) {
      const cast = stage.cast.filter(({ role }) => role !== 'scenery');
      expect(gardenMode(stage.id).animals).toEqual(cast.map(({ species }) => species));
      expect(cast.length).toBeLessThanOrEqual(LIMITS.maxGroups);
      expect(cast.reduce((n, { count }) => n + count, 0)).toBeLessThanOrEqual(LIMITS.maxAnimalsOnScreen);
      expect(cast.filter(({ role }) => role === 'school').length).toBeLessThanOrEqual(LIMITS.maxSchools);
    }
  });

  it('shows six distinct small-fish silhouettes and palettes even with a sparse mix', () => {
    for (const realm of WORLDS) {
      const school = garden.realms[realm].school;
      const signature = (id: string) => {
        const spec = SCHOOLS[id];
        return JSON.stringify([spec.body,spec.fins,spec.top,spec.belly,spec.accent]);
      };
      for (const controls of [1,3,6,PARTS.length-3]) {
        const fish = habitatShoals(school, controls);
        expect(fish.length).toBeGreaterThanOrEqual(6);
        expect(new Set(fish.map(signature)).size).toBe(fish.length);
        expect(new Set(fish.slice(0,6).map(id=>JSON.stringify(SCHOOLS[id].body))).size).toBeGreaterThanOrEqual(5);
      }
    }
  });

  it('keeps large bodies apart throughout an opposing crossing', () => {
    const overlap = new Map<string,number>();
    for (let frame=0;frame<480;frame++) {
      const t=frame/60;
      const spheres = [
        {position:[t-4,0,0] as [number,number,number],radius:3.2},
        {position:[4-t,0,.4] as [number,number,number],radius:2.8},
        {position:[1,Math.sin(t)*2,.4] as [number,number,number],radius:2},
        {position:[0,2-t,.1] as [number,number,number],radius:1.6},
      ];
      separateAnimals(spheres,[1,0,0],[0,1,0],[0,0,1]);
      expect(spheres[0].position).toEqual([t-4,0,0]);
      spheres.forEach((a,i)=>spheres.slice(i+1).forEach((b,j)=>{
        const key=i+':'+j;
        const d=Math.hypot(...a.position.map((v,k)=>v-b.position[k]));
        const frames=d+1e-6<a.radius+b.radius ? (overlap.get(key)??0)+1 : 0;
        overlap.set(key,frames);
        expect(frames/60).toBeLessThanOrEqual(.2);
      }));
    }
  });

  it('actually places 40 arriving animals on five different approaches', () => {
    const f = new Formation(40);
    f.advance(.01, 2, 1, 0, false);
    const eye = Float32Array.from({ length: 16 }, (_, i) => +(i % 5 === 0));
    const frame = { view: eye, proj: eye } as Frame;
    const counts = [0, 0, 0, 0, 0];
    for (let i = 0; i < 40; i++) {
      const [x,y,z] = f.place(i, [0,0,-10], 0, frame, [1,0,0]);
      const side = x < -10 ? 0 : x > 10 ? 1 : y > 10 ? 2 : y < -10 ? 3 : z < -50 ? 4 : -1;
      expect(side).toBeGreaterThanOrEqual(0);
      counts[side]++;
    }
    expect(counts).toEqual([8,8,8,8,8]);
  });

  it('keeps a resident school in view while its voice waits to enter', () => {
    const school = new Formation(40);
    for (let i = 0; i < 120; i++) school.advance(1 / 60, 1, 1, 0, true, .34);
    expect(school.visible).toBe(14);
    for (let i = 0; i < 120; i++) school.advance(1 / 60, 1, 1, 0, false, .34);
    expect(school.visible).toBe(20);
    expect(school.alpha[0]).toBeCloseTo(1);
  });

  it('calling selects the hero, flashes its voice and records the visitor for the next selection', () => {
    const animals = Object.assign(Object.create(Creatures.prototype), {
      pods: [{ sp: SPECIES.mola }, { sp: SPECIES.octopus }],
      controlCount: 2, cast: [{ voice: 'pad' }, { voice: 'bells' }], flash: [], singUntil: [], formations: [new Formation(2), new Formation(2)],
    });
    expect(animals.call()).toBe('mola');
    // A visitor without a part of its own, as in the Journey, still passes by.
    animals.cast = []; animals.controlCount = 0;
    expect(animals.call()).toBe('mola');
    expect(animals.passing).toBe(0);
    expect(animals.flashOf(0)).toBe(1);
    expect(animals.lastVisitor).toBe(0);
    expect(animals.nextPass).toBe(20);
  });
});
