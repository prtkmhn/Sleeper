import { expect, it } from 'vitest';
import { computeSoundParams } from '../core/context';
import { DEFAULT_MIX, adaptSound, songMix } from '../core/mix';
import { modeById } from '../core/modes';
import { STAGE_IDS } from '../core/stage';
import { LullEngine } from './engine';
import { TideMix } from './tide-mix';
import { Ocean } from './ocean';

const sr = 8000;

it('changes each register within a 150 ms window and leaves the centre neutral', () => {
  const energy = (freq: number, from: number, to: number, warmth = .5) => {
    const bus = new TideMix(sr);
    bus.target = songMix({ warmth });
    let sum = 0;
    for (let i = 0; i < 3200; i++) {
      if (!(i % 32)) bus.advance(32 / sr, i < 2000 ? from : to, 90);
      const x = .12 * Math.sin(2 * Math.PI * freq * i / sr);
      bus.tick(x, -x);
      if (i >= 2000) sum += bus.left ** 2 + bus.right ** 2;
    }
    return sum;
  };
  expect(energy(520, 0, .5)).toBeGreaterThan(2 * energy(520, 0, 0));
  expect(energy(70, .5, 1)).toBeGreaterThan(2 * energy(70, .5, .5));
  expect(energy(520, .5, .5)).toBeCloseTo(.12 ** 2 * 1200, 4);
  expect(energy(520, .5, .5, 1)).toBeLessThan(.5 * energy(520, .5, .5));
});

it.each(STAGE_IDS)('%s answers a moving Tide in the active engine with and without a recording', id => {
  for (const bed of [false, true]) {
    const e = new LullEngine(sr, 7), mode = modeById(id);
    e.setMode(mode, computeSoundParams(mode, { hour: 12 }));
    if (bed) e.setBed({ tempo: 80, wait: 0,
      cues: [{ zero: 0, from: 0, to: 20, beat: null, notes: [[0, 4, 7]] }] });
    const out = new Float32Array(128), other = new Float32Array(128), input = new Float32Array(128);
    let frame = 0;
    const render = (tide: number, blocks: number) => {
      e.conduct({ kind: 'tide', amount: tide });
      let sum = 0;
      for (let i = 0; i < blocks; i++) {
        e.bed.time = frame / sr;
        for (let j = 0; j < input.length; j++) input[j] = .04 * Math.sin(2 * Math.PI * 196 * (frame + j) / sr);
        e.process(out, other, 128, bed ? input : undefined);
        for (const x of out) sum += x * x;
        frame += 128;
      }
      return sum;
    };
    e.play();
    expect(render(0, 80)).toBeGreaterThan(.0001);
    expect(e.band!.mixer.fish).toBe(0);
    // Calm is the music and the water: the sea is softer there, never gone.
    expect(e.band!.mixer.ambience).toBeCloseTo(.55, 5);
    const before = e.telemetry.notes;
    expect(render(.5, 9)).toBeGreaterThan(.0001);
    expect(e.telemetry.notes).toBeGreaterThan(before);
    expect(e.band!.mixer.fish).toBeGreaterThan(.95);
    render(.5, 20);
    const middle = e.telemetry.notes;
    expect(render(1, 9)).toBeGreaterThan(.0001);
    expect(e.telemetry.notes).toBeGreaterThan(middle);
    expect(e.band!.mixer.movement).toBeGreaterThan(.95);
    e.setTrims({}, { ...DEFAULT_MIX, music: 0 });
    render(1, 40);
    expect(render(1, 3)).toBeLessThan(1e-8);
  }
});

it('keeps sea, weather and individual ambience sources independent', () => {
  const energy = (sea: number, weather: number, waves: number) => {
    const ocean = new Ocean(sr, 42);
    ocean.set({ amount: .5, stage: 'nature', depth: .3, animals: [] });
    ocean.setMix({ ...DEFAULT_MIX, sea, weather }, { waves });
    const output = new Float64Array(2);
    let power = 0;
    for (let i = 0; i < sr * 2; i++) {
      output.fill(0);
      ocean.tick(output);
      power += output[0] ** 2 + output[1] ** 2;
    }
    return power;
  };
  expect(energy(1, 0, 1)).toBeGreaterThan(0);
  expect(energy(0, 1, 1)).toBeGreaterThan(0);
  expect(energy(1, 0, 0)).toBe(0);
  expect(energy(0, 0, 1)).toBe(0);
});

it('separates the melody and animal levels from a recorded backing', () => {
  const energy = (animals: number, melody: number) => {
    const e = new LullEngine(sr, 5), mode = modeById('focus');
    e.setMode(mode, computeSoundParams(mode, { hour: 12 }));
    e.setTrims({}, { ...DEFAULT_MIX, animals, melody });
    e.setBed({ tempo: 90, wait: 0, cues: [{ zero: 0, from: 0, to: 8, beat: null, notes: [[0, 4, 7]] }] });
    e.play();
    const L = new Float32Array(128), R = new Float32Array(128), input = new Float32Array(128);
    let sum = 0, bed = 0;
    for (let i = 0; i < 120; i++) {
      e.bed.time = i * 128 / sr;
      if (i === 60) e.conduct({ kind: 'feature', part: 'bells' });
      for (let j = 0; j < 128; j++) input[j] = .08 * Math.sin(2 * Math.PI * (128 * i + j) * 196 / sr);
      e.process(L, R, 128, input);
      sum += e.band!.left ** 2 + e.band!.right ** 2;
      bed += e.bed.left ** 2 + e.bed.right ** 2;
    }
    return { sum, bed };
  };
  const on = energy(1, 1), muted = energy(0, 1), melody = energy(1, 0);
  expect(on.sum).toBeGreaterThan(.0001);
  expect(muted.sum).toBe(0);
  expect(melody.sum).toBeLessThan(on.sum * .05);
  expect(muted.bed).toBeGreaterThan(0);
  expect(muted.bed).toBeCloseTo(on.bed, 5);
});

it('scales context separately from the chosen levels and clamps persisted values', () => {
  const mode = modeById('move'), p = computeSoundParams(mode, { hour: 2, condition: 'storm', cadence: 162 });
  const fixed = adaptSound(mode, p, 0);
  expect(fixed.tempo).toBe(mode.tempo.base);
  expect(fixed.layers).toEqual(mode.layers);
  expect(fixed.leading).not.toBe('steps');
  expect(adaptSound(mode, p, 1)).toBe(p);
  expect(adaptSound(mode, p, .5).tempo).toBeCloseTo((mode.tempo.base + p.tempo) / 2);
  expect(songMix({ animals: -1, bass: 9, complexity: NaN })).toMatchObject({ animals: 0, bass: 2, complexity: .5 });
});
