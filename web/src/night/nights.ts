// What Lull remembers of your nights: when it played, which song, how often it covered snoring, and what you said in the morning.
// It lies only on this device. The rest are plain rules: when the morning may ask, what it tells, and what it suggests for tonight.
import { useSyncExternalStore } from 'react';
import { modeById } from '../core/modes';
import { createStore, settings } from '../state/store';
import { rateNight, SLEEPY } from '../state/session';
import type { Slept } from './bridge';

/** Well, So so, Badly. */
export type Answer = 1 | 0 | -1;
export interface Note {
  /** The evening it began, as 2026-12-26: a night has one note, however often you start again. */ night: string;
  from: number; until: number; /** Minutes the music played. */ minutes: number;
  /** The song that played last, and the minutes its timer was set to. 0: no end. */ song: string; timer: number;
  /** How often snoring was heard, and how often noise came up over it. */ snores: number; covers: number;
  answer?: Answer;
}
export interface Plan { song: string; minutes: number }
interface NightBook {
  notes: Note[];
  /** The morning may ask how you slept, and the day it last did. */ ask: boolean; asked: string;
  /** What you chose for tonight, and for which night. */ plan: Plan & { night: string } | null;
  /** The switches of rows.tsx. */ snore: boolean; head: boolean; stay: boolean;
  /** Which songs are to be kept on this device. */ keep: 'none' | 'loved' | 'all';
}
export const book = createStore<NightBook>('lull.nights', { notes: [], ask: true, asked: '', plan: null, snore: false, head: false, stay: true, keep: 'none' });
export const useBook = (): NightBook => useSyncExternalStore(book.subscribe, book.get, book.get);

const HOUR = 3600e3, two = (n: number) => String(n).padStart(2, '0');
const day = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
/** The night a moment belongs to: until noon it is still the one that began yesterday. */
export const nightOf = (t: number) => day(t - 12 * HOUR);
const hourOf = (t: number) => { const d = new Date(t); return d.getHours() + d.getMinutes() / 60; };
/** From eight in the evening until five. */
const late = (t: number) => { const h = hourOf(t); return h >= 20 || h < 5; };
/** Songs to be awake with. Somebody who works late with them has not gone to bed. */
const AWAKE = new Set(['focus', 'deeperfocus', 'study', 'uplift', 'move', 'wake', 'skipping']);

export interface Played { at: number; minutes: number; song: string; timer: number; snores?: number; covers?: number }
/** Writes down that music has been playing in the night. The last month is kept. */
export function noted(notes: Note[], p: Played): Note[] {
  if (!late(p.at) || AWAKE.has(p.song)) return notes;
  const night = nightOf(p.at), last = notes.at(-1), same = last?.night === night ? last : undefined;
  const now: Note = { ...same, night, from: same?.from ?? p.at - p.minutes * 60e3, until: p.at, minutes: (same?.minutes ?? 0) + p.minutes, song: p.song, timer: p.timer, snores: (same?.snores ?? 0) + (p.snores ?? 0), covers: (same?.covers ?? 0) + (p.covers ?? 0) };
  return [...(same ? notes.slice(0, -1) : notes), now].slice(-30);
}
/** Last night, if there was one with Lull. */
export const lastNight = (notes: Note[], now: number): Note | undefined => { const n = notes.at(-1); return n?.night === nightOf(now) && n.minutes >= 5 ? n : undefined; };

/** Once in a morning, after a night with Lull. Who only woke up for a moment, or has just gone to bed, is not asked. */
export function mayAsk(b: Pick<NightBook, 'notes' | 'ask' | 'asked'>, now: number): boolean {
  const h = hourOf(now), n = lastNight(b.notes, now);
  return b.ask && h >= 5 && h < 12 && !!n && n.answer === undefined && b.asked !== day(now) && (now - n.until > 2.5 * HOUR || now - n.from > 5 * HOUR);
}
export const asked = (now = Date.now()): void => book.set({ asked: day(now) });

/** Your word in the morning. It teaches the music (state/session.ts) and stays in the note of that night. */
export function rememberNight(answer: Answer, now = Date.now()): void {
  const { notes } = book.get(), n = lastNight(notes, now); if (!n) return;
  // The sleep songs learn from a night, once. A second thought only changes the note.
  if (n.answer === undefined && SLEEPY.has(n.song)) { if (!settings.get().lastSleep) settings.set({ lastSleep: { at: n.until, minutes: n.minutes } }); rateNight(answer); }
  book.set({ notes: [...notes.slice(0, -1), { ...n, answer }] });
}

/** Songs that suit a night, the likeliest first. */
const NIGHT = ['sleep', 'lullaby', 'hibernation', 'rain', 'ocean', 'relax'];
const LENGTHS = [30, 45, 60, 90, 120];
/** For tonight: the song you slept best with, lately more than long ago, and about as long as it played on your good nights. */
export function suggest(notes: Note[]): Plan {
  const told = notes.filter((n) => n.answer !== undefined), songs = [...new Set([...NIGHT, ...told.map((n) => n.song)])];
  const worth = (song: string) => {
    let sum = NIGHT.includes(song) ? .4 - .05 * NIGHT.indexOf(song) : 0, all = 1;
    told.forEach((n, i) => { if (n.song !== song) return; const w = .85 ** (told.length - 1 - i); sum += w * n.answer!; all += w; });
    return sum / all;
  };
  const song = songs.reduce((a, b) => worth(b) > worth(a) + 1e-9 ? b : a), last = told.at(-1), timed = [...told].reverse().find((n) => n.timer && n.answer! > 0) ?? [...told].reverse().find((n) => n.timer);
  // After a bad night it stays with you a little longer.
  const want = (timed?.timer ?? 45) + (last?.answer === -1 ? 15 : 0);
  return { song, minutes: LENGTHS.reduce((a, b) => Math.abs(b - want) < Math.abs(a - want) ? b : a) };
}
export const plan = (p: Plan | null, now = Date.now()): void => book.set({ plan: p && { ...p, night: day(now) } });
/** In the evening it is what you chose in the morning. Only once, and only that evening. */
export function planFor(p: NightBook['plan'], now: number): Plan | null {
  const h = hourOf(now); return p && (h >= 18 || h < 4) && nightOf(now) === p.night ? { song: p.song, minutes: p.minutes } : null;
}

/** The nights of the last week for the page of the week, the latest first. */
export const weekOf = (notes: Note[], now: number): Note[] => { const from = nightOf(now - 7 * 24 * HOUR); return notes.filter((n) => n.night > from && n.minutes >= 5).reverse(); };
export const WORDS: readonly (readonly [Answer, string])[] = [[1, 'Well'], [0, 'So so'], [-1, 'Badly']];

const times = (n: number) => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
export const clockOf = (t: number) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export const sayTime = (min: number) => { const m = Math.round(min / 5) * 5, h = Math.floor(m / 60), r = m % 60; return [h && `${h} ${h === 1 ? 'hour' : 'hours'}`, r && `${r} minutes`].filter(Boolean).join(' and '); };
/** One quiet line about the night. */
export function tell(n: Note, slept: Slept | null = null, clock = clockOf): string {
  const line = `${modeById(n.song).name} played until ${clock(n.until)}${n.covers ? ` and covered snoring ${times(n.covers)}` : n.snores ? ' and heard some snoring' : ''}.`;
  return slept ? `${line} You slept ${sayTime(slept.asleep)}.` : line;
}
