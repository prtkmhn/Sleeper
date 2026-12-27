import { describe, expect, it } from 'vitest';
import { lastNight, mayAsk, nightOf, noted, planFor, sayTime, suggest, tell, weekOf, type Answer, type Note } from './nights';

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();
const night = (d: number, song = 'sleep', answer?: Answer, timer = 45): Note => ({ night: nightOf(at(d, 22)), from: at(d, 22), until: at(d, 22, 45), minutes: 45, song, timer, snores: 0, covers: 0, answer });
const book = (notes: Note[], more = {}) => ({ notes, ask: true, asked: '', ...more });

describe('the note of a night', () => {
  it('is one for the whole night, also past midnight', () => {
    let n = noted([], { at: at(20, 23), minutes: 30, song: 'sleep', timer: 45 });
    n = noted(n, { at: at(21, 3), minutes: 20, song: 'lullaby', timer: 0, snores: 4, covers: 1 });
    expect(n).toHaveLength(1); expect(n[0]).toMatchObject({ from: at(20, 22, 30), until: at(21, 3), minutes: 50, song: 'lullaby', covers: 1, snores: 4 });
    expect(noted(n, { at: at(21, 23), minutes: 5, song: 'sleep', timer: 0 })).toHaveLength(2);
  });
  it('leaves the day and work in the evening out, and keeps a month', () => {
    expect(noted([], { at: at(20, 15), minutes: 30, song: 'sleep', timer: 0 })).toEqual([]);
    expect(noted([], { at: at(20, 23), minutes: 30, song: 'focus', timer: 0 })).toEqual([]);
    let n: Note[] = []; for (let d = 1; d < 60; d++) n = noted(n, { at: at(d, 23), minutes: 9, song: 'sleep', timer: 0 });
    expect(n).toHaveLength(30);
  });
});

describe('the morning', () => {
  it('asks after a night with Lull', () => { expect(mayAsk(book([night(20)]), at(21, 7))).toBe(true); expect(lastNight([night(20)], at(21, 7))?.song).toBe('sleep'); });
  it('never asks at night, in the afternoon, twice a day, or when it was told not to', () => {
    for (const h of [0, 3, 4.5, 12, 15, 22]) expect(mayAsk(book([night(20)]), at(21, 0) + h * 3600e3), `${h}`).toBe(false);
    expect(mayAsk(book([night(20)], { asked: '2026-12-21' }), at(21, 7))).toBe(false);
    expect(mayAsk(book([night(20)], { ask: false }), at(21, 7))).toBe(false);
    expect(mayAsk(book([night(20, 'sleep', 1)]), at(21, 7))).toBe(false);
  });
  it('does not ask without a night, days later, after a moment, or who has just gone to bed', () => {
    expect(mayAsk(book([]), at(21, 7))).toBe(false); expect(mayAsk(book([night(20)]), at(22, 7))).toBe(false);
    expect(mayAsk(book([{ ...night(20), minutes: 2 }]), at(21, 7))).toBe(false);
    expect(mayAsk(book([{ ...night(20), from: at(21, 4), until: at(21, 4, 50) }]), at(21, 5, 30))).toBe(false);
    // Music that played all night is a night too.
    expect(mayAsk(book([{ ...night(20), until: at(21, 5) }]), at(21, 6))).toBe(true);
  });
  it('tells the night in one line', () => {
    const n = night(20), c = () => '11:40';
    expect(tell(n, null, c)).toBe('Sleep played until 11:40.');
    expect(tell({ ...n, snores: 9, covers: 2 }, null, c)).toBe('Sleep played until 11:40 and covered snoring twice.');
    expect(tell(n, { asleep: 432, deep: 0, rem: 0 }, c)).toBe('Sleep played until 11:40. You slept 7 hours and 10 minutes.');
    expect(sayTime(60)).toBe('1 hour'); expect(sayTime(45)).toBe('45 minutes');
  });
});

describe('the week', () => it('has the last seven nights, the latest first', () => {
  const all = Array.from({ length: 12 }, (_, i) => night(i + 1)); all[11].minutes = 2;
  expect(weekOf(all, at(12, 23)).map((n) => n.night.slice(-2))).toEqual(['11', '10', '09', '08', '07', '06']);
}));

describe('tonight', () => {
  it('begins with Sleep', () => expect(suggest([])).toEqual({ song: 'sleep', minutes: 45 }));
  it('takes what you slept well with, and leaves what you did not', () => {
    expect(suggest([night(1, 'rain', 1, 60)])).toEqual({ song: 'rain', minutes: 60 });
    expect(suggest([night(1, 'sleep', -1)]).song).toBe('lullaby');
    expect(suggest([night(1, 'rain', 1), night(2, 'rain', -1), night(3, 'rain', -1), night(4, 'ocean', 1)]).song).toBe('ocean');
  });
  it('stays longer after a bad night, but not for ever', () => {
    expect(suggest([night(1, 'sleep', -1, 45)]).minutes).toBe(60); expect(suggest([night(1, 'sleep', -1, 480)]).minutes).toBe(120);
  });
  it('is ready that evening only', () => {
    const p = { song: 'rain', minutes: 60, night: '2026-12-21' };
    expect(planFor(p, at(21, 21))).toEqual({ song: 'rain', minutes: 60 }); expect(planFor(p, at(22, 1))).toEqual({ song: 'rain', minutes: 60 });
    expect(planFor(p, at(21, 9))).toBeNull(); expect(planFor(p, at(22, 21))).toBeNull(); expect(planFor(null, at(21, 21))).toBeNull();
  });
});
