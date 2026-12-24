import { afterEach, expect, it, vi } from 'vitest';
import { computeSoundParams } from '../src/core/context';
import { modeById } from '../src/core/modes';
import { STAGES, STAGE_IDS, type ConductCmd } from '../src/core/stage';
import type { Part } from '../src/core/types';
import { LullEngine } from '../src/dsp/engine';
import { scoreFor } from '../src/dsp/score';
import { StageNote } from '../src/dsp/stage-note';
import { testBank } from '../src/dsp/testbank';

const sr = 8000, samples = testBank();
/** The harmony changes every four seconds, so a note chosen too early is caught. */
const chords = [[7, 11, 2], [4, 7, 11], [0, 4, 9], [2, 6, 9]];
type Start = { t: number; midi: number; inst: string; hold: number };
afterEach(() => { vi.restoreAllMocks(); });

function stage(id: string, tide = .5, bed = true) {
  const e = new LullEngine(sr, 7), mode = modeById(id), starts: Start[] = [];
  let frame = 0;
  e.setMode(mode, computeSoundParams(mode, { hour: 12 }));
  e.setBank(samples);
  if (bed) e.setBed({ tempo: 80, wait: 0, cues: [{ zero: 0, from: 0, to: 400, beat: null, notes: Array.from({ length: 200 }, (_, i) => chords[(i >> 1) % 4]) }] });
  e.conduct({ kind: 'tide', amount: tide });
  const start = StageNote.prototype.start;
  vi.spyOn(StageNote.prototype, 'start').mockImplementation(function (this: StageNote, ...a) {
    starts.push({ t: frame / sr, inst: a[1], midi: a[2], hold: a[6] });
    return start.apply(this, a);
  });
  e.play();
  const l = new Float32Array(64), r = new Float32Array(64);
  const run = (seconds: number) => {
    let energy = 0;
    for (const end = frame + seconds * sr; frame < end; frame += 64) {
      e.bed.time = frame / sr;
      e.process(l, r, 64);
      for (const x of l) energy += x * x;
    }
    return energy;
  };
  return { e, starts, run, get now() { return frame / sr; } };
}
const line = Array.from({ length: 30 }, (_, i) => ({ at: i / 10, y: Math.sin(i / 5) }));
const answers = (part: Part, other: Part): ConductCmd[] => [
  { kind: 'feature', part }, { kind: 'solo', part }, { kind: 'trick', part }, { kind: 'choir', part },
  { kind: 'duet', part, other }, { kind: 'tune', part, line, keep: true }, { kind: 'tune', part, line, keep: false }, { kind: 'cue', part },
];

it.each(STAGE_IDS)('%s: every touch of every animal sounds at once and only on notes that fit the music, or a short passing note of its scale', id => {
  const { root, scale } = scoreFor(STAGES[id]), notes = scale.map(d => (root + d) % 12);
  for (const { part } of STAGES[id].cast) {
    const s = stage(id), others = STAGES[id].cast.filter(c => c.part !== part);
    s.run(1);
    for (const cmd of answers(part, others[0]?.part ?? part)) {
      s.starts.length = 0;
      const at = s.now;
      s.e.conduct(cmd);
      s.run(6);
      const own = s.starts.filter(n => n.inst !== 'beat');
      expect(own[0].t - at, `${part} ${cmd.kind}`).toBeLessThan(.02);
      for (const n of own) {
        const fits = chords[Math.floor(n.t / 4) % 4];
        expect(n.hold > .7 || n === own[0] ? fits : [...fits, ...notes], `${part} ${cmd.kind}`).toContain(n.midi % 12);
        expect(n.midi).toBeLessThanOrEqual(76);
      }
      s.e.conduct({ kind: 'solo', part: null });
    }
    vi.restoreAllMocks();
  }
}, 60000);

it('keeps a taught tune for the rest of the song, and plays a line on the water only once', () => {
  for (const keep of [true, false]) {
    const s = stage('focus', .1);
    s.run(1);
    s.e.conduct({ kind: 'tune', part: 'bells', line, keep });
    const seat = s.e.band!.seats.find(a => a.part === 'bells')!;
    expect(!!seat.tune).toBe(keep);
    s.run(5);
    s.starts.length = 0;
    s.e.conduct({ kind: 'feature', part: 'bells' });
    s.run(6);
    expect(s.starts.length === (seat.tune?.length ?? seat.card.phrase.length)).toBe(true);
    vi.restoreAllMocks();
  }
});

it('calls about once a minute or two at calm, and only the leader', () => {
  const s = stage('ocean', .1);
  s.run(200);
  const calls = s.starts.filter((n, i) => !i || n.t - s.starts[i - 1].t > 20);
  expect(calls.length).toBeGreaterThanOrEqual(2);
  expect(calls.length).toBeLessThanOrEqual(3);
});

it('repeats a phrase, never a machine: a held animal moves its phrase about', () => {
  const s = stage('uplift');
  s.run(1);
  s.starts.length = 0;
  s.e.conduct({ kind: 'solo', part: 'bells' });
  s.run(14);
  expect(s.starts.length).toBeGreaterThan(6);
  expect(new Set(s.starts.map(n => n.midi)).size).toBeGreaterThan(3);
});

it('is quiet after thunder, but still answers a touch', () => {
  const phrases = (wait: number) => {
    const s = stage('uplift', 1);
    s.run(1.5);
    s.starts.length = 0;
    if (wait) s.e.band!.wait(wait);
    s.run(6);
    const own = s.starts.length;
    s.e.conduct({ kind: 'cue', part: STAGES.uplift.cast[0].part });
    s.run(.1);
    const touched = s.starts.length - own;
    vi.restoreAllMocks();
    return { own, touched };
  };
  expect(phrases(0).own).toBeGreaterThan(2);
  expect(phrases(7).own).toBe(0);
  expect(phrases(7).touched).toBeGreaterThan(0);
});
