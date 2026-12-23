import { afterEach, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import garden from '../../shared/garden.json';
import legacy from '../src/state/legacy-world-music.json';
import { STAGES } from '../src/core/stage';
import { computeSoundParams } from '../src/core/context';
import { modeById } from '../src/core/modes';
import { recipeToMode, sketchRecipe, RECIPE_INSTRUMENTS } from '../src/core/recipe';
import { worldMusicFor } from '../src/core/garden';
import { LullEngine } from '../src/dsp/engine';
import { INSTRUMENTS, SamplerVoice } from '../src/dsp/sampler';
import { StageNote } from '../src/dsp/stage-note';
import { HumVoice } from '../src/dsp/voices';
import { testBank } from '../src/dsp/testbank';
import { phraseRoot, songMidi } from '../src/dsp/soft';

const sr = 16000;
const samples = testBank();
afterEach(() => { vi.restoreAllMocks(); });

it('ships only the recordings played by the current cast, all at or below E5', () => {
  expect([...INSTRUMENTS].sort()).toEqual(['clarinet', 'flute', 'piano', 'strings']);
  const bank = JSON.parse(readFileSync(join(__dirname, '..', 'public', 'samples', 'bank.json'), 'utf8')) as {
    instruments: Record<string, { file: string; midi: number }[]>;
  };
  expect(Object.keys(bank.instruments).sort()).toEqual([...INSTRUMENTS].sort());
  const zones = Object.values(bank.instruments).flat();
  const files = readdirSync(join(__dirname, '..', 'public', 'samples')).filter(f => f.endsWith('.m4a'));
  expect(files.sort()).toEqual(zones.map(z => z.file).sort());
  expect(zones.every(z => z.midi <= 76)).toBe(true);
  for (const stage of Object.values(STAGES)) {
    const palette = ['strings', 'piano', 'synth', 'beat'];
    if (stage.id === 'nature') palette.push('flute');
    for (const member of stage.cast) expect(palette).toContain(member.instrument);
  }
});

it('limits both current and saved mood recipes, including Nature as a starting point', () => {
  expect(RECIPE_INSTRUMENTS).toEqual(['piano', 'strings']);
  for (const name of ['harp', 'bells', 'glock', 'marimba', 'pizz', 'flute']) {
    const { mode } = recipeToMode({ base: 'nature', melody: name, arp: name, sparkle: name, pad: name });
    const o = mode.orchestra;
    expect([o.melody, o.arp, o.sparkle, o.pad]).not.toContain(name);
  }
  for (const words of ['forest', 'nature', 'birds', 'japan', 'fairy', 'snow', 'dream', 'desert', 'workout', 'stars']) {
    const r = sketchRecipe(words);
    for (const name of [r.melody, r.arp, r.sparkle]) expect(['strings', 'piano', 'none']).toContain(name);
  }
  for (const world of [...Object.values(garden.worldMusic), ...Object.values(legacy)]) {
    for (const name of [world.lead, world.answer, world.bed]) expect(['strings', 'piano']).toContain(name);
  }
  for (const song of Object.values(garden.realmSongs).flat()) expect(['strings', 'piano']).toContain(song.melody);
});

it('keeps the key and direction of rising gestures across two octaves', () => {
  for (let midi = 28; midi <= 127; midi++) {
    expect(songMidi(midi)).toBeLessThanOrEqual(76);
    expect(songMidi(midi) % 12).toBe(midi % 12);
  }
  for (let key = 48; key < 60; key++) {
    const root = phraseRoot(key);
    expect(root % 12).toBe(key % 12);
    expect(root + 24).toBeLessThanOrEqual(76);
  }
});

it('uses the soft palette for every tap material, cue, timer, lead and solo', () => {
  const starts = vi.spyOn(StageNote.prototype, 'start');
  for (const stage of Object.values(STAGES)) {
    const e = new LullEngine(sr), mode = modeById(stage.id);
    e.setMode(mode, computeSoundParams(mode, { hour: 11 }));
    e.setBank(samples);
    e.play();
    const render = () => e.process(new Float32Array(320), new Float32Array(320), 320);
    render();
    starts.mockClear();
    for (const material of ['kelp', 'coral', 'anemone', 'sponge', 'rock', 'sand', 'crystal', 'surface', 'water'] as const) {
      e.conduct({ kind: 'accent', material, x: 0, y: 1 });
      render();
    }
    expect(starts.mock.calls.length).toBeGreaterThanOrEqual(9);
    const part = stage.cast[0].part;
    e.chime();
    e.conduct({ kind: 'cue', part });
    e.conduct({ kind: 'lead', part, x: 1, y: 1, strength: 1 });
    e.conduct({ kind: 'feature', part });
    render();
    expect(starts.mock.calls.length).toBeGreaterThan(9);
    for (const [, name, midi] of starts.mock.calls) {
      expect(['strings', 'piano', 'synth', 'beat', ...(stage.id === 'nature' ? ['flute'] : []),
        ...(stage.cast.some(c => c.species === 'turtle') ? ['clarinet'] : [])]).toContain(name);
      expect(midi).toBeLessThanOrEqual(76);
    }
  }
});

it.each([true, false])('keeps legacy timers, drawings, auditions and world phrases soft with samples = %s', sampled => {
  const starts = vi.spyOn(SamplerVoice.prototype, 'start');
  const hums = vi.spyOn(HumVoice.prototype, 'start');
  const { mode } = recipeToMode({ base: 'nature', key: 'G#', melody: 'flute', arp: 'glock' });
  const e = new LullEngine(sr);
  if (sampled) e.setBank(samples);
  e.setWorld({ ...worldMusicFor('lagoon')!, lead: 'flute' });
  e.setMode(mode, computeSoundParams(mode, { hour: 11 }));
  e.play();
  e.chime();
  e.pluck(0, 1);
  for (const part of ['arp', 'bells', 'pad', 'bass'] as const) e.phrase(part);
  e.process(new Float32Array(sr * 2), new Float32Array(sr * 2), sr * 2);
  expect((sampled ? starts : hums).mock.calls.length).toBeGreaterThanOrEqual(8);
  for (const [name, , midi, , attack] of starts.mock.calls) {
    expect(['strings', 'piano']).toContain(name);
    expect(midi).toBeLessThanOrEqual(76);
    expect(attack).toBeGreaterThanOrEqual(0.06);
  }
  for (const [freq] of hums.mock.calls) expect(freq).toBeLessThan(659.26);
});

it('enforces a 60 ms minimum envelope and caps playback rate even for a transposed sample', () => {
  const sample = new SamplerVoice(sr);
  const constant = { midi: 76, rate: sr, tune: 0, data: new Float32Array(sr).fill(1) };
  sample.start('piano', constant, 76, 1, 0, Infinity, 0.2, 0, 1, 0, 0);
  for (let i = 0; i < sr * 0.03; i++) sample.tick();
  expect(sample.outL).toBeCloseTo(0.5, 2);
  const data = Float32Array.from({ length: 2 * sr }, (_, i) => Math.sin(2 * Math.PI * 440 * i / sr));
  sample.start('strings', { midi: 69, rate: sr, tune: 0, data }, 88, 1, 0, Infinity, 0.2, 0, 1, 0, 0);
  let prior = 0, cycles = 0;
  for (let i = 0; i < sr; i++) {
    sample.tick(2);
    if (prior <= 0 && sample.outL > 0) cycles++;
    prior = sample.outL;
  }
  expect(cycles).toBeGreaterThan(650);
  expect(cycles).toBeLessThanOrEqual(661);
});
