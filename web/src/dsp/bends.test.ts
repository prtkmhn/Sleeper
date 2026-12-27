import { describe, expect, it } from 'vitest';
import { computeSoundParams } from '../core/context';
import { modeById } from '../core/modes';
import type { ContextInputs } from '../core/types';
import { PARTS } from '../core/voices';
import { LullEngine } from './engine';
import { testBank } from './testbank';

// What the hour, the weather, your heart and your steps do to a recording in the one ocean.
const SR = 16000, BLOCK = 160, bank = testBank(), quiet = { hour: 13, sunrise: 7, sunset: 19 };
let n = 1; const hiss = () => ((n = Math.imul(n, 1103515245) + 12345 >>> 0) / 2 ** 31 - 1) * .12;
function hear(id: string, inp: Partial<ContextInputs>, { bends = true, sea = 0, friends = true, seconds = 24, beat = null as { bpm: number; first: number } | null, music = true } = {}) {
  const e = new LullEngine(SR, 3), mode = modeById(id); let notes = 0, low = 0, high = 0, lp = 0, all = 0; n = 1;
  e.setBank(bank); e.conduct({ kind: 'carry', on: true }); e.setBends(bends); e.setOcean({ amount: .5, depth: .3, animals: [], stage: id }); e.setTrims({ sea });
  e.setMode(mode, computeSoundParams(mode, { ...quiet, ...inp })); e.setBed({ cues: [{ zero: 0, from: 0, to: 99, notes: [[0, 4, 7]], beat }], tempo: 72, wait: 0 });
  if (friends) (['piano', 'clarinet', 'strings'] as const).forEach((voice, slot) => e.conduct({ kind: 'friend', slot, voice, pan: 0, level: 1 }));
  e.friends.begun = () => { notes++; }; e.play();
  for (let i = 0; i < seconds * SR; i += BLOCK) {
    const L = new Float32Array(BLOCK), R = new Float32Array(BLOCK), rec = Float32Array.from({ length: BLOCK }, () => music ? hiss() : 0); e.bed.time = i / SR; e.process(L, R, BLOCK, rec, rec);
    if (i > 6 * SR) for (const v of L) { lp += (v - lp) * .3; low += lp * lp; high += (v - lp) ** 2; all += v * v; }
  }
  return { notes, bright: high / low, loud: 10 * Math.log10(all / ((seconds - 6) * SR) + 1e-12), beats: e.telemetry.hits[PARTS.indexOf('pulse')], bpm: e.friends.pace.bpm };
}

describe('the ocean goes with your day', () => {
  it('is darker and softer at night than at noon', () => {
    const noon = hear('focus', { hour: 13 }, { friends: false }), night = hear('focus', { hour: 2 }, { friends: false });
    expect(night.bright).toBeLessThan(noon.bright * .9); expect(night.loud).toBeLessThan(noon.loud - .3);
  });
  it('is darker when it rains outside, and the rain is heard in it', () => {
    const dry = hear('relax', {}, { friends: false, sea: 1, music: false }), wet = hear('relax', { condition: 'storm' }, { friends: false, sea: 1, music: false });
    expect(wet.loud).toBeGreaterThan(dry.loud + 1);
    expect(hear('focus', { condition: 'storm' }, { friends: false }).bright).toBeLessThan(hear('focus', { condition: 'clear' }, { friends: false }).bright);
  });
  it('goes with your heart: the animals play more often when it beats fast', () => {
    const calm = hear('relax', { heartRate: 50, restingHeartRate: 62 }, { seconds: 60 }), fast = hear('relax', { heartRate: 110, restingHeartRate: 62 }, { seconds: 60 });
    expect(fast.bpm).toBeGreaterThan(calm.bpm * 1.1); expect(fast.notes).toBeGreaterThan(calm.notes);
    // Where the recording has a beat, that one counts.
    expect(hear('relax', { heartRate: 110, restingHeartRate: 62 }, { beat: { bpm: 80, first: 0 } }).bpm).toBeCloseTo(80, 0);
  });
  it('walks with you in Move, and only there', () => {
    for (const cadence of [96, 118]) { const w = hear('move', { cadence }, { seconds: 30 }); expect(w.beats, `${cadence}`).toBeGreaterThan(20); expect(w.bpm).toBeCloseTo(cadence, -1); }
    expect(hear('move', {}).beats).toBe(0); expect(hear('focus', { cadence: 118 }).beats).toBe(0);
  });
  it('leaves the Sea and the ride as they were', () => {
    const by = (bends: boolean) => hear('focus', { hour: 2 }, { bends, friends: false }).bright / hear('focus', { hour: 13 }, { bends, friends: false }).bright;
    expect(by(false)).toBeGreaterThan(by(true) * 1.05);
    expect(hear('move', { cadence: 118 }, { bends: false }).beats).toBe(0);
  });
});
