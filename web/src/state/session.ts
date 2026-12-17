// The live session: which mode plays, the timer, and the context the sound adapts to.
import { useSyncExternalStore } from 'react';
import { computeSoundParams } from '../core/context';
import { modeById } from '../core/modes';
import { dayOfYear, sunTimes } from '../core/solar';
import type { ContextInputs, SoundParams } from '../core/types';
import { player } from '../audio/player';
import { connectHeartRate } from '../inputs/heart';
import { cachedPlace, requestPlace, type Place } from '../inputs/location';
import { startSteps } from '../inputs/steps';
import { fetchWeather, type Weather } from '../inputs/weather';
import { logSession, settings } from './store';

export type TimerKind = 'none' | 'fixed' | 'intervals';

export interface SessionState {
  modeId: string;
  playing: boolean;
  startedAt: number;          // when the current play run began
  timerKind: TimerKind;
  timerMinutes: number;       // for 'fixed'
  timerEndsAt: number;        // 0 when no timer
  onBreak: boolean;           // focus intervals
  phaseEndsAt: number;        // end of current work or break block
  place: Place | null;
  sunrise?: number;
  sunset?: number;
  weather: Weather | null;
  cadence: number;
  heartRate?: number;
  heartDevice?: string;
  stepsOn: boolean;
  params: SoundParams;
  now: number;
}

const initialMode = settings.get().lastMode;
let state: SessionState = {
  modeId: initialMode,
  playing: false,
  startedAt: 0,
  timerKind: 'none',
  timerMinutes: 30,
  timerEndsAt: 0,
  onBreak: false,
  phaseEndsAt: 0,
  place: cachedPlace(),
  weather: null,
  cadence: 0,
  stepsOn: false,
  params: computeSoundParams(modeById(initialMode), { hour: new Date().getHours() }),
  now: Date.now(),
};
const subs = new Set<() => void>();
const set = (p: Partial<SessionState>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };
export const useSession = (): SessionState =>
  useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state, () => state);
export const getSession = () => state;

let stopSteps: (() => void) | null = null;
let stopHeart: (() => void) | null = null;
let fadeTimer = 0;

function hourNow(d = new Date()): number { return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; }

/** The mode actually sounding: focus breaks borrow Relax. */
function soundingModeId(): string { return state.onBreak ? 'relax' : state.modeId; }

function contextInputs(): ContextInputs {
  const s = state;
  const inp: ContextInputs = { hour: hourNow() };
  if (s.sunrise !== undefined && s.sunset !== undefined) { inp.sunrise = s.sunrise; inp.sunset = s.sunset; }
  if (s.weather) { inp.temperatureC = s.weather.temperatureC; inp.condition = s.weather.condition; }
  if (s.heartRate) { inp.heartRate = s.heartRate; inp.restingHeartRate = settings.get().restingHeartRate; }
  if (s.cadence > 0) inp.cadence = s.cadence;
  if (s.playing) inp.sessionMinutes = (Date.now() - s.startedAt) / 60000;
  return inp;
}

function recompute(sendMode = false): void {
  const mode = modeById(soundingModeId());
  const params = computeSoundParams(mode, contextInputs());
  set({ params, now: Date.now() });
  if (!player.ready) return;
  if (sendMode) {
    player.setMode(mode, params);
    const st = settings.get();
    player.setTrims(st.trims[state.modeId] ?? {});
    player.setNoiseColor(st.noise[state.modeId] ?? mode.noiseColor);
  } else {
    player.setParams(params);
  }
}

function updateSun(): void {
  const p = state.place;
  if (!p) return;
  const d = new Date();
  const st = sunTimes(p.lat, p.lon, dayOfYear(d), -d.getTimezoneOffset() / 60);
  if (st) set({ sunrise: st.sunrise, sunset: st.sunset });
}

async function refreshWeather(): Promise<void> {
  if (!state.place) return;
  const w = await fetchWeather(state.place.lat, state.place.lon);
  if (w) { set({ weather: w }); recompute(); }
}

export async function enableLocation(): Promise<boolean> {
  const p = await requestPlace();
  if (!p) return false;
  settings.set({ useLocation: true });
  set({ place: p });
  updateSun();
  await refreshWeather();
  recompute();
  return true;
}

export async function toggleSteps(): Promise<void> {
  if (stopSteps) { stopSteps(); stopSteps = null; set({ stepsOn: false, cadence: 0 }); recompute(); return; }
  stopSteps = await startSteps((spm) => { if (Math.abs(spm - state.cadence) > 2 || (spm === 0) !== (state.cadence === 0)) { set({ cadence: spm }); recompute(); } });
  set({ stepsOn: !!stopSteps });
}

export async function toggleHeart(): Promise<void> {
  if (stopHeart) { stopHeart(); stopHeart = null; set({ heartRate: undefined, heartDevice: undefined }); recompute(); return; }
  const c = await connectHeartRate(
    (bpm) => { set({ heartRate: bpm }); recompute(); },
    () => { stopHeart = null; set({ heartRate: undefined, heartDevice: undefined }); recompute(); },
  );
  if (c) { stopHeart = c.stop; set({ heartDevice: c.name }); }
}

function finishRun(): void {
  if (state.playing && state.startedAt) logSession(state.modeId, state.startedAt, (Date.now() - state.startedAt) / 60000);
}

export async function play(modeId = state.modeId): Promise<void> {
  window.clearTimeout(fadeTimer);
  await player.start();
  player.setVolume(settings.get().volume);
  const changed = modeId !== state.modeId || !state.playing;
  if (modeId !== state.modeId) finishRun();
  settings.set({ lastMode: modeId });
  const now = Date.now();
  set({
    modeId, playing: true, onBreak: false,
    startedAt: modeId !== state.modeId || !state.playing ? now : state.startedAt,
  });
  armTimer();
  recompute(changed);
  player.play();
  updateMediaSession();
}

export function pause(): void {
  window.clearTimeout(fadeTimer);
  finishRun();
  player.pause();
  set({ playing: false, startedAt: 0, timerEndsAt: 0, phaseEndsAt: 0, onBreak: false });
  updateMediaSession();
}

export function toggle(): void { if (state.playing) pause(); else void play(); }

export function setTimer(kind: TimerKind, minutes = state.timerMinutes): void {
  set({ timerKind: kind, timerMinutes: minutes });
  armTimer();
}

function armTimer(): void {
  const now = Date.now();
  if (!state.playing) return;
  if (state.timerKind === 'fixed') set({ timerEndsAt: now + state.timerMinutes * 60000, phaseEndsAt: 0, onBreak: false });
  else if (state.timerKind === 'intervals') set({ timerEndsAt: 0, phaseEndsAt: now + settings.get().focusWork * 60000, onBreak: false });
  else set({ timerEndsAt: 0, phaseEndsAt: 0, onBreak: false });
}

/** Gentle stop: 30 s fade, then pause. */
function fadeOutAndStop(): void {
  player.chime();
  const v0 = settings.get().volume;
  const t0 = Date.now();
  const step = () => {
    const k = Math.min(1, (Date.now() - t0) / 30000);
    player.setVolume(v0 * (1 - k));
    if (k < 1 && state.playing) fadeTimer = window.setTimeout(step, 250);
    else if (state.playing) pause();
  };
  set({ timerEndsAt: 0 });
  step();
}

function tick(): void {
  const now = Date.now();
  const s = state;
  if (s.playing && s.timerEndsAt && now >= s.timerEndsAt) fadeOutAndStop();
  if (s.playing && s.phaseEndsAt && now >= s.phaseEndsAt) {
    const st = settings.get();
    const onBreak = !s.onBreak;
    set({ onBreak, phaseEndsAt: now + (onBreak ? st.focusBreak : st.focusWork) * 60000 });
    player.chime();
    recompute(true);
    updateMediaSession();
  }
  recompute();
}

export function setVolume(v: number): void { settings.set({ volume: v }); player.setVolume(v); }
export function setTrim(layer: string, v: number): void {
  const id = state.modeId;
  settings.set((s) => ({ trims: { ...s.trims, [id]: { ...(s.trims[id] ?? {}), [layer]: v } } }));
  player.setTrims(settings.get().trims[id] ?? {});
}
export function resetTrims(): void {
  const id = state.modeId;
  settings.set((s) => { const t = { ...s.trims }; delete t[id]; return { trims: t }; });
  player.setTrims({});
}
export function setNoise(c: import('../core/types').NoiseColor): void {
  const id = state.modeId;
  settings.set((s) => ({ noise: { ...s.noise, [id]: c } }));
  player.setNoiseColor(c);
}
export function selectMode(id: string): void {
  if (state.playing) void play(id);
  else { settings.set({ lastMode: id }); set({ modeId: id }); recompute(); }
}

// ---- Lock screen / headphone controls
function updateMediaSession(): void {
  const ms = navigator.mediaSession;
  if (!ms) return;
  const m = modeById(state.modeId);
  try {
    ms.metadata = new MediaMetadata({
      title: state.onBreak ? `${m.name} · break` : m.name,
      artist: 'Lull',
      album: m.tagline,
      artwork: [{ src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }],
    });
    ms.playbackState = state.playing ? 'playing' : 'paused';
  } catch { /* ignore */ }
}

let booted = false;
export function boot(): void {
  if (booted) return;
  booted = true;
  updateSun();
  if (settings.get().useLocation) void enableLocation();
  window.setInterval(tick, 1000 * 5);
  window.setInterval(() => { updateSun(); void refreshWeather(); }, 20 * 60 * 1000);
  const ms = navigator.mediaSession;
  if (ms) {
    try {
      ms.setActionHandler('play', () => void play());
      ms.setActionHandler('pause', () => pause());
      ms.setActionHandler('stop', () => pause());
    } catch { /* ignore */ }
  }
  window.addEventListener('pagehide', finishRun);
}
