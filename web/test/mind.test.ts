import { describe, expect, it } from 'vitest';
import { newMind, think } from '../src/world/parts/mind';

const seq = (xs: number[]) => { let i = 0; return () => xs[i++ % xs.length]; };

describe('mind', () => {
  it('gets tired, rests, then wanders again', () => {
    const m = newMind(seq([0.5]));
    const r = seq([0.9]);
    let rested = false;
    for (let s = 0; s < 600; s++) {
      think(m, 1, r, 1.5);
      if (m.mood === 'rest') rested = true;
      if (rested && m.mood !== 'rest') break;
    }
    expect(rested).toBe(true);
    expect(m.mood).not.toBe('rest');
    expect(m.energy).toBeGreaterThanOrEqual(0.9);
  });

  it('comes to look sometimes, and never stays curious twice in a row', () => {
    const m = newMind(seq([0]));
    const moods: string[] = [];
    const r = seq([0.1, 0.7, 0.3]);
    for (let s = 0; s < 400; s++) if (think(m, 1, r)) moods.push(m.mood);
    expect(moods).toContain('curious');
    for (let i = 1; i < moods.length; i++) expect(moods[i] === 'curious' && moods[i - 1] === 'curious').toBe(false);
  });
});
