import { describe, expect, it } from 'vitest';
import { ANIMAL_NAMES, BANDS, REALM_NAMES, WORLDS, animalFor, animalsFor, gardenMode, hexToRgb, realmOf, waterTint, zoneName, bandOf, bandStep, dayOfYear, modesInBand, modesInRealm, nextInBand, sceneFor } from '../src/core/garden';
import { MODES, replacementModeId } from '../src/core/modes';
import { STAGES, STAGE_WORLDS, WORLD_NAME, stagesIn } from '../src/core/stage';
import { smartPick } from '../src/core/smartpick';
import { readGesture, turnsAround } from '../src/ui/gestures';
import garden from '../../shared/garden.json';

describe('Deep Garden map', () => {
  it('gives every soundscape a band, a place and real animals', () => {
    for (const m of MODES) {
      const g = gardenMode(m.id);
      expect(g, m.id).toBeDefined();
      expect(BANDS).toContain(g.band);
      expect(g.place).toBeGreaterThanOrEqual(0); expect(g.place).toBeLessThan(6);
      expect(g.animals.length).toBeGreaterThan(0);
      for (const a of g.animals) expect(Object.keys(ANIMAL_NAMES)).toContain(a);
    }
    expect(Object.keys(garden.modes).length).toBe(MODES.length);
  });
  it('uses many different animals, not only jellyfish', () => {
    const all = new Set(MODES.flatMap((m) => [0, 1].map((k) => animalFor(m.id, new Date(2026, 0, 1 + k)))));
    expect(all.size).toBeGreaterThanOrEqual(8);
    const jellies = MODES.filter((m) => animalFor(m.id, new Date(2026, 11, 18)) === 'jelly').length;
    expect(jellies).toBeLessThan(MODES.length / 4);
  });
  it('keeps the stage lead across calendar days', () => {
    const d1 = new Date(2026, 11, 18), d2 = new Date(2026, 11, 19);
    expect(animalFor('focus', d1)).toBe('manta');
    expect(animalFor('focus', d2)).toBe('manta');
    expect(dayOfYear(new Date(2026, 0, 1))).toBe(0);
    expect(dayOfYear(new Date(2026, 11, 31))).toBe(364);
  });
  it('goes deeper toward sleep and sideways within a band', () => {
    expect(bandOf('focus')).toBe('shallow');
    expect(bandOf('sleep')).toBe('floor');
    expect(bandStep('focus', -1)).toBeNull();
    expect(bandStep('sleep', 1)).toBeNull();
    expect(bandOf(bandStep('focus', 1)!)).toBe('mid');
    const shallow = modesInBand('shallow');
    let id = shallow[0];
    for (let i = 0; i < shallow.length; i++) id = nextInBand(id, 1);
    expect(id).toBe(shallow[0]);
    expect(nextInBand(nextInBand('relax', 1), -1)).toBe('relax');
  });
  it('builds a darker, deeper scene for sleep than for focus', () => {
    const d = new Date(2026, 11, 18, 22);
    const sl = sceneFor('sleep', { date: d, daylight: 0 }), fo = sceneFor('focus', { date: d, daylight: 1 });
    expect(sl.depth).toBeLessThan(fo.depth);
    expect(sl.night).toBeGreaterThan(fo.night);
    expect(sl.rain).toBe(0);
    expect(sceneFor('focus', { date: d, daylight: 1, weather: 'rain' }).rain).toBeGreaterThan(0.5);
    for (const v of fo.tint) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
  });
});

describe('realms', () => {
  it('lists exactly the four worlds and their stages in contract order', () => {
    const used = new Set(MODES.map((m) => realmOf(m.id)));
    expect([...used].sort()).toEqual([...WORLDS].sort());
    expect(WORLDS).toEqual(STAGE_WORLDS);
    for (const w of WORLDS) {
      expect(modesInRealm(w)).toEqual(stagesIn(w));
      expect(modesInRealm(w)).toHaveLength(4);
      expect(REALM_NAMES[w]).toBe(WORLD_NAME[w]);
    }
    for (const removed of ['drift', 'ember']) {
      expect(modesInRealm(removed)).toEqual([]);
      expect(garden.realms).not.toHaveProperty(removed);
      expect(garden.realmSongs).not.toHaveProperty(removed);
    }
    expect(zoneName('focus')).toMatch(/· Awake$/);
    expect(zoneName('sleep')).toMatch(/· Asleep$/);
  });
  it.each(Object.values(STAGES))('uses the ordered animal cast and world for $id', ({ id, world, cast }) => {
    const d = new Date(2026, 11, 18);
    const animals = cast.filter(({ role }) => role !== 'scenery').map(({ species }) => species);
    expect(animalsFor(id, d)).toEqual(animals);
    expect(realmOf(id)).toBe(world);
    expect(sceneFor(id, { date: d, daylight: 1 })).toMatchObject({ mode: id, species: animals, realm: world });
  });
  it('uses the stage palette and ambient rain when assigning the garden look', () => {
    const rain = sceneFor('rain', { date: new Date(2026, 11, 18), daylight: 1 });
    expect(rain.tint).toEqual(waterTint(hexToRgb(STAGES.rain.look.palette[1])));
    expect(rain.rain).toBeCloseTo(0.64);
  });
});

describe('smart pick', () => {
  it('follows the day', () => {
    expect(smartPick({ hour: 7, daylight: 0.8 }).mode).toBe('uplift');
    expect(smartPick({ hour: 10, daylight: 1 }).mode).toBe('focus');
    expect(smartPick({ hour: 14, daylight: 1 }).mode).toBe('study');
    expect(smartPick({ hour: 18, daylight: 0.3 }).mode).toBe('relax');
    expect(smartPick({ hour: 21, daylight: 0 }).mode).toBe('winddown');
    expect(smartPick({ hour: 23.5, daylight: 0 }).mode).toBe('sleep');
  });
  it('listens to the body and the weather', () => {
    expect(smartPick({ hour: 10, daylight: 1, cadence: 120 }).mode).toBe('move');
    expect(smartPick({ hour: 11, daylight: 1, heartRate: 100, restingHeartRate: 60 }).mode).toBe('recovery');
    expect(smartPick({ hour: 11, daylight: 1, weather: 'rain' }).mode).toBe('rain');
    expect(smartPick({ hour: 19, daylight: 0.2, weather: 'storm' }).mode).toBe('fireside');
    expect(smartPick({ hour: 18, daylight: 0.4, stepsToday: 14000 }).mode).toBe('recovery');
    expect(smartPick({ hour: 7, daylight: 0.5, sleptMinutes: 300 }).mode).toBe('wake');
    expect(smartPick({ hour: 2, daylight: 0, sleptMinutes: 120 }).mode).toBe('hibernation');
    for (let h = 0; h < 24; h += 0.5) {
      expect(MODES.map((m) => m.id)).toContain(replacementModeId(smartPick({ hour: h, daylight: 0.5 }).mode));
    }
  });
});

describe('water gestures', () => {
  const line = (x0: number, y0: number, x1: number, y1: number, ms: number) =>
    Array.from({ length: 9 }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / 8, y: y0 + ((y1 - y0) * i) / 8, t: (ms * i) / 8 }));
  it('tells a tap from a hold', () => {
    expect(readGesture([{ x: 10, y: 10, t: 0 }, { x: 11, y: 10, t: 120 }], 200, 400, 50).kind).toBe('tap');
    expect(readGesture([{ x: 10, y: 10, t: 0 }, { x: 11, y: 10, t: 900 }], 200, 400, 50).kind).toBe('hold');
  });
  it('reads quick swipes in four directions', () => {
    expect(readGesture(line(200, 200, 200, 500, 250), 200, 400, 50)).toEqual({ kind: 'swipe', dir: 'down' });
    expect(readGesture(line(200, 500, 200, 200, 250), 200, 400, 50)).toEqual({ kind: 'swipe', dir: 'up' });
    expect(readGesture(line(300, 300, 60, 300, 250), 200, 400, 50)).toEqual({ kind: 'swipe', dir: 'left' });
    expect(readGesture(line(60, 300, 300, 300, 250), 200, 400, 50)).toEqual({ kind: 'swipe', dir: 'right' });
    expect(readGesture(line(60, 300, 300, 300, 2500), 200, 400, 50).kind).toBe('stir');
  });
  it('counts loops round the glow', () => {
    const loop = (n: number) => Array.from({ length: 40 * n + 1 }, (_, i) => ({ x: 200 + 80 * Math.cos((i / 40) * 2 * Math.PI), y: 400 + 80 * Math.sin((i / 40) * 2 * Math.PI), t: i * 20 }));
    expect(turnsAround(loop(1), 200, 400)).toBeCloseTo(1, 1);
    expect(readGesture(loop(1), 200, 400, 50)).toEqual({ kind: 'circle', loops: 1 });
    expect(readGesture(loop(2), 200, 400, 50)).toEqual({ kind: 'circle', loops: 2 });
  });
});

describe('journey of life', () => {
  it('rises from the first cells to us through seven eras, each with its own music and animals', async () => {
    const { JOURNEY, eraAt, journeyScene } = await import('../src/core/garden');
    const { modeById } = await import('../src/core/modes');
    const { SPECIES, SCHOOLS } = await import('../src/world/parts/species');
    expect(JOURNEY.map((e) => e.realm)).toEqual(['dawn', 'ediacara', 'cambrian', 'devonian', 'mesozoic', 'whales', 'surface']);
    for (let i = 0; i < JOURNEY.length; i++) {
      const e = JOURNEY[i];
      expect(modeById(e.mode).id).toBe(e.mode);
      expect(REALM_NAMES[e.realm].length).toBeGreaterThan(1);
      for (const a of e.species) { expect(a === 'jelly' || !!SPECIES[a], a).toBe(true); expect(ANIMAL_NAMES[a], a).toBeTruthy(); }
      if (i > 0) expect(e.depth).toBeGreaterThan(JOURNEY[i - 1].depth);
    }
    expect(SCHOOLS.trilobite).toBeTruthy();
    expect(eraAt(0).index).toBe(0);
    expect(eraAt(0.5).index).toBe(3);
    expect(eraAt(1).index).toBe(6);
    const d = { date: new Date(2026, 11, 18), daylight: 1 };
    expect(journeyScene(0, d).realm).toBe('dawn');
    expect(journeyScene(0, d).species).toEqual(['cell']);
    expect(journeyScene(0.99, d).night).toBeLessThan(journeyScene(6.05 / 7, d).night);
  });
});

describe('each world has its songs', () => {
  it('at least eleven songs a world, each with a reason, and every one plays', async () => {
    const { songsInRealm, whyOf, realmOf: realmOfId } = await import('../src/core/garden');
    const { modeById: byId } = await import('../src/core/modes');
    const seen = new Set<string>();
    for (const r of Object.keys(garden.realmSongs)) {
      const ids = songsInRealm(r);
      expect(ids.length).toBeGreaterThanOrEqual(11);
      for (const id of ids) {
        expect(seen.has(id)).toBe(false);
        seen.add(id);
        expect(realmOfId(id)).toBe(r);
        expect(whyOf(id).length).toBeGreaterThan(10);
        expect(byId(id).id).toBe(id);
      }
    }
  });

  it('a world grows new songs from its own, each one new', async () => {
    const { growSong, nextGrowth, songsInRealm } = await import('../src/core/garden');
    const { recipeToMode } = await import('../src/core/recipe');
    const { registerMode } = await import('../src/core/modes');
    const ids = new Set<string>();
    for (let n = 0; n < 30; n++) ids.add(recipeToMode(growSong('kelp', n)!).mode.id);
    expect(ids.size).toBe(30);
    const before = songsInRealm('kelp').length;
    const g = nextGrowth('kelp')!;
    expect(g.realm).toBe('kelp');
    expect(g.tagline).toMatch(/^Grown from /);
    registerMode(recipeToMode(g));
    expect(songsInRealm('kelp').length).toBe(before + 1);
    expect(recipeToMode(nextGrowth('kelp')!).mode.id).not.toBe(recipeToMode(g).mode.id);
  });
});
