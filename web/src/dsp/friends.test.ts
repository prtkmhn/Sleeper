import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { BedFile } from '../audio/beds';
import { computeSoundParams } from '../core/context';
import { modeById } from '../core/modes';
import { STAGE_IDS } from '../core/stage';
import { Bed, type BedPlan, TOP } from './bed';
import { LullEngine } from './engine';
import { Friends, type FriendVoice, LEAVE, SLOTS } from './friends';
import type { SampleBank } from './sampler';
import { keys } from './score';
import { testBank } from './testbank';

const SR = 16000, N = 128, SUB = 32, bank = testBank();
const songs = (JSON.parse(readFileSync(new URL('../../public/beds/beds.json', import.meta.url), 'utf8')) as BedFile).songs;
const VOICES: FriendVoice[] = ['strings', 'clarinet', 'flute', 'piano', 'strings'];
/** The pieces of a song one after the other, ten seconds of both where they meet. */
function planOf(id: string, count = 3): BedPlan {
  const s = songs[id]; let at = 0;
  const cues = s.pieces.slice(0, count).map((p) => {
    const zero = at - p.start, cue = { zero, from: at, to: zero + p.end, beat: p.beat ?? null, cuts: p.cuts, notes: p.notes.map((l) => l.map((n) => (keys[s.key] + n) % 12)) };
    at = cue.to - 10; return cue;
  });
  return { tempo: s.tempo, wait: 0, cues };
}
const steady: BedPlan = { tempo: 80, wait: 0, cues: [{ zero: 0, from: 0, to: 600, beat: null, notes: Array.from({ length: 300 }, (_, i) => [[0, 4, 7], [9, 0, 4], [5, 9, 0], [7, 11, 2]][(i >> 2) % 4]) }] };
const music = (t: number) => .1 * Math.sin(2 * Math.PI * 261 * t) + .06 * Math.sin(2 * Math.PI * 520 * t);

interface Note { slot: number; midi: number; t: number; fits: boolean; asked: boolean }
/** Only the friends and the clock of the recording: fast enough to hear every song for minutes. */
function swim(plan: BedPlan, seconds: number, act: (f: Friends, t: number, bed: Bed) => void, o: { bank?: SampleBank; sr?: number } = {}) {
  const SR = o.sr ?? 16000, bed = new Bed(SR), f = new Friends(SR, 3), notes: Note[] = [], out: number[] = [], levels: number[][] = [];
  let asked = false;
  bed.plan(plan); f.on = true;
  f.begun = (slot, midi, t) => notes.push({ slot, midi, t, fits: bed.fit(t).includes(midi % 12), asked });
  for (let i = 0; i < seconds * SR; i += SUB) {
    const t = i / SR; bed.time = t; asked = false;
    const before = f.active; act(f, t, bed); asked = !before || asked;
    f.ease(SUB, bed, o.bank ?? bank, true, .5, 80);
    for (let k = 0; k < SUB; k++) { const x = music(t + k / SR); f.hear(x, x); if (f.active) { f.tick(); out.push(f.left); } else out.push(0); }
    if (i % (SUB * 50) === 0) levels.push([...f.level]);
  }
  return { f, notes, out, levels };
}
const join = (times: [number, number, FriendVoice | null][]) => { const left = [...times]; return (f: Friends, t: number) => { while (left.length && left[0][0] <= t) { const [, slot, voice] = left.shift()!; f.ask({ slot, voice, pan: 0 }); } }; };
const rms = (x: number[], a: number, b: number) => { let s = 0; for (let i = a * SR | 0; i < b * SR; i++) s += x[i] * x[i]; return Math.sqrt(s / ((b - a) * SR)); };

describe('animals that join the ride', () => {
  it('sing only what fits the recording, in all sixteen songs, however they come and go', () => {
    for (const id of STAGE_IDS) {
      let turn = 0, held = 0, wrong = 0;
      const { notes, f } = swim(planOf(id, 2), 100, (g, t, bed) => {
        if (Math.floor(t / 1.7) > turn) { turn++; const slot = turn * 3 % SLOTS; g.ask({ slot, voice: turn % 7 < 5 ? VOICES[(slot + turn) % 5] : null, pan: 0 }); }
        // Also while they hold a note.
        for (const o of (g as unknown as { all: { voice: string | null; cur?: { midi: number; s: { active: boolean; releasing: boolean } } }[] }).all) if (o.voice && o.cur?.s.active && !o.cur.s.releasing) { held++; if (!bed.fit().includes(o.cur.midi % 12)) wrong++; }
      }, { sr: 6000 });
      expect(notes.length, id).toBeGreaterThan(40);
      expect(notes.filter((n) => !n.fits), id).toEqual([]);
      expect(wrong / Math.max(1, held), id).toBeLessThan(.01);
      for (const n of notes) { expect(n.midi).toBeLessThanOrEqual(76); expect(n.midi).toBeLessThan(TOP); expect(n.midi).toBeGreaterThanOrEqual(40); }
      expect(f.pace.beat).toBeGreaterThan(65);
    }
  });
  it('answer a finger at once, and make a clear chord: low ones wide apart, everyone on another note', () => {
    const { notes, out, f } = swim(steady, 7, join([[1, 0, 'strings'], [2.5, 1, 'clarinet'], [4, 2, 'flute']]));
    for (const [when, slot] of [[1, 0], [2.5, 1], [4, 2]]) expect(notes.find((n) => n.slot === slot)!.t - when).toBeLessThan(.01);
    expect(rms(out, 1, 1.05)).toBeGreaterThan(.0005);
    // The first two answer the third, one after the other.
    const run = notes.filter((n) => n.t > 4.05 && n.t < 5);
    expect(run.map((n) => n.slot)).toEqual([0, 1]);
    expect(run[1].t - run[0].t).toBeGreaterThan(.12);
    const now = (f as unknown as { all: { midi: number }[] }).all.slice(0, 3).map((o) => o.midi);
    expect(new Set(now.map((m) => m % 12)).size).toBe(3);
    expect(now[1] - now[0]).toBeGreaterThan(2);
    expect(now[2] - now[1]).toBeGreaterThan(2);
  });
  it('never begin two notes at once by themselves, and leave more room in slow songs', () => {
    const many = (id: string) => { const { notes } = swim(planOf(id, 2), 90, join(VOICES.map((v, i) => [1 + i, i, v])), { sr: 6000 }); const later = notes.filter((n) => n.t > 8); for (let i = 1; i < later.length; i++) expect(later[i].t - later[i - 1].t).toBeGreaterThan(.11); return later.length; };
    const slow = many('hibernation'), fast = many('move');
    expect(slow).toBeGreaterThan(15);
    expect(fast).toBeGreaterThan(slow * 1.3);
  });
  it('stand clearly under the recording and follow it down', () => {
    const under = (voice: FriendVoice, slot: number) => { const { out } = swim(steady, 14, join([[2, slot, voice]])); let m = 0; for (let i = 0; i < SR * 12; i++) m += music(i / SR) ** 2; return 20 * Math.log10(rms(out, 4, 14) / Math.sqrt(m / SR / 12)); };
    for (const v of ['strings', 'clarinet', 'flute'] as const) { const d = under(v, 2); expect(d, v).toBeLessThan(-7); expect(d, v).toBeGreaterThan(-15); }
  });
  it('fade out when they leave, let nothing hang, and never click', () => {
    const { out, f, levels } = swim(steady, 16, join([[1, 0, 'strings'], [2, 2, 'flute'], [3, 3, 'piano'], [6, 0, null], [6, 2, null], [6, 3, null]]));
    expect(rms(out, 6 + LEAVE + .1, 6 + LEAVE + .3)).toBeLessThan(rms(out, 4, 6) * .2);
    expect(rms(out, 11, 16)).toBe(0);
    expect(f.active).toBe(false);
    expect(levels.at(-1)).toEqual([0, 0, 0, 0, 0]);
    expect(Math.max(...levels.map((l) => l[0]))).toBeGreaterThan(.3);
    expect(Math.max(...levels.map((l) => l[1]))).toBe(0);
    let step = 0, peak = 0; for (let i = 1; i < out.length; i++) { step = Math.max(step, Math.abs(out[i] - out[i - 1])); peak = Math.max(peak, Math.abs(out[i])); }
    // 800 Hz at this rate moves by a third of its height from one sample to the next.
    expect(step / peak).toBeLessThan(.34);
  });
  it('wait for their instrument instead of making a sound up', () => {
    const { notes } = swim(steady, 4, join([[1, 0, 'strings']]), { bank: { piano: bank.piano } });
    expect(notes).toEqual([]);
  });
  it('keep the beat: always forward, never a jump when a new piece comes in, on the beat of the recording', () => {
    for (const id of ['study', 'focus', 'sleep']) {
      let last = 0, most = 0, least = 9, off = 0; const plan = planOf(id, 3), end = plan.cues[1].from + 40;
      swim(plan, end, (g, t, bed) => { const d = g.pace.beat - last; last = g.pace.beat; if (t > 3) { most = Math.max(most, d); least = Math.min(least, d); } if (t > plan.cues[1].from + 25 && bed.beats !== undefined) { const x = g.pace.beat - bed.beats; off = Math.max(off, Math.abs(x - Math.round(x))); } });
      const each = plan.tempo / 60 * SUB / SR;
      expect(least, id).toBeGreaterThan(each * .6);
      expect(most, id).toBeLessThan(each * 1.4);
      expect(off, id).toBeLessThan(.05);
    }
  });
});

describe('friends in the engine', () => {
  const play = (seconds: number, act: (e: LullEngine, t: number) => void, plan = steady, carry = true) => {
    const e = new LullEngine(SR, 5), mode = modeById('focus'), out = new Float32Array(seconds * SR), r = new Float32Array(N), inp = new Float32Array(N);
    e.setBank(bank); e.setMode(mode, computeSoundParams(mode, { hour: 14 })); e.setBed(plan); e.conduct({ kind: 'carry', on: carry }); e.play();
    for (let i = 0; i + N <= out.length; i += N) { const t = i / SR; for (let k = 0; k < N; k++) inp[k] = music(t + k / SR); e.bed.time = t; act(e, t); e.process(out.subarray(i, i + N), r, N, inp, inp); }
    return { e, out };
  };
  it('change nothing at all while nobody has joined, or once no animal carries the song', () => {
    const alone = play(6, () => {}).out, e = play(6, (g, t) => { if (t === 0) { g.friends.hear = () => {}; g.friends.ease = () => {}; } }).out;
    expect(alone).toEqual(e);
    const off = play(6, (g, t) => { if (t === 1) g.conduct({ kind: 'friend', slot: 0, voice: 'strings', pan: 0 }); }, steady, false), none = play(6, () => {}, steady, false);
    expect(off.out).toEqual(none.out);
    expect(off.e.telemetry.friends).toBeUndefined();
  });
  it('are heard, shown and moved by the Animals fader, stop with the ride, and never clip', () => {
    const joined = (e: LullEngine, t: number) => { if (t === 1) for (let slot = 0; slot < SLOTS; slot++) e.conduct({ kind: 'friend', slot, voice: VOICES[slot], pan: 0 }); };
    const plain = play(9, () => {}).out, gap = (x: Float32Array, a: number, b: number) => { let s = 0; for (let i = a * SR; i < b * SR; i++) s += (x[i] - plain[i]) ** 2; return Math.sqrt(s / ((b - a) * SR)); };
    const five = play(9, joined), high = five.out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    expect(gap(five.out, 2, 9)).toBeGreaterThan(.005);
    expect(five.e.telemetry.friends!.filter((v) => v > .05).length).toBeGreaterThan(2);
    expect(five.e.telemetry.pace!.bpm).toBeCloseTo(80, 0);
    expect(high).toBeLessThan(.9);
    const none = play(9, (e, t) => { if (t === 0) e.setTrims({}, { ...(e as unknown as { songMix: import('../core/mix').SongMix }).songMix, animals: 0 }); joined(e, t); }).out;
    expect(gap(none, 2, 9)).toBeLessThan(gap(five.out, 2, 9) * .05);
  });
  it('are as loud as they are near: softly from one to the other, and never too much', () => {
    const plain = play(9, () => {}).out, size = (x: Float32Array, a: number, b: number) => { let s = 0; for (let i = a * SR; i < b * SR; i++) s += (x[i] - plain[i]) ** 2; return Math.sqrt(s / ((b - a) * SR)); };
    const at = (level: number) => play(9, (e, t) => { if (t === 1) for (let slot = 0; slot < 4; slot++) e.conduct({ kind: 'friend', slot, voice: VOICES[slot], pan: 0, level }); }).out, [none, far, one, near] = [0, .3, 1, 4].map(at);
    expect(size(none, 2, 9)).toBeLessThan(1e-4); expect(size(far, 2, 9) / size(one, 2, 9)).toBeCloseTo(.3, 1); expect(size(near, 2, 9) / size(one, 2, 9)).toBeGreaterThan(2.5); expect(near.reduce((m, v) => Math.max(m, Math.abs(v)), 0)).toBeLessThan(.98);
    // From near to far in the middle of a note: it goes softer, it does not jump.
    const away = play(9, (e, t) => { if (t === 1 || t === 5) for (let slot = 0; slot < 4; slot++) e.conduct({ kind: 'friend', slot, voice: VOICES[slot], pan: 0, level: t === 1 ? 3 : .2 }); }).out; let jump = 0; for (let i = Math.round(4.95 * SR); i < 5.3 * SR; i++) jump = Math.max(jump, Math.abs((away[i] - plain[i]) - (away[i - 1] - plain[i - 1]))); expect(jump).toBeLessThan(.05); expect(size(away, 7, 9)).toBeLessThan(size(away, 2, 4) * .35);
  });
});
