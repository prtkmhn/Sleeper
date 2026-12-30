import { describe, expect, it } from 'vitest';
import type { BedPiece } from './beds';
import { meet, overlap } from './beds';
import { lay, Weave, type Chapter } from './weave';
import { PARTED } from '../core/parted';
import { existsSync } from 'node:fs';

const take = (file: string, gain = 1): BedPiece => ({ file, start: 0, end: 40, gain, rate: 24000, beat: { bpm: 60, first: 4 }, notes: Array.from({ length: 20 }, () => [0, 4, 7]) });
const chapter = (id: string, many = 4): Chapter => ({ id, takes: ['bass', 'strings', 'piano', 'guitar'].map((p) => Array.from({ length: many }, (_, i) => take(`${id}-${p}-${i}`))) });
const seeded = (s = 1) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const whole = (p: BedPiece) => p.parts!.every(Boolean);

describe('a song woven from real parts', () => {
  it('plays for hours before a laying comes back, and never the same take twice running', () => {
    const w = new Weave([chapter('a'), chapter('b'), chapter('c')], seeded(7)), heard = new Set<string>();
    expect(w.layings).toBe(768);
    let before: BedPiece | undefined;
    // Two hours of rounds.
    for (let i = 0; i < 225; i++) {
      const p = w.next();
      expect(heard.has(p.file), p.file).toBe(false); heard.add(p.file);
      if (before) for (let k = 0; k < 4; k++) if (p.parts![k]) expect(p.parts![k]).not.toBe(before.parts![k]);
      before = p;
    }
  });
  it('with only two or three takes of a part, still plays everything it has before it plays one again', () => {
    for (let s = 1; s < 25; s++) {
      const w = new Weave([chapter('a', 3), chapter('b', 2), chapter('c', 2)], seeded(s)), heard = new Set<string>();
      for (let i = 0; i < 75; i++) { const p = w.next(); expect(heard.has(p.file), `${p.file} in round ${i}`).toBe(false); heard.add(p.file); }
    }
  });
  it('begins whole, and never lets more than one part rest, nor the same one twice', () => {
    const w = new Weave([chapter('a'), chapter('b')], seeded(3)); let before = -1, rests = 0;
    expect(whole(w.next())).toBe(true);
    for (let i = 0; i < 300; i++) {
      const p = w.next().parts!, silent = p.map((x, k) => x ? -1 : k).filter((k) => k >= 0);
      expect(silent.length).toBeLessThan(2);
      if (silent.length) { rests++; expect(silent[0]).not.toBe(before); }
      before = silent[0] ?? -1;
    }
    expect(rests).toBeGreaterThan(60); expect(rests).toBeLessThan(260);
  });
  it('changes chapter soon, and works with a single take of everything', () => {
    const w = new Weave([chapter('a'), chapter('b'), chapter('c')], seeded(5)); let run = 0, last = '';
    for (let i = 0; i < 200; i++) { const at = w.next().parts!.find(Boolean)!.file[0]; run = at === last ? run + 1 : 1; last = at; expect(run).toBeLessThan(3); }
    const one = new Weave([chapter('a', 1)], seeded(2)); for (let i = 0; i < 9; i++) expect(one.next().parts!.filter(Boolean).length).toBeGreaterThan(2);
  });
  it('keeps the clock: each round begins exactly one round after the last', () => {
    const w = new Weave([chapter('a'), chapter('b')], seeded(4)), a = w.next(), b = w.next();
    expect(overlap(a, b)).toBe(8); expect(meet(a, 100, b)).toBeCloseTo(132, 6);
  });
  it('lays each part in its own two channels, at its own level, and leaves a resting one empty', () => {
    const sound = (v: number, channels = 2) => ({ length: 3, sampleRate: 24000, numberOfChannels: channels, getChannelData: (c: number) => Float32Array.of(v + c, v + c, v + c) }) as unknown as AudioBuffer;
    const out: Float32Array[] = Array.from({ length: 8 }, () => new Float32Array(3)), made: number[] = [];
    lay([sound(1), null, sound(5, 1), sound(7)], [take('x', 2), null, take('y'), take('z', .5)], (channels, length, rate) => { made.push(channels, length, rate); return { getChannelData: (c: number) => out[c] } as unknown as AudioBuffer; });
    expect(made).toEqual([8, 3, 24000]);
    expect(out.map((c) => c[1])).toEqual([2, 4, 0, 0, 5, 5, 3.5, 4]);
  });
  it('has every file it names, and a list of notes for its whole length', () => {
    for (const p of PARTED) {
      expect(p.parts).toHaveLength(4); expect(p.song.chapters!.length).toBeGreaterThan(0);
      for (const c of p.song.chapters!) { expect(c.takes).toHaveLength(4); for (const t of c.takes.flat()) { expect(existsSync('public/beds/' + t.file), t.file).toBe(true); expect(t.notes).toHaveLength(t.end / 2); } }
    }
  });
});
