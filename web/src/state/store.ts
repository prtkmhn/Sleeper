// Tiny persisted store (localStorage) with a React hook.
import { useSyncExternalStore } from 'react';
import { replacementModeId } from '../core/modes';
import { soften } from '../core/mix';
import type { Taste } from '../core/taste';
import type { LayerTrims, NoiseColor } from '../core/types';

export interface Settings {
  onboarded: boolean;
  /** Last completed map destination, independent of the selected track. */
  oceanWorld?: string;
  oceanMix?: import('../core/mix').Mixed;
  /** An explicit snapshot, separate from the working levels and older per-song saves. */
  keptOceanMix?: Settings['kept'][string];
  alwaysNames?: boolean;
  volume: number;
  mixes: Record<string, Partial<import('../core/mix').SongMix>>;
  trims: Record<string, LayerTrims>;
  /** The mix someone kept for a song. */
  kept: Record<string, import('../core/mix').Mixed & { hush: number; hushColor: NoiseColor }>;
  /** Per soundscape, each part's pitch and busyness, from leading its animals. */
  parts: Record<string, import('../core/voices').Parts>;
  /** Gestures you have used once: the hint line stops suggesting them. */
  tried: string[];
  /** Plain noise under the music to cover sound around you: 0 off .. 1 full, and its colour. */
  hush: number;
  hushColor: NoiseColor;
  useLocation: boolean;
  focusWork: number;
  focusBreak: number;
  /** So many rounds of work; 0: as many as you like. */
  focusRounds: number;
  breathGuide: boolean;
  /** How you like to breathe on the ride: one of PACES in ui/ride/pages/Breathe.tsx. */
  pace: string;
  /** So many minutes the sea breathes with you; 0: until you stop. */
  breathFor: number;
  restingHeartRate: number;
  lastMode: string;
  /** Let the hour, the light, the weather, your steps and heart choose the sound. */
  auto: boolean;
  /** Deeper Focus slider per mode, 0 soft .. 1 techno. */
  tune: Record<string, number>;
  /** Nature Elements mix: absolute level per nature layer. */
  nature: Record<string, number>;
  /** Wake-up alarm: Sleep turns into Wake Up around this time. */
  alarm: { on: boolean; hour: number; minute: number };
  /** The song the alarm wakes you with, rising as slowly as Wake Up does; '' is Wake Up itself. */
  wakeSong: string;
  /** 'm:<mode>' or 's:<session>'. */
  favorites: string[];
  recents: string[];
  /** The Deep Garden gesture hints were seen. */
  gardenHints: boolean;
  /** The first tour of the sea is behind them. */
  guided: boolean;
  /** How the sea answers your hands: 1 as it always was, 2 zooms like a phone and the animals follow at once. */
  touch: 1 | 2;
  /** Where you are while you listen: in the sea, or on a whale above the clouds. */
  look: 'sea' | 'ride';
  /** The ride is one whole ocean: you swim where you like, without a wall between the places. Tried out first, asked for with `?ocean`. */
  whole: boolean;
  /** Which animal carries you through the whole ocean (world/ocean/kinds.ts). Null: the one of the first song. */
  mount: string | null;
  /** The simple look: big words, the easy choices first, and a screen that rests. Off is the look before it. */
  easy: boolean;
  /** In the simple look, whisper a new move now and then. */
  tips: boolean;
  /** With a timer the sea falls asleep with you: it darkens as the time runs, and the stars of the deep come out. */
  dive: boolean;
  /** Tilt the phone to look around the water. */
  tilt: boolean;
  /** Settings version for tilt: older builds switched tilt off when Safari refused an early ask. */
  tiltV?: number;
  /** Nature sounds saved before they were turned down have been brought back to half. */
  softV?: number;
  /** How full the world's voice plays, 0 sparse .. 1 full: two fingers turning on the water. */
  texture: number;
  /** The Tide: 0 calm .. 1 full. Animals, light, speed and richness of the music together. */
  tide: number;
  /** How loud the sea itself is: whale song, bubbles, the tide. 0 turns it off. */
  ocean: number;
  /** Background sound under the music (hiss, weather, the water's rumble): 0 none, 0.5 as composed, 1 double. */
  ambience: number;
  /** What Lull has learned about you (null until the first sleep). */
  taste: Taste | null;
  /** The last sleep listen, until the morning card scores it. */
  lastSleep: { at: number; minutes: number; song?: string } | null;
  /** What you hear when, and what you leave: core/habits.ts. It never leaves this device. */
  habits: import('../core/habits').Habits;
}

export interface Session { mode: string; start: number; minutes: number; session?: string }
export interface Stats { sessions: Session[] }

const DEFAULTS: Settings = {
  onboarded: false,
  volume: 0.8,
  mixes: {},
  trims: {},
  kept: {},
  parts: {},
  tried: [],
  hush: 0,
  hushColor: 'pink',
  useLocation: false,
  focusWork: 25,
  focusBreak: 5,
  focusRounds: 0,
  breathGuide: true,
  pace: 'calm',
  breathFor: 5,
  restingHeartRate: 62,
  lastMode: '',
  auto: false,
  tune: {},
  nature: {},
  alarm: { on: false, hour: 7, minute: 0 },
  wakeSong: '',
  favorites: [],
  recents: [],
  gardenHints: false,
  guided: false,
  touch: 1,
  look: 'sea',
  whole: false,
  mount: null,
  easy: true,
  tips: false,
  dive: true,
  tilt: true,
  texture: 0.5,
  tide: 0.5,
  ocean: 0.5,
  ambience: 0.25,
  taste: null,
  lastSleep: null,
  habits: { songs: {}, places: {}, last: [] },
};

function load<T>(key: string, def: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...def, ...(JSON.parse(raw) as T) } : def;
  } catch { return def; }
}

export function createStore<T extends object>(key: string, def: T, migrate?: (s: T) => T) {
  const saved = load(key, def);
  let state = migrate ? migrate(saved) : saved;
  const subs = new Set<() => void>();
  let pending: ReturnType<typeof setTimeout> | undefined;
  const persist = () => {
    clearTimeout(pending);
    pending = undefined;
    try { localStorage.setItem(key, JSON.stringify(state)); } catch { /* private or full storage */ }
  };
  const flush = () => { if (pending !== undefined) persist(); };
  return {
    get: () => state, flush,
    set(patch: Partial<T> | ((s: T) => Partial<T>), defer = false) {
      const p = typeof patch === 'function' ? patch(state) : patch;
      state = { ...state, ...p };
      if (defer) {
        clearTimeout(pending);
        pending = setTimeout(persist, 200);
      } else persist();
      subs.forEach((f) => f());
    },
    subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
  };
}

function migratedEntries(saved: unknown): string[] {
  if (!Array.isArray(saved)) return [];
  const entries = saved.filter((key): key is string => typeof key === 'string');
  return [...new Set(entries.map((key) => key.startsWith('m:') ? `m:${replacementModeId(key.slice(2))}` : key))];
}

export const settings = createStore<Settings>('lull.settings', DEFAULTS, (saved) => ({
  ...saved,
  habits: saved.habits?.songs && saved.habits.places && Array.isArray(saved.habits.last) ? saved.habits : { songs: {}, places: {}, last: [] },
  mixes: saved.mixes && typeof saved.mixes === 'object' ? saved.mixes : {},
  kept: saved.kept && typeof saved.kept === 'object' ? saved.kept : {},
  lastMode: typeof saved.lastMode === 'string' ? replacementModeId(saved.lastMode) : '',
  favorites: migratedEntries(saved.favorites),
  recents: migratedEntries(saved.recents),
}));
if (settings.get().tiltV !== 4) settings.set({ tilt: true, tiltV: 4 });
if (settings.get().softV !== 1) settings.set((s) => {
  const mixes = { ...s.mixes }, trims = { ...s.trims }, kept = { ...s.kept };
  for (const id of new Set([...Object.keys(mixes), ...Object.keys(trims)])) {
    const quiet = soften({ mix: mixes[id], trims: trims[id] });
    if (quiet.mix) mixes[id] = quiet.mix;
    if (quiet.trims) trims[id] = quiet.trims;
  }
  for (const id of Object.keys(kept)) kept[id] = soften(kept[id]);
  return { mixes, trims, kept, ocean: Math.min(.5, s.ocean), softV: 1 };
});
if (typeof document !== 'undefined') {
  for (const name of ['pointerup', 'pointercancel', 'pagehide', 'visibilitychange'])
    window.addEventListener(name, settings.flush);
}
export const stats = createStore<Stats>('lull.stats', { sessions: [] });

export const useSettings = (): Settings => useSyncExternalStore(settings.subscribe, settings.get, settings.get);
export const useStats = (): Stats => useSyncExternalStore(stats.subscribe, stats.get, stats.get);

export function logSession(mode: string, start: number, minutes: number, session?: string): void {
  if (minutes < 1) return;
  const entry: Session = { mode, start, minutes: Math.round(minutes * 10) / 10 };
  if (session) entry.session = session;
  stats.set((s) => ({ sessions: [...s.sessions, entry].slice(-2000) }));
}

export function toggleFavorite(key: string): void {
  settings.set((s) => ({ favorites: s.favorites.includes(key) ? s.favorites.filter((k) => k !== key) : [key, ...s.favorites] }));
}

export function addRecent(key: string): void {
  settings.set((s) => ({ recents: [key, ...s.recents.filter((k) => k !== key)].slice(0, 8) }));
}

export interface WeekInsights {
  minutes: number;
  lastWeekMinutes: number;
  sessions: number;
  /** Minutes for each of the last 7 days, oldest first; the last is today. */
  days: number[];
  dayLabels: string[];
  topMode: string | null;
  topSession: string | null;
  /** Hour of day you most often start, or null. */
  usualHour: number | null;
  longest: number;
}

/** A weekly report: how much you listened, when, and to what. */
export function weekInsights(sessions: Session[], now = Date.now()): WeekInsights {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const start = today.getTime() - 6 * 86400000;
  const prevStart = start - 7 * 86400000;
  const days = [0, 0, 0, 0, 0, 0, 0];
  const dayLabels = days.map((_, i) => new Date(start + i * 86400000).toLocaleDateString(undefined, { weekday: 'narrow' }));
  const byMode: Record<string, number> = {};
  const bySession: Record<string, number> = {};
  const hours = new Array(24).fill(0);
  let minutes = 0;
  let last = 0;
  let count = 0;
  let longest = 0;
  for (const s of sessions) {
    if (s.start >= start) {
      const i = Math.min(6, Math.floor((s.start - start) / 86400000));
      days[i] += s.minutes;
      minutes += s.minutes;
      count++;
      longest = Math.max(longest, s.minutes);
      const mode = replacementModeId(s.mode);
      byMode[mode] = (byMode[mode] ?? 0) + s.minutes;
      if (s.session) bySession[s.session] = (bySession[s.session] ?? 0) + s.minutes;
      hours[new Date(s.start).getHours()]++;
    } else if (s.start >= prevStart) last += s.minutes;
  }
  const top = (r: Record<string, number>) => Object.entries(r).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const maxH = Math.max(...hours);
  return {
    minutes: Math.round(minutes), lastWeekMinutes: Math.round(last), sessions: count, days, dayLabels,
    topMode: top(byMode), topSession: top(bySession), usualHour: maxH > 0 ? hours.indexOf(maxH) : null, longest: Math.round(longest),
  };
}

const dayKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };

/** Consecutive days with at least one session, ending today or yesterday. */
export function streak(sessions: Session[], now = Date.now()): number {
  const days = new Set(sessions.map((s) => dayKey(s.start)));
  let n = 0;
  let t = now;
  if (!days.has(dayKey(t))) t -= 86400000;
  while (days.has(dayKey(t))) { n++; t -= 86400000; }
  return n;
}

export function minutesByMode(sessions: Session[], sinceMs: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of sessions) {
    if (s.start < sinceMs) continue;
    const mode = replacementModeId(s.mode);
    out[mode] = (out[mode] ?? 0) + s.minutes;
  }
  return out;
}
