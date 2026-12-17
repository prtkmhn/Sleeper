// Tiny persisted store (localStorage) with a React hook.
import { useSyncExternalStore } from 'react';
import type { LayerTrims, NoiseColor } from '../core/types';

export interface Settings {
  onboarded: boolean;
  volume: number;
  trims: Record<string, LayerTrims>;
  noise: Record<string, NoiseColor>;
  useLocation: boolean;
  focusWork: number;
  focusBreak: number;
  breathGuide: boolean;
  restingHeartRate: number;
  lastMode: string;
}

export interface Session { mode: string; start: number; minutes: number }
export interface Stats { sessions: Session[] }

const DEFAULTS: Settings = {
  onboarded: false,
  volume: 0.8,
  trims: {},
  noise: {},
  useLocation: false,
  focusWork: 25,
  focusBreak: 5,
  breathGuide: true,
  restingHeartRate: 62,
  lastMode: 'focus',
};

function load<T>(key: string, def: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...def, ...(JSON.parse(raw) as T) } : def;
  } catch { return def; }
}

function createStore<T extends object>(key: string, def: T) {
  let state = load(key, def);
  const subs = new Set<() => void>();
  return {
    get: () => state,
    set(patch: Partial<T> | ((s: T) => Partial<T>)) {
      const p = typeof patch === 'function' ? patch(state) : patch;
      state = { ...state, ...p };
      try { localStorage.setItem(key, JSON.stringify(state)); } catch { /* ignore */ }
      subs.forEach((f) => f());
    },
    subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
  };
}

export const settings = createStore<Settings>('lull.settings', DEFAULTS);
export const stats = createStore<Stats>('lull.stats', { sessions: [] });

export const useSettings = (): Settings => useSyncExternalStore(settings.subscribe, settings.get, settings.get);
export const useStats = (): Stats => useSyncExternalStore(stats.subscribe, stats.get, stats.get);

export function logSession(mode: string, start: number, minutes: number): void {
  if (minutes < 1) return;
  stats.set((s) => ({ sessions: [...s.sessions, { mode, start, minutes: Math.round(minutes * 10) / 10 }].slice(-2000) }));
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
  for (const s of sessions) if (s.start >= sinceMs) out[s.mode] = (out[s.mode] ?? 0) + s.minutes;
  return out;
}
