import { describe, expect, it } from 'vitest';
import { computeSoundParams } from '../core/context';
import { realmOf, worldMusicFor } from '../core/garden';
import { modeById } from '../core/modes';
import { LullEngine } from './engine';
import { testBank } from './testbank';

const rate = 24000;
function instrumented(id: string, sampled = false) {
  const m = modeById(id);
  const e = new LullEngine(rate, 31);
  if (sampled) e.setBank(testBank());
  e.setWorld(worldMusicFor(realmOf(id)));
  e.setMode(m, computeSoundParams(m, { hour: 1, sessionMinutes: 90 }));
  e.setAmbience(0);
  const left = new Float32Array(rate / 10), right = new Float32Array(left.length);
  const step = () => {
    e.process(left, right, left.length);
    let sum = 0;
    for (let i = 0; i < left.length; i++) sum += left[i] ** 2 + right[i] ** 2;
    return Math.sqrt(sum / (left.length * 2));
  };
  return { e, step };
}

describe('listening after the first play', () => {
  it('does not count phantom beats and notes while paused', () => {
    const { e, step } = instrumented('move');
    e.play();
    for (let i = 0; i < 130; i++) step();
    e.pause();
    const hits = [...e.telemetry.hits];
    for (let i = 0; i < 65; i++) step();
    expect(e.telemetry.hits).toEqual(hits);
    expect(e.telemetry.joining).toBeUndefined();
    expect(step()).toBeLessThan(1e-6);
    e.play();
    step();
    expect(e.telemetry.joining).toBe('pulse');
  });

  it('does not play a backlog of missed phrases when melody is brought back', () => {
    const { e, step } = instrumented('move');
    e.setTrims({ bells: 0 });
    e.play();
    for (let i = 0; i < 900; i++) step();
    expect(e.telemetry.hits[0]).toBe(0);
    e.setTrims({});
    step();
    expect(e.telemetry.hits[0]).toBeLessThanOrEqual(2);
  });

  for (const id of ['sleep', 'hibernation']) {
    it(id + ' keeps a musical floor and a recognizable tune after fully settling', () => {
      const { e, step } = instrumented(id, id === 'hibernation');
      e.play();
      // Measure rests after the prescribed intro. Hibernation waits 16 seconds.
      let lastNote = 0, longestRest = 0, notes = 0, lowest = Infinity;
      for (let i = 0; i < 400; i++) {
        const rms = step();
        if (i > 35) lowest = Math.min(rms, lowest);
        if (e.telemetry.hits[0] !== notes) {
          notes = e.telemetry.hits[0];
          lastNote = i;
        }
        if (notes) longestRest = Math.max(longestRest, i - lastNote);
      }
      expect(lowest).toBeGreaterThan(0.001);
      expect(notes).toBeGreaterThan(0);
      expect(longestRest).toBeLessThan(145);
    });
  }
});
