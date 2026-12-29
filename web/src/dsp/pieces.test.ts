import { describe, expect, it } from 'vitest';
import { weighted } from '../../scripts/measure';
import { computeSoundParams } from '../core/context';
import { DEFAULT_MIX, natureFrom, natureTravel, type SongMix } from '../core/mix';
import { modeById } from '../core/modes';
import { oceanMode, worldSongs } from '../core/worlds';
import { heardAt } from '../ui/ride/heard-at';
import { animalsGain, noiseLevel } from './balance';
import { LullEngine } from './engine';
import { pieceGain, Pieces } from './pieces';
import { testBank } from './testbank';

const SR = 16000, TONES = [130, 330, 800, 2400];
const db = (x: number) => 20 * Math.log10(x + 1e-9);
/** Music with something in every register, the deep notes louder, as in the recordings. */
const song = (i: number) => TONES.reduce((s, hz, k) => s + [.09, .07, .05, .03][k] * Math.sin(2 * Math.PI * hz * i / SR) * (1 + .3 * Math.sin(i / SR * (1 + k))), 0);
function tone(x: Float32Array, hz: number, from: number) { let a = 0, b = 0; for (let i = from; i < x.length; i++) { a += x[i] * Math.sin(2 * Math.PI * hz * i / SR); b += x[i] * Math.cos(2 * Math.PI * hz * i / SR); } return db(2 * Math.hypot(a, b) / (x.length - from)); }
function cut(faders: number[], seconds = 8) {
  const p = new Pieces(SR), out = new Float32Array(seconds * SR), right = new Float32Array(seconds * SR);
  faders.forEach((v, k) => { p.faders[k] = v; });
  for (let i = 0; i < out.length; i++) { p.tick(song(i), -.5 * song(i)); out[i] = p.left; right[i] = p.right; }
  return { p, out, right };
}

describe('a song in four pieces', () => {
  it('is the very same song while nobody touches a slider, a moment later', () => {
    const { p, out, right } = cut([1, 1, 1, 1], 4); let worst = 0;
    for (let i = 2 * p.delay; i < out.length; i++) worst = Math.max(worst, Math.abs(out[i] - song(i - p.delay)), Math.abs(right[i] + .5 * song(i - p.delay)));
    expect(worst).toBeLessThan(1e-6); expect(p.delay / SR).toBeLessThan(.15);
  });
  it.each([0, 1, 2, 3])('gives animal %i one part of it, and only that one', (k) => {
    const whole = cut([1, 1, 1, 1]).out, off = cut([0, 1, 2, 3].map((i) => i === k ? 0 : 1)).out, alone = cut([0, 1, 2, 3].map((i) => i === k ? 1 : 0)).out;
    for (let t = 0; t < 4; t++) {
      const by = tone(off, TONES[t], 5 * SR) - tone(whole, TONES[t], 5 * SR), left = tone(alone, TONES[t], 5 * SR) - tone(whole, TONES[t], 5 * SR);
      if (t === k) { expect(by).toBeLessThan(-20); expect(Math.abs(left)).toBeLessThan(1); } else { expect(Math.abs(by)).toBeLessThan(1); expect(left).toBeLessThan(-20); }
    }
  });
  it('brings a part forward, lets the others make room, and never overshoots', () => {
    const whole = cut([1, 1, 1, 1]).out;
    for (let k = 0; k < 4; k++) {
      const up = cut([0, 1, 2, 3].map((i) => i === k ? 2 : 1)).out, by = TONES.map((hz) => tone(up, hz, 5 * SR) - tone(whole, hz, 5 * SR));
      expect(by[k]).toBeGreaterThan(4); by.forEach((v, t) => { if (t !== k) { expect(v).toBeLessThan(0); expect(v).toBeGreaterThan(-5); } });
      expect(up.reduce((m, x) => Math.max(m, Math.abs(x)), 0)).toBeLessThan(.55);
    }
  });
  it('asks for no room for a part that rests just then', () => {
    const p = new Pieces(SR), out = new Float32Array(16 * SR), high = (i: number) => .06 * Math.sin(2 * Math.PI * 800 * i / SR);
    p.faders[0] = 2; for (let i = 0; i < out.length; i++) { p.tick(i < 10 * SR ? song(i) : high(i), 0); out[i] = p.left; }
    let was = 0, is = 0; for (let i = 14 * SR; i < out.length; i++) { was += high(i) ** 2; is += out[i] ** 2; }
    expect(10 * Math.log10(is / was)).toBeGreaterThan(-.6);
  });
  it('gives every animal a real share, whatever the song is made of', () => {
    const { p } = cut([1, 1, 1, 1]); for (const s of p.share) expect(s).toBeGreaterThan(.05); expect(p.share.reduce((a, b) => a + b)).toBeCloseTo(1, 1);
  });
  it('moves without a click', () => {
    const p = new Pieces(SR); let last = 0, jump = 0, usual = 0;
    for (let i = 0; i < 6 * SR; i++) { if (i === 3 * SR) p.faders[0] = 0; if (i === 4 * SR) p.faders[0] = 2; p.tick(song(i), song(i)); const d = Math.abs(p.left - last); last = p.left; if (i > SR && i < 3 * SR) usual = Math.max(usual, d); if (i > 3 * SR) jump = Math.max(jump, d); }
    expect(jump).toBeLessThan(usual * 2);
  });
});

/** Loudness of what leaves the engine, after everything. */
function heard(id: string, levels: number[], mix: Partial<SongMix> = {}, alone?: number) {
  const e = new LullEngine(SR, 3), mode = oceanMode(modeById(id)), n = 160, seconds = 12, l = new Float32Array(n), r = new Float32Array(n), out = [new Float32Array(seconds * SR), new Float32Array(seconds * SR)], keys = ['bass', 'pad', 'bells', 'arp'];
  const live = mode.home !== undefined && mode.home !== id;
  e.setBank(testBank()); e.conduct({ kind: 'carry', on: true }); e.setBends(true); e.setMode(mode, computeSoundParams(mode, { hour: 14 }));
  e.setTrims({ sea: 0, ...Object.fromEntries(keys.map((k, i) => [k, alone === undefined ? levels[i] : +(i === alone)])), ...(alone !== undefined && { monitorPlayer: alone }) }, { ...DEFAULT_MIX, ambience: 0, ...mix });
  (['strings', 'clarinet', 'piano', 'flute'] as const).forEach((voice, slot) => e.conduct({ kind: 'friend', slot, voice, pan: 0, level: heardAt(.74, levels[slot]) }));
  if (!live) e.setBed({ cues: [{ zero: 0, from: 0, to: 99, notes: [[0, 4, 7]], beat: null }], tempo: 60, wait: 0 });
  e.play();
  for (let i = 0; i < out[0].length; i += n) { const bed = live ? undefined : Float32Array.from({ length: n }, (_, k) => song(i + k)); e.bed.time = i / SR; e.process(l, r, n, bed, bed); out[0].set(l, i); out[1].set(r, i); }
  let s = 0; for (const x of out) { const y = weighted(x, SR); for (let i = 5 * SR; i < y.length; i++) s += y[i] ** 2; } return 10 * Math.log10(s / (seconds - 5) / SR + 1e-12);
}
const pianoSong = worldSongs().flatMap((w) => w.songs).find((s) => oceanMode(modeById(s.id)).orchestra.melody === 'piano')!.id;

describe('the sliders, measured where the sound leaves', () => {
  it.each(['lullaby', pianoSong])('%s: an animal turned up never makes the song softer, and each can be heard alone', (id) => {
    const whole = heard(id, [1, 1, 1, 1]);
    for (let k = 0; k < 4; k++) {
      expect(heard(id, [0, 1, 2, 3].map((i) => i === k ? 2 : 1)), `up ${k}`).toBeGreaterThan(whole - .6);
      expect(heard(id, [1, 1, 1, 1], {}, k), `alone ${k}`).toBeGreaterThan(whole - 24);
    }
  }, 60_000);
  it('a live song is as loud with a mix that differs by a hair as with none: a kept mix comes along to every song', () => {
    expect(Math.abs(heard(pianoSong, [1, 1, 1, 1.02]) - heard(pianoSong, [1, 1, 1, 1]))).toBeLessThan(.5);
    expect(Math.abs(heard(pianoSong, [1, 1, 1.02, 1]) - heard(pianoSong, [1, 1, 1, 1]))).toBeLessThan(.5);
  }, 60_000);
  it('muting an animal whose written part hardly plays takes a piece of the live song once that is known, and otherwise only its instrument', () => {
    const faders = (share: number) => {
      const e = new LullEngine(SR, 3), mode = oceanMode(modeById(pianoSong)), l = new Float32Array(160), r = new Float32Array(160), bank = testBank();
      for (const z of bank.piano!) for (let i = 0; i < z.data.length; i++) z.data[i] *= share;
      e.setBank(bank); e.conduct({ kind: 'carry', on: true }); e.setBends(true); e.setMode(mode, computeSoundParams(mode, { hour: 14 }));
      e.setTrims({ bells: 0 }, DEFAULT_MIX); e.play(); const seen: number[] = [];
      for (let i = 0; i < 22 * SR; i += 160) { e.bed.time = i / SR; e.process(l, r, 160); if (i === 8 * SR || i + 160 >= 22 * SR) seen.push(e.bed.pieces.faders[2]); }
      return seen;
    };
    const [early, late] = faders(.05), real = faders(6);
    expect(early).toBe(1); expect(late).toBeLessThan(.05); expect(real).toEqual([1, 1]);
  }, 60_000);
  it('Animals, Nature and Noise do something all the way along', () => {
    for (let i = 1; i <= 20; i++) {
      const v = i / 20; expect(animalsGain(v * 2) / animalsGain(v * 2 - .1)).toBeGreaterThan(1.04); expect(noiseLevel(v)).toBeGreaterThan(noiseLevel(v - .05) * 1.05);
      expect(natureTravel(natureFrom(v))).toBeCloseTo(v, 6); expect(natureFrom(v)).toBeGreaterThan(natureFrom(v - .05));
    }
    expect(animalsGain(.5)).toBeCloseTo(.62, 6); expect(noiseLevel(1)).toBe(1); expect(animalsGain(0) + noiseLevel(0) + pieceGain(0)).toBe(0);
  });
  it('an animal is as loud as its slider says wherever it swims, also while it is still on its way', () => {
    for (const v of [.25, .5, 1, 1.5, 2]) expect(db(heardAt(1, v) / heardAt(0, v))).toBeLessThan(2);
    expect(heardAt(1, 0)).toBe(0); expect(heardAt(0, 2)).toBeGreaterThan(heardAt(1, 1)); expect(heardAt(0, 1)).toBeGreaterThan(heardAt(1, .5));
  });
});
