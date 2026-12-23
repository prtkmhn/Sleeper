import { describe, expect, it } from 'vitest';
import { computeSoundParams } from '../core/context';
import { modeById } from '../core/modes';
import { STAGE_IDS } from '../core/stage';
import { LullEngine } from './engine';

const rate = 8000;
function render(id: string, seconds: number, tide = 0.5, recorded = false) {
  const engine = new LullEngine(rate, 7);
  const mode = modeById(id);
  engine.setMode(mode, computeSoundParams(mode, { hour: 12, sessionMinutes: 0 }));
  engine.conduct({ kind: 'tide', amount: tide });
  const starts: { at: number; midi: number; instrument: string; part: string }[] = [];
  let frame = 0;
  // Observe real starts, including overlap in chords and quiet supporting voices.
  // Only this engine is instrumented. Other tests keep their own note pools.
  for (const seat of engine.band!.seats) for (const voice of seat.pool) {
    const start = voice.start;
    voice.start = function (...args) {
      starts.push({ at: frame / rate, midi: args[2], instrument: args[1], part: seat.part });
      start.apply(this, args);
    };
  }
  if (recorded) engine.setBed({ wait: 0, tempo: 120,
    cues: [{ from: 0, zero: 0, to: seconds, notes: [[2, 6, 9]], beat: { first: 0, bpm: 120 } }] });
  engine.play();
  const left = new Float32Array(32), right = new Float32Array(32);
  for (; frame < seconds * rate; frame += left.length) {
    engine.bed.time = frame / rate;
    engine.process(left, right, left.length);
  }
  return starts;
}

describe('the sixteen arrangements', () => {
  it('gives each song a different opening on the stage cast', () => {
    const openings = STAGE_IDS.map(id => {
      const starts = render(id, 8);
      expect(starts.length, id).toBeGreaterThan(0);
      return JSON.stringify(starts);
    });
    expect(new Set(openings).size).toBe(16);
  });

  it.each(['sleep', 'lullaby', 'hibernation', 'move', 'uplift', 'skipping'])('%s leaves space in every rolling minute', id => {
    const limit = ['sleep', 'lullaby', 'hibernation'].includes(id) ? 8 : 80;
    const starts = render(id, 100, 1);
    expect(starts.some(n => n.at >= 60)).toBe(true);
    for (const [i, n] of starts.entries()) {
      if (i >= limit) expect(n.at - starts[i - limit].at).toBeGreaterThanOrEqual(59.999);
      expect(n.midi).toBeLessThanOrEqual(id === 'sleep' ? 60 : 76);
    }
  });

  it('keeps the drum and the animals each within eighty starts a minute over a recording', () => {
    const starts = render('move', 60, 1, true);
    // A steady kick alone is sixty a minute. Counted together it would silence the dolphins.
    const drum = starts.filter(n => n.instrument === 'beat').length;
    expect(drum).toBeGreaterThan(0);
    expect(drum).toBeLessThanOrEqual(80);
    expect(starts.length - drum).toBeGreaterThan(10);
    expect(starts.length - drum).toBeLessThanOrEqual(80);
  });

  it('keeps the rounded kick on alternate steps at 120 BPM', () => {
    const kicks = render('move', 16).filter(n => n.instrument === 'beat');
    expect(kicks).toHaveLength(16);
    kicks.forEach((n, i) => expect(n.at).toBeCloseTo(i, 2));
  });

  it('lets the rain fall before the low strings and the first animal', () => {
    const notes = render('rain', 15);
    expect(notes[0].at).toBeGreaterThanOrEqual(2.5);
    expect(notes[0].instrument).toBe('strings');
    expect(notes.find(n => n.part !== 'pad')!.at).toBeGreaterThanOrEqual(11);
  });

  it('changes the chord as each new four-in, six-out breath begins', () => {
    const pad = render('recovery', 31).filter(n => n.part === 'pad');
    expect(pad.map(n => Math.round(n.at))).toEqual([0, 10, 20, 30]);
  });
});
