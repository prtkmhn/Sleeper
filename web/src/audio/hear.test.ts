import { expect, it } from 'vitest';
import { GUESTS, GUEST_SONGS, guestSongs } from '../core/guests';
import { arrangement } from '../core/mix';
import { modeById } from '../core/modes';
import { OCEAN_SONGS, stageFor } from '../core/stage';
import { oceanMode, worldSongs } from '../core/worlds';
import { hear } from './hear';

const SR = 24000;
/** Two chords, eight seconds each in turn, with silence before and after. */
const tune = (seconds: number, level = .1, lead = 0) => {
  const x = new Float32Array(Math.round(seconds * SR));
  for (let i = Math.round(lead * SR); i < x.length - lead * SR; i++) { const t = i / SR, chord = t % 16 < 8 ? [60, 64, 67] : [57, 60, 65]; for (const m of chord) x[i] += level * Math.sin(2 * Math.PI * 440 * 2 ** ((m - 69) / 12) * t); }
  return x;
};

it('hears which notes sound when, and how loud it is', () => {
  const x = tune(48), p = hear([x, x], SR);
  expect(p.notes).toHaveLength(24);
  expect([...p.notes[1]].sort((a, b) => a - b)).toEqual([0, 4, 7]); expect([...p.notes[5]].sort((a, b) => a - b)).toEqual([0, 5, 9]);
  const soft = hear([tune(48, .05), tune(48, .05)], SR); expect(soft.gain! / p.gain!).toBeCloseTo(2, 1);
});
it('leaves out the silence before and after', () => {
  const x = tune(60, .1, 6), p = hear([x], SR);
  expect(p.start).toBeGreaterThan(5.6); expect(p.start).toBeLessThan(6.1); expect(p.end).toBeGreaterThan(36); expect(p.end).toBeLessThan(54.7);
});
it('ends a piece with a beat where the beat of its beginning falls in again', () => {
  // 97 beats a minute: the clip is cut off somewhere in a bar.
  const x = tune(45, .02), beat = 60 / 97; let n = 1;
  for (let k = 0; k * beat < 44.8; k++) for (let i = 0; i < SR * .06; i++) { n = Math.imul(n, 1664525) + 1013904223 >>> 0; const at = Math.round((.31 + k * beat) * SR) + i; if (at < x.length) x[at] += (k % 4 ? .1 : .35) * (n / 2 ** 31 - 1) * Math.exp(-i / SR / .015); }
  const p = hear([x], SR), bars = (p.end - 10 - p.start) / (beat * 4); expect(Math.abs(bars - Math.round(bars)) * beat * 4).toBeLessThan(.012); expect(p.end - p.start).toBeGreaterThanOrEqual(30);
});
it('says in plain words what cannot be a song', () => {
  expect(() => hear([tune(12)], SR)).toThrow('too short'); expect(() => hear([new Float32Array(SR * 40)], SR)).toThrow('hardly any sound');
});
it('knows every guest by name, in the water of a real place, as a recording and as nobody else', () => {
  expect(GUESTS).toHaveLength(19); expect(guestSongs().flatMap((w) => w.songs)).toHaveLength(19);
  const others = new Set([...OCEAN_SONGS, ...worldSongs().flatMap((w) => w.songs.map((s) => s.id))]);
  for (const g of GUESTS) {
    const mode = oceanMode(modeById(g.id)); expect(others.has(g.id)).toBe(false); expect([mode.id, mode.name, mode.home, mode.recorded]).toEqual([g.id, g.name, g.home, true]);
    expect(stageFor(g.home)).toBeTruthy(); expect(arrangement(g.id)?.id).toBe(g.home);
    const [p] = GUEST_SONGS[g.id].pieces; expect(p.end - p.start).toBeGreaterThan(30); expect(p.notes.every((n) => n.length > 0)).toBe(true);
  }
});
