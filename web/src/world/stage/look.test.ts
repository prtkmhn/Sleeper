import { describe, expect, it } from 'vitest';
import { STAGES, STAGE_IDS } from '../../core/stage';
import { environmentFor } from '../parts/env-layout';
import { engineFor, lighting, particles } from './look';

describe('world stage dressing', () => {
  it('lights every sound with the full engine', () => {
    expect(STAGE_IDS.filter(id => !engineFor(id))).toEqual([]);
    expect(engineFor(undefined)).toBe(0);
    expect(engineFor('focus', 'off')).toBe(0);
  });
  it('resolves every accent layout against its matching realm and props', () => {
    for (const id of STAGE_IDS) {
      const stage = STAGES[id];
      expect(environmentFor(stage)?.world,id).toBe(stage.world);
      expect(particles(stage).mode).toBe(id);
      expect(lighting(stage).fog).toBeGreaterThan(0);
    }
  });
  it('distinguishes slow snow and the rain ceiling from a warm study', () => {
    expect(particles(STAGES.sleep).slow).toBe(true);
    expect(particles(STAGES.hibernation).slow).toBe(true);
    expect(particles(STAGES.rain)).toMatchObject({ rain:true, rings:true });
    expect(particles(STAGES.study).rain).toBe(false);
    expect(lighting(STAGES.relax).lookUp).toBeGreaterThan(lighting(STAGES.study).lookUp);
  });
  it('keeps the skips shallow and the sunset swells deep', () => {
    const offset = (id:string) => environmentFor(STAGES[id])!.floor![0];
    expect(offset('skipping')).toBeGreaterThan(offset('move'));
    expect(offset('move')).toBeGreaterThan(offset('ocean'));
    expect(lighting(STAGES.wake).sky).toBe(1);
  });
});
