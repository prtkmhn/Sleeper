import { describe, expect, it } from 'vitest';
import { STAGE_IDS, stageFor } from '../core/stage';
import { playerOf } from './animal-cards';
import { scoreFor } from './score';
import { CHAPTER, hasTune, rowOf, tunesFor, vary, type Tune } from './song-sheet';

const parts = STAGE_IDS.flatMap(id => { const stage = stageFor(id)!; return scoreFor(stage).order.map(part => ({ id, stage, part, card: playerOf(stage, part).card })); });
const mean = (t: Tune[]) => { const n = t.flatMap(h => h.notes); return n.reduce((s, x) => s + x.midi, 0) / n.length; };
const pace = (t: Tune[]) => t.reduce((s, h) => s + h.notes.length, 0) / t.reduce((s, h) => s + h.length, 0);
const shape = (t: Tune[]) => t.map(h => h.notes.map(n => `${n.at}:${n.length}:${n.midi - h.notes[0].midi}`).join(' ')).join('|');

describe('the written tunes', () => {
  it('gives every part of every song three tunes, in key and in range', () => {
    for (const { id, stage, part, card } of parts) {
      expect(hasTune(stage, part), `${id} ${part}`).toBe(true);
      const { root, scale } = scoreFor(stage), tunes = tunesFor(stage, part, card);
      for (const sung of Object.values(tunes)) for (let n = 0; n < 40; n++) for (const note of vary(sung, n, 5).notes) {
        expect(scale, `${id} ${part}`).toContain((note.midi - root + 120) % 12);
        expect(note.midi).toBeGreaterThanOrEqual(31);
        expect(note.midi).toBeLessThanOrEqual(id === 'sleep' ? 62 : 76);
      }
    }
  });
  it('never gives two animals the same tune, in one song or in another', () => {
    const all = parts.filter(p => p.part !== 'pulse').flatMap(({ stage, part, card }) => Object.values(tunesFor(stage, part, card)).map(s => shape(s.halves)));
    expect(new Set(all).size).toBe(all.length);
  });
  it('makes high higher and quicker than the middle, and low deeper and slower', () => {
    for (const { id, stage, part, card } of parts) {
      const { high, middle, low } = tunesFor(stage, part, card), name = `${id} ${part}`;
      if (card.voice !== 'brush') {
        expect(mean(high.halves) - mean(middle.halves), name).toBeGreaterThan(2.5);
        expect(mean(middle.halves) - mean(low.halves), name).toBeGreaterThan(2.5);
      }
      expect.soft(pace(high.halves), name).toBeGreaterThanOrEqual(pace(middle.halves));
      expect.soft(pace(middle.halves), name).toBeGreaterThan(pace(low.halves));
    }
  });
  it('keeps changing: sixty turns have many different forms and the first two are as written', () => {
    for (const { stage, part, card } of parts) {
      const { middle } = tunesFor(stage, part, card);
      expect(vary(middle, 0, 9)).toBe(middle.halves[0]);
      expect(vary(middle, 1, 9)).toBe(middle.halves[1]);
      expect(new Set(Array.from({ length: 60 }, (_, n) => shape([vary(middle, n, 9)]))).size).toBeGreaterThan(8);
    }
  });
  it('changes who sings where every few minutes, and starts as written', () => {
    expect(rowOf('bells', true, 0)).toBe('middle');
    const band = (c: number) => ['bells', 'pad', 'arp'].map((p, i) => rowOf(p as 'bells', !i, c * CHAPTER)).join();
    expect(new Set(Array.from({ length: 20 }, (_, c) => band(c))).size).toBeGreaterThanOrEqual(12);
  });
});
