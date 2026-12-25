import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { BedFile } from '../audio/beds';
import { computeSoundParams } from '../core/context';
import { modeById } from '../core/modes';
import { STAGE_IDS } from '../core/stage';
import type { BedPlan } from './bed';
import { LullEngine } from './engine';
import { keys } from './score';
import { testBank } from './testbank';

const SR = 16000, N = 128, bank = testBank();
const songs = (JSON.parse(readFileSync(new URL('../../public/beds/beds.json', import.meta.url), 'utf8')) as BedFile).songs;
const cue = (id: string, k: number, at: number) => {
  const s = songs[id], p = s.pieces[k % s.pieces.length], zero = at - p.start;
  return { zero, from: at, to: zero + p.end, beat: p.beat ?? null, cuts: p.cuts, notes: p.notes.map((l) => l.map((n) => (keys[s.key] + n) % 12)) };
};
/** A steady low chord stands in for the recording: whatever jumps in what comes out was made by the change. */
const music = (t: number) => .09 * Math.sin(2 * Math.PI * 220 * t) + .05 * Math.sin(2 * Math.PI * 330 * t);

/** One evening in the engine: songs, pieces, animals that join, the end of the timer. `quiet`: only the recording, no water and no players. */
function evening(seconds: number, first: string, act: (e: LullEngine, t: number) => void) {
  const e = new LullEngine(SR, 5), out = new Float32Array(seconds * SR), r = new Float32Array(N), inp = new Float32Array(N), wrong: string[] = [];
  const mode = modeById(first);
  e.friends.begun = (slot, midi, t) => { if (!e.bed.fit(t).includes(midi % 12)) wrong.push(`${slot}: ${midi} at ${t.toFixed(1)}`); };
  e.setBank(bank); e.setMode(mode, computeSoundParams(mode, { hour: 23 })); e.setBed({ tempo: songs[first].tempo, wait: 0, cues: [cue(first, 0, 0)] }); e.conduct({ kind: 'carry', on: true }); e.play();
  for (let i = 0; i + N <= out.length; i += N) {
    const t = i / SR; for (let k = 0; k < N; k++) inp[k] = music(t + k / SR);
    e.bed.time = t; act(e, t); e.process(out.subarray(i, i + N), r, N, inp, inp);
  }
  return { e, out, wrong };
}
const at = (t: number, when: number) => t >= when && t < when + N / SR - 1e-9;
/** The largest bend between neighbouring samples (what a click is), against how loud it is around it. */
function click(x: Float32Array, a: number, b: number) {
  let worst = 0;
  const w = SR / 50;
  for (let i = Math.round(a * SR); i + w < b * SR; i += w) {
    let sum = 0, most = 0;
    for (let k = i; k < i + w; k++) { const d = x[k + 1] - 2 * x[k] + x[k - 1]; sum += x[k] * x[k]; most = Math.max(most, Math.abs(d)); }
    worst = Math.max(worst, most / (Math.sqrt(sum / w) + .004));
  }
  return worst;
}
const loud = (x: Float32Array, a: number, b: number) => { let s = 0; for (let i = a * SR | 0; i < b * SR; i++) s += x[i] * x[i]; return Math.sqrt(s / ((b - a) * SR)); };
const all = (e: LullEngine, on: boolean) => (['strings', 'clarinet', 'flute', 'piano', 'strings'] as const).forEach((voice, slot) => e.conduct({ kind: 'friend', slot, voice: on ? voice : null, pan: slot / 2 - 1 }));
const go = (e: LullEngine, id: string, plan: BedPlan) => { const mode = modeById(id); e.setMode(mode, computeSoundParams(mode, { hour: 23 })); e.setBed(plan); };

describe('changing the music while everything goes on', () => {
  it('from any song to any other: the recording neither jumps nor clicks', () => {
    // Without a change this is how sharp the steady chord itself is.
    const calm = click(evening(4, 'sleep', () => {}).out, 2, 4);
    STAGE_IDS.filter((id) => songs[id]).forEach((id, i, ids) => {
      const next = ids[(i * 7 + 5) % ids.length], { out } = evening(6, id, (e, t) => { if (at(t, 3)) go(e, next, { tempo: songs[next].tempo, wait: 0, cues: [cue(next, 1, 3)] }); });
      expect(click(out, 2.9, 6), `${id} to ${next}`).toBeLessThan(calm * 1.6 + .02);
      for (let s = 3; s < 5.8; s += .1) expect(Math.abs(20 * Math.log10(loud(out, s + .1, s + .2) / loud(out, s, s + .1))), `${id} to ${next} at ${s.toFixed(1)}`).toBeLessThan(1.5);
    });
  });

  it('keeps the animals with you in tune: song, piece and song again, and nothing hangs when the timer ends', () => {
    for (const [a, b] of [['ocean', 'focus'], ['sleep', 'move'], ['uplift', 'lullaby']] as const) {
      const { e, out, wrong } = evening(30, a, (g, t) => {
        if (at(t, 1)) all(g, true);
        // The next piece of the same song, then another song, whose first piece needs a while to come.
        if (at(t, 6)) g.setBed({ tempo: songs[a].tempo, wait: 0, cues: [{ ...cue(a, 0, 0), to: 14 }, cue(a, 1, 6)] });
        if (at(t, 12)) go(g, b, { tempo: songs[b].tempo, wait: 16, cues: [] });
        if (at(t, 13.5)) g.setBed({ tempo: songs[b].tempo, wait: 0, cues: [cue(b, 0, 13.5)] });
        if (at(t, 20)) g.pause();
      });
      expect(wrong, `${a} to ${b}`).toEqual([]);
      expect(loud(out, 19, 20), `${a} to ${b}`).toBeGreaterThan(.02);
      expect(e.isSilent, `${a} to ${b}`).toBe(true);
      expect(loud(out, 29, 30), `${a} to ${b}`).toBeLessThan(.0005);
      expect((e.telemetry.friends ?? []).every((v) => v < .01), `${a} to ${b}`).toBe(true);
    }
  });

  it('starts again after the timer with the same animals, and they leave without a trace', () => {
    const { e, out, wrong } = evening(30, 'relax', (g, t) => {
      if (at(t, 1)) all(g, true);
      if (at(t, 5)) g.pause();
      if (at(t, 15)) g.play();
      if (at(t, 20)) all(g, false);
    });
    expect(wrong).toEqual([]);
    expect(loud(out, 14, 15)).toBeLessThan(.0005);
    expect(loud(out, 18, 20)).toBeGreaterThan(.02);
    expect(e.friends.active).toBe(false);
  });
});
