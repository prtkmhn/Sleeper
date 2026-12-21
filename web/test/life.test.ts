import { describe, expect, it } from 'vitest';
import garden from '../../shared/garden.json';
import { Creatures, Formation } from '../src/world/parts/creatures';
import { SPECIES, SCHOOLS, SHOALS } from '../src/world/parts/species';
import { WORLDS } from '../src/core/garden';
import { PARTS } from '../src/core/voices';
import type { Frame } from '../src/world/frame';

describe('living cast', () => {
  it('reserves distinct animals even with every optional layer enabled', () => {
    const used = new Set<string>();
    for (const realm of WORLDS) {
      const modes = Object.values(garden.modes).filter(m => m.realm === realm);
      const native = SHOALS[garden.realms[realm].school];
      for (const m of modes) {
        expect(m.animals).toEqual(modes[0].animals);
        expect(m.animals.length + native.length).toBeGreaterThanOrEqual(PARTS.length);
      }
      for (const id of [...modes[0].animals, ...native]) {
        const species = SPECIES[id] ?? SCHOOLS[id];
        expect(species.id).toBe(id);
        expect(species.pattern).not.toBe(31);
        expect(used.has(id), id).toBe(false);
        used.add(id);
      }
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
      cast: [{ voice: 'pad' }, { voice: 'bells' }], flash: [], formations: [new Formation(2), new Formation(2)],
    });
    expect(animals.call()).toBe('mola');
    expect(animals.passing).toBe(0);
    expect(animals.flashOf(0)).toBe(1);
    expect(animals.lastVisitor).toBe(0);
    expect(animals.nextPass).toBe(20);
  });
});
