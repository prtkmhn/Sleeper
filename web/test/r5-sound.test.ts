import { expect, it } from 'vitest';
import { STAGES, STAGE_IDS } from '../src/core/stage';
import { modeById } from '../src/core/modes';
import { computeSoundParams } from '../src/core/context';
import { LullEngine } from '../src/dsp/engine';
import { tempoAt, breathAt, songAt, subdivision } from '../src/dsp/score';
import type { Part } from '../src/core/types';
import { PARTS } from '../src/core/voices';
import { testBank } from '../src/dsp/testbank';

const sr = 16000;
const bank = testBank();
function engine(id: string) {
  const e = new LullEngine(sr);
  const m = modeById(id);
  e.setBank(bank);
  e.setMode(m, computeSoundParams(m, { hour: 10 }));
  e.play();
  return e;
}
function rms(e: LullEngine, part: Part, sec: number) {
  const s = e.band!.seats.find(a => a.part === part)!;
  s.energy = 0;
  const l = new Float32Array(Math.round(sec * sr));
  e.process(l, new Float32Array(l.length), l.length);
  return Math.sqrt(s.energy / l.length);
}

for (const id of STAGE_IDS) it(id + ' uses the contract cast and tuning', () => {
  const { score } = engine(id).band!, s = STAGES[id];
  expect(score.instruments).toEqual(Object.fromEntries(s.cast.map(c => [c.part, c.instrument])));
  expect(score.bpm).toBe(s.tempo.start);
  expect(['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'][score.root % 12]).toBe(s.key);
  expect(score.scale.length).toBe(s.scale.includes('pentatonic') ? 5 : 7);
});
it('restricts flute to Nature including defaults', () => {
  for (const id of STAGE_IDS) {
    expect(Object.values(engine(id).band!.score.instruments).includes('flute')).toBe(id === 'nature');
    expect(Object.values(modeById(id).orchestra ?? {}).includes('flute')).toBe(id === 'nature');
  }
});
it('world changes cannot alter a stage or its PCM', () => {
  const a = engine('study'), b = engine('study');
  const score = a.band!.score;
  a.setWorld({ lead: 'flute' } as Parameters<LullEngine['setWorld']>[0]);
  expect(a.band!.score).toEqual(score);
  expect(rms(a, 'pulse', 3)).toBe(rms(b, 'pulse', 3));
});
it('interpolates tempo and obeys stage and gesture limits', () => {
  expect([0, 1350, 2700, 3600].map(t => tempoAt(STAGES.sleep, t))).toEqual([52, 48, 44, 44]);
  expect([0, 600, 1200, 1800].map(t => tempoAt(STAGES.deeperfocus, t))).toEqual([80, 92, 104, 104]);
  expect(tempoAt(STAGES.move, 0, 0.1, 91)).toBe(90);
  expect(tempoAt(STAGES.move, 0, 3, 150)).toBe(176);
  expect(tempoAt(STAGES.move, 0, 3)).toBe(150);
  expect(subdivision(STAGES.study, 0)).toBeCloseTo(0.62);
  expect([0, 4, 10].map(t => breathAt(STAGES.recovery, t))).toEqual([0, 1, 0]);
});
for (const id of ['sleep', 'study', 'focus']) it(id + ' joins in order measured on dry buses', () => {
  const e = engine(id), seen = new Set<Part>(), cues = new Set<Part>();
  for (let i = 0; i < (STAGES[id].intro.seconds + 1) * 20; i++) {
    rms(e, e.band!.score.order[0], 0.05);
    for (const s of e.band!.seats) if (s.energy > 1e-6) seen.add(s.part);
    if (e.telemetry.joining) cues.add(e.telemetry.joining);
  }
  expect([...seen]).toEqual(STAGES[id].intro.order);
  expect([...cues]).toEqual([...seen]);
});

function pair() {
  const a = engine('hibernation'), b = engine('hibernation');
  expect(rms(a, 'pad', 1)).toBe(rms(b, 'pad', 1));
  return { a, ratio: (t = 0.1) => rms(a, 'pad', t) / rms(b, 'pad', t) };
}
it('solo ducks others to one fifth and releases', () => {
  const { a, ratio } = pair();
  a.conduct({ kind: 'solo', part: 'bells' });
  expect(ratio()).toBeLessThan(0.65);
  ratio();
  expect(ratio()).toBeCloseTo(0.2, 2);
  a.conduct({ kind: 'solo', part: null }); ratio(0.2);
  expect(ratio()).toBeCloseTo(1, 2);
});
it('swell mutes, restores, doubles', () => {
  const { a, ratio } = pair();
  for (const amount of [-1, 0, 1]) {
    a.conduct({ kind: 'swell', part: 'pad', amount }); ratio(0.15);
    expect(ratio()).toBeCloseTo(1 + amount, 2);
  }
});
it('hush fades over two seconds and swell brings it back', () => {
  const { a, ratio } = pair();
  a.conduct({ kind: 'hush' });
  ratio(0.95); expect(ratio()).toBeCloseTo(0.5, 1);
  ratio(0.95); expect(ratio()).toBeLessThan(0.002);
  a.conduct({ kind: 'swell', part: 'pad', amount: 0 }); ratio(0.2);
  expect(ratio()).toBeCloseTo(1, 2);
});
it('tempo shifts audible pulse between identical runs', () => {
  const a = engine('uplift'), b = engine('uplift');
  expect(rms(a, 'pulse', 0.32)).toBe(rms(b, 'pulse', 0.32));
  a.conduct({ kind: 'tempo', scale: 1.25 });
  expect(rms(a, 'pulse', 4)).not.toBe(rms(b, 'pulse', 4));
  expect(a.telemetry.beats).toBeGreaterThan(b.telemetry.beats);
  expect(a.band!.bpm).toBe(125);
});
for (const kind of ['cue', 'accent'] as const) it(kind + ' sounds within 100 ms with the requested note count', () => {
  const e = engine('uplift');
  expect(rms(e, 'bells', 0.2)).toBe(0);
  e.conduct(kind === 'cue' ? { kind, part: 'bells' } : { kind, x: 0.75, y: 0.5 });
  expect(rms(e, 'bells', 0.09)).toBeGreaterThan(0.01);
  rms(e, 'bells', 0.5);
  expect(e.telemetry.hits[0]).toBe(kind === 'cue' ? 3 : 1);
});

it('never cues an absent chair, even through legacy taps', () => {
  const e = engine('wake');
  e.conduct({ kind: 'cue', part: 'pad' });
  e.phrase('pad');
  rms(e, 'bells', 1);
  expect(e.telemetry.hits[2]).toBe(0);
  expect(e.band!.score.order).toEqual(['bells', 'arp']);
  expect(engine('relax').band!.score.order).toEqual(['bells', 'pad', 'arp']);
  expect(engine('focus').band!.seats.filter(s => s.part === 'arp')).toHaveLength(1);
});
it('accents preserve pitch direction and x even on a rotating stage', () => {
  function strike(x: number, y: number) {
    const e = engine('odyssey');
    e.setTrims({ pad: 0, arp: 0 });
    e.conduct({ kind: 'accent', x, y });
    const l = new Float32Array(1200), r = new Float32Array(1200);
    e.process(l, r, l.length);
    let balance = 0, cross = 0;
    for (let i = 1; i < l.length; i++) {
      balance += l[i] ** 2 - r[i] ** 2;
      if (l[i] + r[i] > 0 && l[i - 1] + r[i - 1] <= 0) cross++;
    }
    return { balance, cross };
  }
  const low = strike(-0.8, -0.8), high = strike(0.8, 0.8);
  expect(low.balance).toBeGreaterThan(0);
  expect(high.balance).toBeLessThan(0);
  expect(high.cross).toBeGreaterThan(low.cross * 2);
});
it('tempo is felt on a held note before the next subdivision', () => {
  const { a, ratio } = pair();
  a.conduct({ kind: 'tempo', scale: 1.25 });
  expect(ratio(0.09)).toBeGreaterThan(1.05);
});
it('Move tracks cadence and honors bounds when gesturing', () => {
  const e = engine('move');
  expect(e.band!.bpm).toBe(120);
  for (const [cadence, scale, expected] of [[160, 1, 160], [160, 1.25, 176], [100, 0.8, 90]]) {
    e.setParams(computeSoundParams(modeById('move'), { hour: 10, cadence }));
    e.conduct({ kind: 'tempo', scale });
    rms(e, 'pulse', 0.02);
    expect(e.band!.bpm).toBe(expected);
  }
});
it('a score handoff only announces the incoming seats', () => {
  const e = engine('move');
  rms(e, 'pulse', 1);
  const m = modeById('ocean');
  e.setMode(m, computeSoundParams(m, { hour: 10 }));
  const prev = e.telemetry.hits.slice();
  rms(e, 'pad', 2);
  expect(e.telemetry.joining).toBeUndefined();
  expect(e.telemetry.hits[2]).toBeGreaterThan(prev[2]);
  expect(e.telemetry.hits[3]).toBe(prev[3]);
});

it('the Tide empties and fills the band', () => {
  const at = (amount: number) => {
    const e = engine('focus');
    e.conduct({ kind: 'tide', amount });
    rms(e, 'pad', 50);
    const before = e.telemetry.notes;
    rms(e, 'pad', 10);
    return { notes: e.telemetry.notes - before, playing: e.band!.seats.filter(s => s.joined).length };
  };
  const calm = at(0), written = at(0.5), full = at(1);
  expect(calm.notes).toBeLessThan(written.notes / 2);
  expect(full.notes).toBeGreaterThan(written.notes * 1.2);
  expect(calm.playing).toBeLessThan(3);
  expect(full.playing).toBe(3);
});
it('the Tide outlives a change of song', () => {
  const e = engine('focus');
  e.conduct({ kind: 'tide', amount: 1 });
  const m = modeById('study');
  e.setMode(m, computeSoundParams(m, { hour: 10 }));
  rms(e, 'bells', 30);
  expect(e.telemetry.full).toBeGreaterThan(0.8);
});
for (const id of STAGE_IDS) it(id + ' lets any part step forward, then flows on', () => {
  for (const part of engine(id).band!.score.order) {
    const e = engine(id);
    rms(e, part, 20);
    const before = e.telemetry.hits.slice(), others = e.band!.seats.filter(s => s.part !== part);
    e.conduct({ kind: 'feature', part });
    rms(e, part, 4);
    expect(e.telemetry.featured).toBe(part);
    expect(e.telemetry.hits[PARTS.indexOf(part)] - before[PARTS.indexOf(part)]).toBeGreaterThanOrEqual(
      // Its whole phrase in about four seconds. The great whales sing one or two long notes in that time.
      Math.min(3, e.band!.seats.find(s => s.part === part)!.card.phrase.filter(([at]) => at < 8).length));
    for (const s of others) expect(s.gain).toBeLessThan(0.7);
    rms(e, part, 26);
    expect(e.telemetry.featured).toBeUndefined();
  }
}, 60000);
it('every song keeps its shape without a jump, for hours', () => {
  for (const id of STAGE_IDS) {
    let last = songAt(id, 0, 9).energy;
    for (let t = 0.5; t < 7200; t += 0.5) {
      const { energy } = songAt(id, t, 9);
      expect(energy).toBeGreaterThanOrEqual(0);
      expect(Math.abs(energy - last)).toBeLessThan(0.05);
      last = energy;
    }
  }
  const energy = (id: string, t: number) => songAt(id, t).energy;
  expect(energy('sleep', 2400)).toBeLessThan(energy('sleep', 80) / 3);
  expect(energy('wake', 600)).toBeGreaterThan(energy('wake', 0) * 4);
});
