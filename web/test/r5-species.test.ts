import { describe, expect, it } from 'vitest';
import { STAGES, stagesIn } from '../src/core/stage';
import { REEF_SURFACE_SPECIES } from '../src/world/parts/species-reef-surface';
import { SPECIES, type Species } from '../src/world/parts/species';

function checkSpecies(id: string, species: Species) {
  expect(species, id).toBeDefined();
  expect(species.id).toBe(id);
  expect(species.length).toBeGreaterThan(0);
  expect(species.length).toBeLessThan(25);
  expect(species.section ?? 1).toBeGreaterThan(0);
  expect(species.section ?? 1).toBeLessThanOrEqual(2);
  expect(species.flat ?? 0).toBeGreaterThanOrEqual(0);
  expect(species.flat ?? 0).toBeLessThanOrEqual(1);
  expect(species.body.length).toBeGreaterThanOrEqual(3);
  expect(species.body[0][0]).toBe(0);
  expect(species.body.at(-1)?.[0]).toBe(1);
  species.body.forEach(([u, width, height, centre], index) => {
    expect(u).toBeGreaterThan(index ? species.body[index - 1][0] : -1);
    expect(width).toBeGreaterThan(0);
    expect(width).toBeLessThan(1);
    expect(height).toBeGreaterThan(0);
    expect(height).toBeLessThan(.6);
    expect(Math.abs(centre)).toBeLessThan(.2);
  });
  for (const fin of species.fins) {
    expect(fin.at).toBeGreaterThanOrEqual(0);
    expect(fin.at).toBeLessThan(1);
    if (fin.kind !== 'cephalic') expect(fin.shape.length).toBeGreaterThanOrEqual(3);
    expect(fin.droop ?? 0).toBeGreaterThanOrEqual(0);
    expect(fin.droop ?? 0).toBeLessThanOrEqual(Math.PI / 2);
    expect(fin.sweep ?? 0).toBeGreaterThanOrEqual(0);
    expect(fin.sweep ?? 0).toBeLessThanOrEqual(Math.PI / 2);
    for (const [chord, span] of fin.shape) {
      expect(chord).toBeGreaterThanOrEqual(0);
      expect(chord).toBeLessThan(.7);
      expect(Math.abs(span)).toBeLessThan(.8);
    }
  }
  for (const [value, limit] of [[species.freq, 6], [species.amp, .6], [species.wave, 8], [species.speed, 7]]) {
    expect(value).toBeGreaterThan(0);
    expect(value).toBeLessThan(limit);
  }
  expect(Number.isInteger(species.pattern)).toBe(true);
  expect(species.pattern).toBeGreaterThanOrEqual(0);
  expect(species.pattern).toBeLessThanOrEqual(59);
  expect(['vertical', 'lateral', 'wing', 'paddle', 'drift']).toContain(species.swim);
  expect(species.group.every(Number.isInteger)).toBe(true);
  expect(species.group[0]).toBeGreaterThanOrEqual(0);
  expect(species.group[1]).toBeGreaterThanOrEqual(species.group[0]);
  expect(species.group[1]).toBeLessThanOrEqual(24);
  for (const color of [species.top, species.belly, species.accent]) {
    expect(color).toMatch(/^#[0-9a-f]{6}$/i);
  }
}

describe('Round 5 reef and surface species', () => {
  it.each([...stagesIn('lagoon'), ...stagesIn('coral')])('%s resolves every animal cast member', (stage) => {
    const members = STAGES[stage].cast.filter(({ species, role }) => species !== 'anemone' && role !== 'scenery');
    expect(members.length).toBeGreaterThan(0);
    for (const { species, count } of members) {
      expect(Number.isInteger(count)).toBe(true);
      expect(count).toBeGreaterThan(0);
      expect(count).toBeLessThanOrEqual(24);
      checkSpecies(species, SPECIES[species]);
    }
  });

  it.each(Object.keys(REEF_SURFACE_SPECIES))('%s has valid authored geometry and swim parameters', (id) => {
    checkSpecies(id, REEF_SURFACE_SPECIES[id]);
  });

  it('keeps the flying fish wing span and lower caudal lobe distinct', () => {
    const { fins } = REEF_SURFACE_SPECIES.flyingFish;
    const wings = fins.find(fin => fin.kind === 'pectoral')!;
    const tail = fins.find(fin => fin.kind === 'caudal')!;
    expect(Math.max(...wings.shape.map(([, span]) => span))).toBeGreaterThan(.55);
    const heights = tail.shape.map(([, height]) => height);
    expect(-Math.min(...heights)).toBeGreaterThan(Math.max(...heights) * 1.5);
  });
});
