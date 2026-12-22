import { describe, expect, it } from 'vitest';
import contract from '../../shared/stages.json';
import { BED_NAMES, bedCutoff } from '../src/dsp/amb-mix';
import { Ocean } from '../src/dsp/ocean';
import { weatherBed } from '../src/dsp/score';

/** What a stage opens with: its bed in the weather of its first part, without the silent ones. */
const opening = (id: string, bed: object) => Object.fromEntries(
  Object.entries(weatherBed(id, bed as Record<string, number>, 'start')).filter(([, level]) => level > 0));

const sr = 12000;
function advance(ocean: Ocean, count: number): number {
  const out = new Float64Array(2);
  let sum = 0;
  for (let i = 0; i < count; i++) {
    out.fill(0);
    ocean.tick(out);
    sum += out[0] ** 2 + out[1] ** 2;
  }
  return sum;
}

describe('Round 5 stage ambience', () => {
  it.each(Object.entries(contract.stages))('%s opens with its own sources at their own levels', (id, stage) => {
    const ocean = new Ocean(sr, 11);
    ocean.set({ amount: 1, depth: 0.5, animals: ['humpback'], stage: id });
    expect(ocean.bedLevels).toEqual(opening(id, stage.ambience));
    expect(Object.keys(ocean.bedLevels).every((name) => BED_NAMES.some((known) => known === name))).toBe(true);
    ocean.callSoon();
    expect(advance(ocean, sr)).toBeGreaterThan(0);
    expect(ocean.hits).toBe(0);
  });

  it('interpolates for three seconds without restarting on repeated set calls', () => {
    const ocean = new Ocean(sr, 10);
    ocean.set({ amount: 1, depth: 0, animals: [], stage: 'wake' });
    advance(ocean, 2);
    const target = { amount: 1, depth: 0.7, animals: [], stage: 'nature' };
    ocean.set(target);
    expect(ocean.bedLevels).toEqual({ waves: 0.5, gulls: 0.5 });
    advance(ocean, sr);
    ocean.set(target);
    advance(ocean, sr / 2);
    expect(ocean.bedLevels).toEqual({ waves: 0.4, gulls: 0.25, birds: 0.25, stream: 0.3 });
    advance(ocean, sr * 1.5 - 1);
    expect(ocean.bedLevels.gulls).toBeGreaterThan(0);
    advance(ocean, 1);
    expect(ocean.bedLevels).toEqual(opening('nature', contract.stages.nature.ambience));
  });

  it('retargets a fade from the present mix and retains Journey animal calls in legacy modes', () => {
    const ocean = new Ocean(sr, 65);
    ocean.set({ amount: 1, depth: 1, animals: [], stage: 'sleep' });
    advance(ocean, 2);
    ocean.set({ amount: 1, depth: 0, animals: [], stage: 'ocean' });
    advance(ocean, sr * 1.3);
    const interrupted = ocean.bedLevels;
    ocean.set({ amount: 1, depth: 0.4, animals: ['cell'], stage: 'journey-era' });
    expect(ocean.bedLevels).toEqual(interrupted);
    advance(ocean, sr * 3);
    expect(ocean.bedLevels).toEqual({});
    const hits = ocean.hits;
    ocean.callSoon();
    expect(advance(ocean, sr)).toBeGreaterThan(0);
    expect(ocean.hits).toBeGreaterThan(hits);
  });

  it.each(['cell', 'trilobite', 'ichthyosaur', 'plesiosaur', 'lighthouse'])('keeps the legacy %s call', (animal) => {
    const ocean = new Ocean(sr, 21);
    const absent = new Ocean(sr, 21);
    ocean.set({ amount: 1, depth: 0.5, animals: [animal], stage: 'journey-era' });
    absent.set({ amount: 1, depth: 0.5, animals: [animal] });
    ocean.callSoon();
    absent.callSoon();
    expect(advance(ocean, sr * 4)).toBe(advance(absent, sr * 4));
    expect(ocean.hits).toBeGreaterThan(0);
  });

  it('uses progressively lower underwater cutoffs and applies air-water attenuation to birds and gulls', () => {
    expect(bedCutoff('coral', 1, 'gulls')).toBe(bedCutoff('coral', 0, 'waves'));
    for (const world of ['lagoon', 'kelp', 'abyss'] as const) {
      expect(bedCutoff(world, 0, 'waves')).toBeGreaterThan(bedCutoff(world, 1, 'waves'));
      expect(bedCutoff(world, 0.5, 'birds')).toBeLessThan(bedCutoff(world, 0.5, 'waves'));
      expect(bedCutoff(world, 0.5, 'gulls')).toBe(bedCutoff(world, 0.5, 'birds'));
    }
    expect(bedCutoff('lagoon', 0.5, 'waves')).toBeGreaterThan(bedCutoff('kelp', 0.5, 'waves'));
    expect(bedCutoff('kelp', 0.5, 'waves')).toBeGreaterThan(bedCutoff('abyss', 0.5, 'waves'));
  });
});
