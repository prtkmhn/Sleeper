import { describe, expect, it } from 'vitest';
import { apart, kinOf, liking, nextOf, NO_HABITS, remember, SLEEPY, slept, songsAt, suggest, suggested, type Habits, type Wants } from './habits';
import { OCEAN_SONGS } from './stage';

const DAY = 864e5, T0 = Date.UTC(2026, 0, 5), at = (day: number, hour: number) => T0 + day * DAY + hour * 36e5;
const wants = (loved: string[] = [], never: string[] = []): Wants => ({ loved: (id) => loved.includes(id), never: (id) => never.includes(id) });
/** Mornings with Focus, evenings by the Forest Rain, nights with Deep Rest, and Playful left at once every day. */
function week(): Habits {
  let h = NO_HABITS;
  for (let day = 0; day < 7; day++) {
    h = remember(h, { id: 'focus', at: at(day, 9), hour: 9, minutes: 50, how: 'ended' });
    h = remember(h, { id: 'skipping', at: at(day, 15), hour: 15, minutes: .4, how: 'left' });
    h = remember(h, { id: 'rain', at: at(day, 19), hour: 19, minutes: 40, how: 'ended', place: 'ocean' });
    h = remember(h, { id: 'hibernation', at: at(day, 23), hour: 23, minutes: 45, how: 'ended' });
    h = slept(h, 'hibernation', 1);
  }
  return h;
}
const pick = (h: Habits, day: number, hour: number, w = wants(), more = {}) => suggest(OCEAN_SONGS, h, { hour, daylight: hour >= 7 && hour < 19 ? 1 : 0, ...more }, at(day, hour), w);

describe('what Lull learns in a week', () => {
  const h = week();
  it('brings what you hear at that time of the day, and says why', () => {
    expect(pick(h, 7, 9)).toMatchObject({ id: 'focus', why: 'You often hear this in the morning' });
    expect(pick(h, 7, 19)).toMatchObject({ id: 'rain', why: 'You often hear this in the evening' });
    expect(pick(h, 7, 23)).toMatchObject({ id: 'hibernation', why: 'You often fall asleep to this' });
  });
  it('is a different song before it has learned, with the reason of the day', () => {
    const first = pick(NO_HABITS, 0, 23);
    expect(SLEEPY).toContain(first.id); expect(first.why.length).toBeGreaterThan(5);
  });
  it('never brings one you never want, also not when everything speaks for it', () => {
    for (let hour = 0; hour < 24; hour++) expect(['hibernation', 'rain', 'focus']).not.toContain(pick(h, 7, hour, wants(['rain'], ['hibernation', 'rain', 'focus'])).id);
    // Somebody who wants none of them still hears the song of the hour.
    expect(OCEAN_SONGS).toContain(pick(h, 7, 9, wants([], [...OCEAN_SONGS])).id);
  });
  it('brings songs for sleeping only when it is late', () => {
    const loves = wants([...SLEEPY]);
    for (let hour = 5; hour < 20; hour++) expect(SLEEPY).not.toContain(pick(h, 7, hour, loves).id);
  });
  it('does not hold on to one song: in ten evenings there are others too', () => {
    let q = h; const got: string[] = [];
    for (let day = 7; day < 17; day++) { const s = pick(q, day, 23); got.push(s.id); q = suggested(q, s.id); }
    const most = Math.max(...got.map((id) => got.filter((x) => x === id).length));
    expect(new Set(got).size).toBeGreaterThanOrEqual(2); expect(most).toBeLessThanOrEqual(7);
  });
  it('lets go of what you leave after a moment, and forgets with time', () => {
    expect(h.songs.skipping.left).toBeGreaterThan(3);
    expect(pick(h, 7, 15, wants(['skipping'])).id).not.toBe('skipping');
    expect(pick(h, 200, 9).why).not.toContain('often');
  });
  it('counts what you said about its recordings', () => {
    const with_ = (n: number): Wants => ({ ...wants(), pieces: (id) => id === 'ocean' ? n : 0 }), score = (n: number) => liking(NO_HABITS, 'ocean', 14, T0, with_(n)).score;
    expect(score(1)).toBeGreaterThan(score(0)); expect(score(-1)).toBeLessThan(score(0));
  });
  it('listens to your body first', () => { expect(pick(h, 7, 19, wants(), { cadence: 150 }).id).toBe('move'); });
  it('stays small', () => {
    let q = h;
    for (let i = 0; i < 300; i++) q = remember(q, { id: 'song-' + i, at: at(8, 0) + i, hour: 3, minutes: 30, how: 'ended', place: 'ocean' });
    expect(Object.keys(q.songs)).toHaveLength(60); expect(Object.keys(q.places.ocean).length).toBeLessThanOrEqual(4);
    expect(JSON.stringify(q).length).toBeLessThan(12_000);
  });
  it('a song you swam out of was not refused', () => expect(remember(NO_HABITS, { id: 'ocean', at: T0, hour: 12, minutes: .2, how: 'swam' })).toBe(NO_HABITS));
});

describe('the songs of a place and the next one', () => {
  const none = wants();
  it('every place has its own song and three near it', () => {
    for (const id of OCEAN_SONGS) {
      const near = kinOf(id), rest = OCEAN_SONGS.filter((x) => x !== id && !near.includes(x));
      expect(songsAt(id, NO_HABITS, none.never)).toEqual([id, ...near]); expect(near).toHaveLength(3);
      expect(Math.max(...near.map((x) => apart(id, x)))).toBeLessThanOrEqual(Math.min(...rest.map((x) => apart(id, x))) + 1e-9);
    }
  });
  it('remembers the song you like to hear in a place', () => expect(songsAt('ocean', week(), none.never)[1]).toBe('rain'));
  it('goes once through all of them, a near one first, and never through a "never"', () => {
    for (const never of [[], ['wake', 'ice', 'sleep']]) for (const hour of [9, 23]) for (const from of ['focus', 'fire', 'ocean']) {
      const able = OCEAN_SONGS.filter((id) => !never.includes(id)), trail: string[] = []; let now = from;
      for (let i = 0; i < able.length - 1; i++) { const next = nextOf(now, now, trail, OCEAN_SONGS, NO_HABITS, hour, T0, wants([], never)); trail.push(now); now = next; }
      expect(new Set([...trail, now]).size).toBe(able.length); expect(never).not.toContain(now);
    }
    expect(kinOf('ocean')).toContain(nextOf('ocean', 'ocean', [], OCEAN_SONGS, NO_HABITS, 14, T0, none));
  });
  it('has nowhere to go when nothing else is wanted', () => expect(nextOf('rain', 'rain', [], OCEAN_SONGS, NO_HABITS, 9, T0, wants([], OCEAN_SONGS.filter((x) => x !== 'rain')))).toBe('rain'));
});
