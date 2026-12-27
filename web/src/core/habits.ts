// What Lull learns about you, on this device only: what you hear at which time of day and where in the ocean, what you
// leave after a moment, and how the nights after a song were. A few numbers for each song, older ones fading. From them
// and from the hour, the weather and your body comes one song to begin with, and the reason in plain words.
import { STAGES, stageFor } from './stage';
import { smartPick, type Pick, type PickInputs } from './smartpick';

/** Night, morning, day, evening. */
export type Part = 0 | 1 | 2 | 3;
export const partOf = (hour: number): Part => { const h = ((hour % 24) + 24) % 24; return h >= 22 || h < 5 ? 0 : h < 11 ? 1 : h < 17 ? 2 : 3; };
export interface Heard {
  /** Minutes in each part of the day. */
  at: [number, number, number, number];
  /** How often you left it within a moment, 0..5. */
  left: number;
  /** Nights after it: rough down, rested up, -3..3. */
  rest: number;
  /** When it was heard last. */
  when: number;
}
export interface Habits {
  songs: Record<string, Heard>;
  /** Minutes of songs you chose yourself in the place of another one. */
  places: Record<string, Record<string, number>>;
  /** What it suggested last, the newest first. */
  last: string[];
}
export const NO_HABITS: Habits = { songs: {}, places: {}, last: [] };

const DAY = 864e5, HALF = 21, MOST = 60, SOON = 1, KEEP = 3;
/** A run of a song is over. `left`: you wanted another one. `swam`: you came into another place, which says little. */
export interface Run { id: string; at: number; hour: number; minutes: number; how: 'left' | 'swam' | 'ended'; place?: string | null }
const faded = (h: Heard, now: number): Heard => { const k = .5 ** (Math.max(0, now - h.when) / DAY / HALF); return { ...h, at: h.at.map((m) => m * k) as Heard['at'], left: h.left * k, rest: h.rest * k }; };
export function remember(h: Habits, run: Run): Habits {
  const { id, at, minutes, how, place } = run, quick = how === 'left' && minutes < SOON;
  if (!quick && minutes < KEEP) return h;
  const old = h.songs[id] ? faded(h.songs[id], at) : { at: [0, 0, 0, 0] as Heard['at'], left: 0, rest: 0, when: at };
  const now: Heard = { ...old, at: [...old.at] as Heard['at'], when: at };
  if (quick) now.left = Math.min(5, now.left + 1);
  else { now.at[partOf(run.hour)] += Math.min(90, minutes); if (minutes >= 10) now.left = Math.max(0, now.left - 1); }
  // The sixty heard last are enough to know somebody.
  const songs = Object.fromEntries(Object.entries({ ...h.songs, [id]: now }).sort((a, b) => b[1].when - a[1].when).slice(0, MOST)), places = { ...h.places };
  if (place && place !== id && !quick) places[place] = Object.fromEntries(Object.entries({ ...places[place], [id]: Math.min(600, (places[place]?.[id] ?? 0) + minutes) }).sort((a, b) => b[1] - a[1]).slice(0, 4));
  return { ...h, songs, places };
}
/** The morning after: -1 rough, 0 okay, 1 rested. */
export function slept(h: Habits, id: string, rating: number): Habits {
  const old = h.songs[id];
  return old && rating ? { ...h, songs: { ...h.songs, [id]: { ...old, rest: Math.max(-3, Math.min(3, old.rest + rating)) } } } : h;
}
export const suggested = (h: Habits, id: string): Habits => ({ ...h, last: [id, ...h.last].slice(0, 5) });

/** Songs that put you to sleep, and songs that would wake you. */
export const SLEEPY: readonly string[] = ['sleep', 'hibernation', 'lullaby'];
const AWAKE = ['wake', 'move', 'skipping', 'uplift', 'focus', 'deeperfocus'];
/** Sleep songs come from eight in the evening until five, lively ones never at night. */
const fits = (id: string, hour: number, body: boolean) => { const h = ((hour % 24) + 24) % 24, late = h >= 20 || h < 5; return SLEEPY.includes(id) ? late : body || !AWAKE.includes(id) || h >= 5 && h < 21; };

/** `pieces`: more of its recordings loved than sent away, -1..1. */
export interface Wants { loved(id: string): boolean; never(id: string): boolean; pieces?(id: string): number }
export interface Suggestion { id: string; name: string; why: string }
const WHEN = ['at night', 'in the morning', 'during the day', 'in the evening'];
interface Scored { score: number; why?: string }
/** How much you want this one now, apart from the hour itself: never more than 2.5 either way. */
export function liking(h: Habits, id: string, hour: number, now: number, wants: Wants): Scored {
  const s = h.songs[id] && faded(h.songs[id], now), part = partOf(hour), here = s ? s.at[part] : 0, all = s ? s.at.reduce((a, b) => a + b, 0) : 0;
  const often = Math.min(1.6, here / 60), says: [number, string][] = [
    [often, part === 0 && SLEEPY.includes(id) ? 'You often fall asleep to this' : `You often hear this ${WHEN[part]}`],
    [(wants.loved(id) ? 1.1 : 0) + .5 * (wants.pieces?.(id) ?? 0), 'You love this one'],
    [part === 0 && s ? Math.max(0, s.rest) * .35 : 0, 'You slept well after this'],
  ];
  const best = says.reduce((a, b) => b[0] > a[0] ? b : a), sum = says.reduce((a, [v]) => a + v, 0) + Math.min(.4, all / 600) - (s ? s.left * .55 + Math.max(0, -s.rest) * .35 : 0);
  return { score: Math.max(-2.5, Math.min(2.5, sum)), why: best[0] >= .5 ? best[1] : undefined };
}

/** One song for this minute, and why. It never plays one you do not want, and it never holds on to one song for ever. */
export function suggest(songs: readonly string[], h: Habits, inp: PickInputs, now: number, wants: Wants, nameOf = (id: string) => stageFor(id)?.name ?? id): Suggestion {
  const day: Pick = smartPick(inp), body = (inp.cadence ?? 0) >= 90 || day.mode === 'recovery' && inp.heartRate !== undefined;
  const list = songs.filter((id) => !wants.never(id)), able = list.filter((id) => fits(id, inp.hour, body)), from = able.length ? able : list.length ? list : [day.mode];
  let best = from[0], top = -Infinity, why = '';
  for (const id of from) {
    const like = liking(h, id, inp.hour, now, wants), again = h.last.filter((x) => x === id).length;
    // What the body says now comes before any habit.
    const score = (id === day.mode ? body ? 6 : 1.5 : kinOf(day.mode).includes(id) ? .5 : 0) + like.score - [0, .3, .9, 2, 3.5, 5][again];
    if (score > top + 1e-9) { top = score; best = id; why = id === day.mode && body ? day.why : like.why ?? (id === day.mode ? day.why : `${day.why}, and something new`); }
  }
  return { id: best, name: nameOf(best), why };
}

// ---- which songs go well after which
const NOTES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, Bb: 10 };
const SCALES: Record<string, number[]> = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], 'major pentatonic': [0, 2, 4, 7, 9], 'minor pentatonic': [0, 3, 5, 7, 10], dorian: [0, 2, 3, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10] };
const notesOf = (id: string) => { const { key, scale } = stageFor(id)!; return (SCALES[scale] ?? SCALES['major pentatonic']).map((n) => (n + (NOTES[key] ?? 0)) % 12); };
/** How far two songs are from each other: the notes they do not share, their pace, and whether one is for sleeping. */
export function apart(a: string, b: string): number {
  const x = notesOf(a), y = notesOf(b), shared = x.filter((n) => y.includes(n)).length / Math.min(x.length, y.length);
  return 1 - shared + 1.2 * Math.abs(Math.log2(stageFor(a)!.tempo.start / stageFor(b)!.tempo.start)) + (SLEEPY.includes(a) !== SLEEPY.includes(b) ? .5 : 0);
}
const kin = new Map<string, string[]>();
/** The three songs nearest to this one. */
export function kinOf(id: string): string[] {
  if (!stageFor(id)) return [];
  let near = kin.get(id);
  if (!near) kin.set(id, near = [...Object.keys(STAGES), 'ice', 'fire'].filter((x) => x !== id).sort((a, b) => apart(id, a) - apart(id, b)).slice(0, 3));
  return near;
}
/** The songs of a place: its own first, then the one you like to hear there, then the ones nearest to its own. */
export function songsAt(place: string, h: Habits, never: (id: string) => boolean): string[] {
  const mine = Object.entries(h.places[place] ?? {}).filter(([id, m]) => m >= 20 && stageFor(id)).map(([id]) => id).slice(0, 1);
  return [...new Set([place, ...mine, ...kinOf(place)])].filter((id) => !never(id)).slice(0, 4);
}

/** What comes after this song: one of this place first, then on around the ocean. Every song once before one comes again. `trail`: what was here already, the newest last. */
export function nextOf(now: string, place: string, trail: readonly string[], songs: readonly string[], h: Habits, hour: number, at: number, wants: Wants): string {
  const all = songs.filter((id) => id !== now && !wants.never(id)); if (!all.length) return now;
  const been = new Set(trail.slice(-(all.length - 1))), left = all.filter((id) => !been.has(id)), from = left.length ? left : all, home = songsAt(place, h, wants.never), start = Math.max(0, songs.indexOf(now));
  const cost = (id: string) => { const steps = (songs.indexOf(id) - start + songs.length) % songs.length; return steps - (home.includes(id) ? 7 : 0) - 1.6 * liking(h, id, hour, at, wants).score + (fits(id, hour, false) ? 0 : 9) + (stageFor(now) ? 1.5 * apart(now, id) : 0); };
  return from.reduce((a, b) => cost(b) < cost(a) ? b : a);
}
