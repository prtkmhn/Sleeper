// The live session: which mode plays, the timer, and the context the sound adapts to.
import { useSyncExternalStore } from 'react';
import { smartPick, understand, type Pick, type PickInputs } from '../core/smartpick';
import { keepFeedback, readFeedback, STORAGE, withReview, type Feedback } from '../core/auditions';
import '../core/guests';
import { PARTED } from '../core/parted';
import { placeOf, realById, realOf } from '../core/real';
import '../audio/own-files';
import { nextOf, remember, slept, songsAt, suggest, suggested, type Run, type Suggestion, type Wants } from '../core/habits';
import { computeSoundParams, daylightAt } from '../core/context';
import { adaptSound, carryMix, savedMix, mixFor, songMix, unfold, type Mixed, type MixKey, type NatureName } from '../core/mix';
import { journeyMusic } from '../core/garden';
import { OCEAN_SONGS, STAGE_IDS, stageFor } from '../core/stage';
import { VOICES } from '../core/voices';
import { modeById, replacementModeId } from '../core/modes';
import { oceanMode } from '../core/worlds';
// The songs you made come back before anything asks for them.
import './compose';
import { dayOfYear, sunTimes } from '../core/solar';
import type { ContextInputs, LayerName, SoundParams } from '../core/types';
import { NATURE_LAYERS } from '../core/types';
import {
  applyLayerAdds, applyShape, applyTune, sessionById, sessionShape, type SessionPhase,
} from '../core/sessions';
import { player } from '../audio/player';
import { connectHeartRate, phoneHeart } from '../inputs/heart';
import { cachedPlace, requestPlace, type Place } from '../inputs/location';
import { startSteps } from '../inputs/steps';
import { fetchWeather, type Weather } from '../inputs/weather';
import { answerPhone, onPhone, tellPhone } from './phone';
import { addRecent, logSession, settings } from './store';
import { applyTaste, learn, newTaste, nightReward, nightSeed, planNight, type Taste } from '../core/taste';

/** Soundscapes for falling asleep: these learn your taste. */
export const SLEEPY = new Set(['sleep', 'hibernation', 'lullaby']);

function myTaste(): Taste {
  let t = settings.get().taste;
  if (!t) { t = newTaste((Math.random() * 4294967296) >>> 0); settings.set({ taste: t }); }
  return t;
}

/** The morning tap: -1 rough, 0 okay, 1 rested. Teaches tonight's music. */
export function rateNight(rating: number): void {
  const last = settings.get().lastSleep;
  const r = nightReward({ rating, listenedMin: last?.minutes });
  settings.set((s) => ({ taste: r === null ? myTaste() : learn(myTaste(), r), lastSleep: null, habits: last?.song ? slept(s.habits, last.song, rating) : s.habits }));
}

export type TimerKind = 'none' | 'fixed' | 'intervals';

export interface SessionState {
  modeId: string;
  /** The whole song that is heard now, where a place plays one after the other. */
  track: string | null;
  /** Somebody asked for this very song, so it stays wherever you swim. Otherwise the places bring theirs. */
  chosen: boolean;
  playing: boolean;
  starting: boolean;
  audioError: boolean;
  startedAt: number;          // when the current play run began
  timerKind: TimerKind;
  timerMinutes: number;       // for 'fixed'
  timerEndsAt: number;        // 0 when no timer
  endingAt: number;           // when the closing fade began; the animals leave one by one during it
  onBreak: boolean;           // focus intervals
  phaseEndsAt: number;        // end of current work or break block
  round: number;              // the how-manieth block of work this is, from 1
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
  /** A timed session (Deep Work, Power Nap...) or null for a plain soundscape. */
  sessionId: string | null;
  sessionStartedAt: number;
  sessionMinutes: number;
  sessionPhase: SessionPhase | null;
  journeyReturning: boolean;
  sessionProgress: number;
  /** Words the user typed, shown as the session's name. */
  label: string | null;
  layerAdds: Partial<Record<LayerName, number>>;
  alarmFiredDay: string;
}

function initialPick() {
  const date = new Date();
  const hour = date.getHours() + date.getMinutes() / 60;
  const place = cachedPlace();
  const sun = place ? sunTimes(place.lat, place.lon, dayOfYear(date), -date.getTimezoneOffset() / 60) : undefined;
  return smartPick({ hour, daylight: daylightAt(hour, sun?.sunrise, sun?.sunset) });
}

const initialMode = modeById(settings.get().lastMode || replacementModeId(initialPick().mode)).id;
let state: SessionState = {
  modeId: initialMode,
  track: null,
  chosen: false,
  playing: false, starting: false, audioError: false,
  startedAt: 0,
  timerKind: 'none',
  timerMinutes: 30,
  timerEndsAt: 0,
  endingAt: 0,
  onBreak: false,
  phaseEndsAt: 0,
  round: 1,
  place: cachedPlace(),
  weather: null,
  cadence: 0,
  stepsOn: false,
  params: computeSoundParams(modeById(initialMode), { hour: new Date().getHours() }),
  now: Date.now(),
  sessionId: null,
  sessionStartedAt: 0,
  sessionMinutes: 0,
  sessionPhase: null,
  journeyReturning: false,
  sessionProgress: 0,
  label: null,
  layerAdds: {},
  alarmFiredDay: '',
};
const subs = new Set<() => void>();
const set = (p: Partial<SessionState>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };
export const useSession = (): SessionState =>
  useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state, () => state);
export const getSession = () => state;
/** The song you hear: in a place with whole songs the one that plays there now, else what was asked for. */
export const heardSong = (s: SessionState = state): string => realById(s.track)?.home === s.modeId ? s.track! : s.modeId;

let stopSteps: (() => void) | null = null;
let stopHeart: (() => void) | null = null;
let fadeTimer = 0;

function hourNow(d = new Date()): number { return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; }

/** The mode actually sounding: focus breaks borrow Relax; a session's last stretch may hand over (Power Nap wakes you). */
export function soundingModeId(): string {
  if (state.onBreak) return 'relax';
  const sp = state.sessionId ? sessionById(state.sessionId) : undefined;
  if (sp?.outroMode && (state.sessionPhase === 'outro' || state.sessionPhase === 'done')) return sp.outroMode;
  // The Journey of Life is one song of its own that grows as life does (journeyMusic). A paused Journey keeps its place.
  if (sp?.journey && state.sessionPhase) return 'journey';
  return state.modeId;
}

/** Everything on top of the context: the tune slider, the nature mix, prompt layers and the session arc. */
function shapeParams(base: SoundParams, modeId: string): { params: SoundParams; phase: SessionPhase | null; progress: number } {
  const st = settings.get();
  const mode = modeById(modeId);
  const learned = st.taste && SLEEPY.has(mode.id) ? applyTaste(base, st.taste) : base;
  const context = adaptSound(mode, learned, mixFor(modeId, st).adaptation);
  let p = applyTune(context, mode, st.tune[modeId] ?? 0);
  if (mode.id === 'nature') {
    const layers = { ...p.layers };
    for (const k of NATURE_LAYERS) if (st.nature[k] !== undefined) layers[k] = st.nature[k];
    p = { ...p, layers };
  }
  p = applyLayerAdds(p, state.layerAdds);
  const sp = state.sessionId ? sessionById(state.sessionId) : undefined;
  if (!sp || !state.playing || sp.intervals) return { params: p, phase: null, progress: 0 };
  const sh = sessionShape(sp, (Date.now() - state.sessionStartedAt) / 1000, state.sessionMinutes * 60);
  const params = applyShape(p, sh);
  if (sp.journey) {
    const { pace, energy } = journeyMusic(sh.progress);
    params.tempo *= pace;
    params.density += energy;
  }
  return { params, phase: sh.phase, progress: sh.progress };
}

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

/** What the engine plays: in the one ocean the songs of the worlds are handled like recordings. */
const heardMode = (id: string) => inOcean() ? oceanMode(modeById(id)) : modeById(id);
function recompute(sendMode = false): void {
  // A paused Journey keeps its place through periodic context updates.
  if (!state.playing && state.sessionPhase && state.sessionId && sessionById(state.sessionId)?.journey) return;
  const before = soundingModeId();
  const base = computeSoundParams(heardMode(before), contextInputs());
  const shaped = shapeParams(base, before);
  set({ sessionPhase: shaped.phase, sessionProgress: shaped.progress });
  const now = soundingModeId();
  if (now !== before) sendMode = true; // a session handed over to its outro mode
  const mode = heardMode(now);
  const params = now === before ? shaped.params : shapeParams(computeSoundParams(mode, contextInputs()), now).params;
  set({ params, now: Date.now() });
  if (!player.ready) return;
  // A replaced AudioContext has a new engine, even if the choice hasn't changed.
  if (sendMode || player.modeId !== now) {
    player.setMode(mode, params);
    const st = settings.get();
    // The sounding stage's own controls: the Journey or a focus break brings its saved mix.
    sendMix(now);
    player.setParts(st.parts[now] ?? {});
    player.setHush(st.hush, st.hushColor);
  } else {
    player.setParams(params);
    if (now === 'journey') sendMix(now);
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
  if (onPhone) {
    if (!await phoneHeart()) return;
    stopHeart = () => void tellPhone('heart', { on: false });
    set({ heartDevice: 'Apple Watch' });
    return;
  }
  const c = await connectHeartRate(
    (bpm) => { set({ heartRate: bpm }); recompute(); },
    () => { stopHeart = null; set({ heartRate: undefined, heartDevice: undefined }); recompute(); },
  );
  if (c) { stopHeart = c.stop; set({ heartDevice: c.name }); }
}

function finishRun(how: Run['how'] = 'ended'): void {
  if (!state.playing || !state.startedAt) return;
  const minutes = (Date.now() - state.startedAt) / 60000;
  logSession(state.modeId, state.startedAt, minutes, state.sessionId ?? undefined);
  settings.set((s) => ({ habits: remember(s.habits, { id: state.modeId, at: Date.now(), hour: hourNow(new Date(state.startedAt)), minutes, how: state.sessionId ? 'ended' : how, place: state.chosen ? place : null }) }));
  if (SLEEPY.has(state.modeId) && minutes >= 5) settings.set({ lastSleep: { at: Date.now(), minutes, song: state.modeId } });
}

/** Starts a timed session: its mode, its length and its arc. */
let journeyReturnMode = '';

export async function startSession(id: string, minutes?: number, extra?: { layers?: Partial<Record<LayerName, number>>; label?: string; /** Another song than its own. */ mode?: string }): Promise<void> {
  const sp = sessionById(id);
  if (!sp) return;
  if (sp.journey && !sessionById(state.sessionId ?? '')?.journey) journeyReturnMode = state.modeId;
  settings.set({ auto: false });
  const mins = Math.round(Math.max(sp.minMinutes, Math.min(sp.maxMinutes, minutes ?? sp.defaultMinutes)));
  if (state.playing) finishRun();
  set({
    // sessionStartedAt is set once the audio actually starts, so a slow start does not eat the intro.
    journeyReturning: false, sessionId: id, sessionMinutes: mins, sessionStartedAt: 0, sessionPhase: 'intro', sessionProgress: 0,
    layerAdds: extra?.layers ?? {}, label: extra?.label ?? null, playing: false,
    timerKind: sp.intervals ? 'intervals' : 'fixed', timerMinutes: mins, timerEndsAt: 0, phaseEndsAt: 0, onBreak: false,
  });
  addRecent(`s:${id}`);
  await play(extra?.mode || sp.mode, true);
}

/** "Calm rainy reading for 45 min": understood on the device, no AI service. */
export async function startPrompt(text: string): Promise<void> {
  const wish = understand(text);
  if (wish.noise) setHush(settings.get().hush || 0.5, wish.noise);
  if (wish.session) return startSession(wish.session, wish.minutes ?? undefined, { layers: wish.layers });
  if (wish.mode) selectMode(wish.mode);
  if (!state.playing && !state.starting) void play();
  if (wish.minutes) setTimer('fixed', wish.minutes);
}

/** In the one ocean every place has its song, and Lull learns which ones you like. The Sea and the ride go by the day alone. */
const inOcean = () => { const { look, whole } = settings.get(); return look === 'ride' && whole; };
const inputs = (s: SessionState): PickInputs => {
  const hour = hourNow();
  return { hour, daylight: daylightAt(hour, s.sunrise, s.sunset), weather: s.weather?.condition, cadence: s.cadence, heartRate: s.heartRate, restingHeartRate: settings.get().restingHeartRate };
};
/** The sound that fits this moment. */
export function autoPick(s: SessionState = state): Pick {
  if (!inOcean()) return smartPick(inputs(s));
  const { id, why } = suggestion(s);
  return { mode: id, why };
}

// ---- what you love, what you never want again, and what Lull learns from it
let said: { raw: string | null; votes: Feedback } | undefined;
/** Read again only when somebody has said something new: this is asked several times a second. */
function votes(): Feedback {
  let raw: string | null = null;
  try { raw = localStorage.getItem(STORAGE); } catch { /* private */ }
  if (!said || said.raw !== raw) said = { raw, votes: readFeedback() };
  return said.votes;
}
/** "All of it" on the page How is it?, and the heart. */
const wants = (): Wants => {
  const said = votes(), { favorites } = settings.get();
  return {
    loved: (id) => favorites.includes('m:' + id) || said.get('engine:' + id)?.vote === 'Love', never: (id) => said.get('engine:' + id)?.vote === 'Pass',
    pieces: (id) => { let n = 0; for (const [key, { vote }] of said) if (key.startsWith(`bed:${id}-`)) n += vote === 'Love' ? 1 : vote === 'Pass' ? -1 : 0; return Math.max(-1, Math.min(1, n / 3)); },
  };
};
export const isNever = (id: string): boolean => wants().never(id);
/** Never this song again, or yes, after all. While it plays, another one comes. */
export function setNever(id: string, on: boolean): void {
  const said = readFeedback(), now = said.get('engine:' + id)?.vote === 'Pass';
  if (now !== on) keepFeedback(withReview(said, 'engine:' + id, 'Pass'));
  if (on && settings.get().favorites.includes('m:' + id)) settings.set((s) => ({ favorites: s.favorites.filter((k) => k !== 'm:' + id) }));
  if (on && id === heardSong()) nextSong();
}
/** The songs of a place: its own, and a few that go with it and with you. */
export const sceneSongs = (at: string): string[] => songsAt(at, settings.get().habits, wants().never);
let kept: { key: string; now: Suggestion } | undefined;
/** One song for this minute, and why, in plain words. It stays the same until the hour, the weather, your body or your wishes change. */
export function suggestion(s: SessionState = state): Suggestion {
  const inp = inputs(s), { habits, favorites } = settings.get(), w = wants(), never = OCEAN_SONGS.filter(w.never), base = smartPick(inp);
  const key = JSON.stringify([base, Math.floor(inp.hour), favorites, never, OCEAN_SONGS.filter(w.loved)]);
  if (kept?.key !== key) kept = { key, now: suggest(OCEAN_SONGS, habits, inp, Date.now(), w) };
  return kept.now;
}
/** A link wins on entry, and may name another song to play there. A normal return restores the last completed trip. */
export function resumeOcean(link?: string, song?: string | null): void {
  const { oceanWorld, lastMode } = settings.get();
  const saved = oceanWorld && OCEAN_SONGS.includes(oceanWorld) ? oceanWorld : undefined;
  if (link && OCEAN_SONGS.includes(link)) {
    settings.set({ oceanWorld: link, auto: false });
    const other = !!song && song !== link && modeById(song).id === song && modeById(song).home === link;
    openWith(other ? song : link);
    if (other) set({ chosen: placeOf(state.modeId) !== link });
  } else if (saved) {
    // The song a machine made is out of the lists, so nobody is led back to it.
    const song = lastMode && modeById(lastMode).id === lastMode && !isNever(lastMode) && !PARTED.some((p) => p.id === lastMode) ? lastMode : saved;
    openWith(isNever(song) ? sceneSongs(saved)[0] : song);
    set({ chosen: placeOf(state.modeId) !== saved });
  } else {
    openWith();
    settings.set({ oceanWorld: state.modeId });
  }
}

/** The map is an explicit destination choice. Passive proximity never calls this. */
export function visitOceanWorld(id: string): void {
  if (!OCEAN_SONGS.includes(id)) return;
  // Invalidate a pending audio start, including one waiting on user permission.
  const starting = state.starting;
  ++playRequest;
  place = id;
  settings.set({ oceanWorld: id, auto: false });
  followPlaces(true, id);
  if (starting) void play(state.modeId, true);
}

/** An ordinary opening without a saved trip uses the current suggestion. */
export function openWith(id?: string): void {
  const { auto } = settings.get(), pick = id ?? suggestion().id;
  if (!id) settings.set((s) => ({ habits: suggested(s.habits, pick) }));
  selectMode(pick);
  // Whether the day may choose later stays as it was.
  settings.set({ auto });
  set({ chosen: false });
}

/** Follow the day until you choose a sound yourself. */
export function startAuto(): void {
  selectMode(autoPick().mode);
  settings.set({ auto: true });
  if (!state.playing && !state.starting) void play();
}

function followDay(now: number): void {
  const s = state;
  // In the ocean nothing changes by itself: the music of a world goes on until you go or choose.
  if (inOcean() || !settings.get().auto || !s.playing || s.sessionId || s.onBreak || s.endingAt || now - s.startedAt < 10 * 60000) return;
  const { mode } = autoPick();
  // Never pull anyone out of a sound they may have fallen asleep to.
  if (mode !== s.modeId && !(SLEEPY.has(s.modeId) && !SLEEPY.has(mode))) void play(mode);
}

let playRequest = 0;

export async function play(modeId = state.modeId, keepSession = false): Promise<void> {
  modeId = modeById(replacementModeId(modeId)).id;
  if (state.journeyReturning) settleJourneyReturn();
  if (!keepSession && (modeId !== state.modeId || !state.playing) && (state.sessionId || state.label)) {
    // Log the guided run under its session before the session is cleared.
    if (state.playing && modeId !== state.modeId) { finishRun('left'); set({ startedAt: 0 }); }
    if (state.sessionId && state.timerKind !== 'none') set({ timerKind: 'none' });
    set({ sessionId: null, label: null, layerAdds: {}, sessionPhase: null });
  }
  if (!keepSession && modeId !== state.modeId) addRecent(`m:${modeId}`);
  if (modeId !== state.modeId) set({ chosen: !belongs(modeId) });
  window.clearTimeout(fadeTimer);
  if (SLEEPY.has(modeId)) settings.set({ taste: planNight(myTaste()) });
  player.seed = nightSeed(myTaste());
  const request = ++playRequest;
  set({ starting: true, audioError: false });
  try {
    await player.start();
  } catch {
    if (request !== playRequest) return;
    pause();
    set({ modeId, audioError: true });
    return;
  }
  if (request !== playRequest) return;
  player.setVolume(settings.get().volume);
  const changed = modeId !== state.modeId || !state.playing || state.onBreak;
  if (modeId !== state.modeId) finishRun('left');
  settings.set({ lastMode: modeId });
  const now = Date.now();
  set({
    modeId, playing: true, starting: false, onBreak: false, endingAt: 0,
    startedAt: modeId !== state.modeId || !state.playing ? now : state.startedAt,
  });
  if (state.sessionId && !state.sessionStartedAt) set({ sessionStartedAt: now });
  // Navigating between sounds must not restart an active sleep countdown.
  if (state.timerKind !== 'fixed' || !state.timerEndsAt) armTimer();
  if (state.sessionId && sessionById(state.sessionId)?.journey && state.sessionPhase) {
    const duration = state.sessionMinutes * 60000;
    const start = now - state.sessionProgress * duration;
    set({ sessionStartedAt: start, timerEndsAt: start + duration });
  }
  paused = false;
  recompute(changed);
  player.play();
  updateMediaSession();
}

export function pause(): void {
  if (state.playing) paused = true;
  if (state.sessionId === 'wakeup') quietAlarm();
  playRequest++;
  window.clearTimeout(fadeTimer);
  finishRun();
  player.pause();
  const journey = state.sessionId && sessionById(state.sessionId)?.journey;
  const finished = journey && state.sessionPhase === 'done';
  if (finished) set({ sessionId: null, timerKind: 'none', label: null });
  set({ playing: false, starting: false, startedAt: 0, endingAt: 0, timerEndsAt: 0, phaseEndsAt: 0, onBreak: false, sessionPhase: journey && !finished ? state.sessionPhase : null });
  updateMediaSession();
}

/** Ends the timed session but keeps the music going. */
export function endSession(): void {
  set({ sessionId: null, label: null, layerAdds: {}, sessionPhase: null, timerKind: 'none', timerEndsAt: 0, phaseEndsAt: 0, onBreak: false });
  recompute(true);
}

export function toggle(): void {
  if (state.playing || state.starting) pause();
  else void play(state.modeId, state.audioError || !!(state.sessionPhase && state.sessionId && sessionById(state.sessionId)?.journey));
}

/** Reconnect a suspended or failed graph without restarting the timer or session. */
export async function recoverAudio(): Promise<void> {
  if (!state.playing) return play(state.modeId, state.audioError);
  const request = ++playRequest;
  set({ starting: true, audioError: false });
  try {
    await player.start();
    if (request !== playRequest) return;
    player.setVolume(settings.get().volume);
    recompute();
    player.play();
    set({ starting: false });
  } catch {
    if (request === playRequest) { pause(); set({ audioError: true }); }
  }
}

export function setTimer(kind: TimerKind, minutes = state.timerMinutes): void {
  set({ timerKind: kind, timerMinutes: minutes });
  armTimer();
}

export function extendTimer(minutes: number): void {
  if (state.timerKind !== 'fixed') return setTimer('fixed', minutes);
  set({ timerMinutes: state.timerMinutes + minutes,
    timerEndsAt: state.timerEndsAt ? state.timerEndsAt + minutes * 60000 : 0 });
}

function armTimer(): void {
  const now = Date.now();
  if (!state.playing) return;
  if (state.timerKind === 'fixed') set({ timerEndsAt: now + state.timerMinutes * 60000, phaseEndsAt: 0, onBreak: false });
  else if (state.timerKind === 'intervals') set({ timerEndsAt: 0, phaseEndsAt: now + settings.get().focusWork * 60000, onBreak: false, round: 1 });
  else set({ timerEndsAt: 0, phaseEndsAt: 0, onBreak: false });
}

export function settleJourneyReturn(): void {
  if (state.journeyReturning) set({ journeyReturning: false });
}

export function timerFadeMs(mode: string, minutes: number): number {
  return Math.min(SLEEPY.has(mode) ? 300_000 : 60_000, minutes * 20_000);
}

// Live binding shared with the animal departures. Freeze the duration at expiry.
export let ENDING_MS = 30_000;
function fadeOutAndStop(): void {
  const sp = state.sessionId ? sessionById(state.sessionId) : undefined;
  if (!sp || sp.endChime) player.chime();
  const journey = !!sp?.journey;
  ENDING_MS = journey ? 30_000 : timerFadeMs(state.modeId, state.timerMinutes);
  const v0 = settings.get().volume;
  const t0 = Date.now();
  const step = () => {
    const k = Math.min(1, (Date.now() - t0) / ENDING_MS);
    // The players thin out first; the water and the last held notes go down after them.
    const rest = Math.max(0, (k - .3) / .7);
    player.setVolume(v0 * (journey ? (1 - k) ** 2 : 1 - rest * rest * (3 - 2 * rest)));
    if (k < 1 && state.playing) fadeTimer = window.setTimeout(step, 250);
    else if (state.playing) {
      if (journey) {
        // Hold the closing copy until the visual handoff. Clearing the session
        // starts the dive back to the soundscape that preceded the Journey.
        set({ journeyReturning: true, sessionPhase: 'done' });
        pause();
        if (journeyReturnMode) {
          settings.set({ lastMode: journeyReturnMode });
          set({ modeId: journeyReturnMode });
        }
        recompute(true);
        window.setTimeout(settleJourneyReturn, 5000);
      } else pause();
    }
  };
  set({ timerEndsAt: 0, endingAt: t0 });
  step();
}

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** Wake-up alarm: 20 minutes before your time, Sleep slowly becomes Wake Up. On the web the tab must stay open. */
function checkAlarm(now: number): void {
  const a = settings.get().alarm;
  if (!a.on) return;
  const d = new Date(now);
  const wake = new Date(d);
  wake.setHours(a.hour, a.minute, 0, 0);
  const from = wake.getTime() - 20 * 60000;
  const key = dayKey(wake);
  if (now >= from && now < wake.getTime() + 30 * 60000 && state.alarmFiredDay !== key) {
    set({ alarmFiredDay: key });
    void startSession('wakeup', 30, { mode: settings.get().wakeSong });
  }
}

/** Stopping the morning music means you are up: the phone's own alarm skips today and waits for tomorrow. */
function quietAlarm(): void {
  const a = settings.get().alarm;
  const rung = Date.now() >= new Date().setHours(a.hour, a.minute, 0, 0);
  void tellPhone('alarm', { ...a, on: a.on && rung, fresh: true });
}

function tick(): void {
  const now = Date.now();
  checkAlarm(now);
  const s = state;
  if (s.playing && s.timerEndsAt && now >= s.timerEndsAt) fadeOutAndStop();
  if (s.playing && s.phaseEndsAt && now >= s.phaseEndsAt) {
    const st = settings.get();
    const onBreak = !s.onBreak;
    // As many rounds as you chose. After the last work there is no rest to wait for: the music just plays on.
    if (onBreak && st.focusRounds && s.round >= st.focusRounds) setTimer('none');
    else set({ onBreak, round: s.round + (onBreak ? 0 : 1), phaseEndsAt: now + (onBreak ? st.focusBreak : st.focusWork) * 60000 });
    player.chime();
    recompute(true);
    updateMediaSession();
  }
  followDay(now);
  recompute();
}

/** A hand on a slider wants to hear something. The first one of a visit starts the music, and a sound the phone has put
 * to sleep wakes again. After Pause it stays quiet: that was asked for. Call it inside the touch, never while it moves. */
export function wakeForMix(): void {
  const { playing, starting } = state;
  if (starting) return;
  if (playing) { bringBack(); return; }
  if (!paused) void play(state.modeId, true);
}
/** Any touch brings back a sound that got lost while the music plays. */
function bringBack(): void { if (state.playing && !state.starting && player.lost) void recoverAudio(); }
export const mixIsPaused = (): boolean => paused && !state.playing && !state.starting;
/** Somebody pressed Pause, or the timer ran out, since the music last played. */
let paused = false;

export function setTune(v: number): void {
  const id = soundingModeId();
  settings.set((s) => ({ tune: { ...s.tune, [id]: v } }), true);
  recompute();
}
export function setNatureLevel(layer: LayerName, v: number): void {
  // Keep an enabled layer in the cast even when muted. Half scale times
  // the shared 0..2 trim gives the original 0..1 Nature slider range.
  const activate = settings.get().nature[layer] !== 0.5;
  setTrim(layer, v * 2);
  if (activate) {
    settings.set((s) => ({ nature: { ...s.nature, [layer]: 0.5 } }));
    recompute();
  }
}
export function setAlarm(a: { on: boolean; hour: number; minute: number }): void {
  settings.set({ alarm: a });
  player.onWatch = a.on;
  // Waking the sound needs a touch, and this is one.
  if (a.on) void player.start().catch(() => {});
  void tellPhone('alarm', { ...a, fresh: true });
  set({ alarmFiredDay: '' });
}
export function setOceanLevel(v: number): void { settings.set({ ocean: Math.max(0, Math.min(1, v)) }); }
export function setVolume(v: number): void { settings.set({ volume: v }, true); player.setVolume(v); }
function sendMix(id: string) {
  const st = settings.get();
  const own = savedMix(id, st).trims;
  if (id !== 'journey') return player.setTrims(own, mixFor(id, st));
  // Your faders work on top of what is alive by now. A sound you added yourself is always there.
  const { bed, sings } = journeyMusic(state.sessionProgress), now = { ...own };
  for (const k of [...VOICES, ...Object.keys(stageFor(id)!.ambience)] as (keyof typeof own)[]) now[k] = (own[k] ?? 1) * (sings[k] ?? 0);
  player.setBed(bed);
  player.setTrims(now, mixFor(id, st));
}

export function setMixLevel(k: MixKey, v: number): void {
  const id = soundingModeId();
  if (inOcean()) {
    const current = carryMix(id, settings.get());
    settings.set({ oceanMix: { ...current, mix: { ...current.mix, [k]: v } } }, true);
  } else settings.set(s => ({ mixes: { ...s.mixes, [id]: { ...s.mixes[id], [k]: v } } }), true);
  sendMix(id);
  if (k === 'adaptation') recompute();
}

export function setTrim(layer: string, v: number): void {
  const id = soundingModeId();
  if (inOcean()) {
    const current = carryMix(id, settings.get());
    settings.set({ oceanMix: { ...current, trims: { ...current.trims, [layer]: v } } }, true);
  } else settings.set((s) => ({ trims: { ...s.trims, [id]: { ...(s.trims[id] ?? {}), [layer]: v } } }), true);
  sendMix(id);
}
/** One sound of nature up or down, whatever family it belongs to. */
export function setNature(name: NatureName, v: number): void {
  const id = soundingModeId(), st = settings.get();
  const { mix, trims } = unfold(id, savedMix(id, st).mix, mixFor(id, st), savedMix(id, st).trims);
  chooseMix({ mix, trims: { ...trims, [name]: v } });
}
/** Every fader of the song at once: a ready mix, or the one you kept. Where the animals live stays. */
export function chooseMix({ mix, trims }: Mixed): void {
  const id = soundingModeId();
  if (inOcean()) settings.set({ oceanMix: carryMix(id, settings.get(), { mix, trims }) }, true);
  else settings.set((s) => ({ mixes: { ...s.mixes, [id]: mix }, trims: { ...s.trims, [id]: trims } }), true);
  sendMix(id);
}
/** Lets someone hear one sound alone. Nothing is saved; null goes back to the mix. */
export function hearOnly(alone: (Mixed & { hush?: number }) | null): void {
  const st = settings.get();
  if (alone) player.setTrims(alone.trims, songMix(alone.mix)); else sendMix(soundingModeId());
  player.setHush(alone ? alone.hush ?? 0 : st.hush, st.hushColor);
}
/** Keeps the mix of this song as it is now, to come back to. */
export function keepMix(): void {
  const id = soundingModeId();
  if (inOcean()) {
    // Freeze implicit nature levels against the source arrangement, including muted sources.
    settings.set(s => ({ keptOceanMix: { ...carryMix(id, s), hush: s.hush, hushColor: s.hushColor } }));
    return;
  }
  settings.set(s => ({ kept: { ...s.kept, [id]: { ...savedMix(id, s), hush: s.hush, hushColor: s.hushColor } } }));
}
/** Recalling a snapshot leaves system volume and the destination untouched. */
export function recallMix(kept: import('./store').Settings['kept'][string]): void {
  chooseMix(kept);
  setHush(kept.hush, kept.hushColor);
}
/** A part's pitch or busyness, from dragging its animals sideways or pinching them. */
export function setPart(voice: import('../core/types').Part, shape: import('../core/voices').PartShape): void {
  const id = soundingModeId();
  settings.set((s) => ({ parts: { ...s.parts, [id]: { ...(s.parts[id] ?? {}), [voice]: { ...(s.parts[id]?.[voice] ?? {}), ...shape } } } }), true);
  player.setParts(settings.get().parts[id] ?? {});
}
/** Lets a part's animals swim where they like again. How busy they play stays. */
export function freePart(voice: import('../core/types').Part): void {
  const id = soundingModeId(), { pitch, pan, ...rest } = settings.get().parts[id]?.[voice] ?? {};
  if (pitch === undefined && pan === undefined) return;
  settings.set((s) => ({ parts: { ...s.parts, [id]: { ...(s.parts[id] ?? {}), [voice]: rest } } }), true);
  player.setParts(settings.get().parts[id] ?? {});
}
export function resetTrims(): void {
  const id = soundingModeId();
  settings.set(s => {
    const trims = { ...s.trims }, parts = { ...s.parts }, mixes = { ...s.mixes }, tune = { ...s.tune };
    delete parts[id]; delete tune[id];
    if (inOcean()) return { parts, tune, oceanMix: carryMix(id, s, { mix: {}, trims: {} }) };
    delete trims[id]; delete mixes[id];
    return { trims, parts, mixes, tune, nature: id === 'nature' ? {} : s.nature };
  });
  sendMix(id);
  player.setParts({});
  recompute();
}
export function setHush(level: number, color = settings.get().hushColor): void {
  settings.set({ hush: level, hushColor: color }, true);
  player.setHush(level, color);
}
/** A whole song of the place you are in is its music like any other: swim on, and the next place brings its own. */
const belongs = (id: string): boolean => !!realById(id) && inOcean() && placeOf(id) === (place ?? settings.get().oceanWorld);
export function selectMode(id: string): void {
  id = modeById(replacementModeId(id)).id;
  settings.set({ auto: false });
  set({ chosen: !belongs(id) });
  if (state.playing && state.sessionId && id === state.modeId) {
    finishRun();
    set({ startedAt: Date.now(), sessionProgress: 0 });
    endSession();
    updateMediaSession();
    return;
  }
  if (state.playing || state.starting) void play(id);
  else {
    playRequest++;
    settings.set({ lastMode: id });
    set({
      modeId: id, audioError: false, sessionId: null, sessionPhase: null, sessionProgress: 0,
      label: null, layerAdds: {}, timerKind: state.sessionId ? 'none' : state.timerKind,
    });
    recompute();
  }
}

// ---- The one ocean: every place has its song
let crossing = false, place: string | null = null;
/** You hear where you are. Called several times a second by the screen: `at` is the place you are in, `near` what is heard
 *  there and how much of it, the nearest first (world/ocean/layers.ts). Null: the ocean is not on the screen any more. */
export function crossTo(at: string | null, near: readonly { song: string; share: number }[] = []): void {
  if (at && !crossing && inOcean() && !settings.get().oceanMix) {
    const id = soundingModeId();
    settings.set({ oceanMix: carryMix(id, settings.get()) });
    sendMix(id);
  }
  if (!!at !== crossing) { crossing = !!at; player.setBlend(crossing); }
  const moved = !!place && at !== place;
  place = at;
  if (!at) return;
  if (!isFollowing() || state.sessionId || state.onBreak || state.endingAt) return player.near('', 0);
  // Where the song is one you never want, the one that plays goes on.
  if (moved && at !== placeOf(state.modeId) && stageFor(at) && !isNever(at)) arrive(at);
  const mine = placeOf(state.modeId), other = near.find((n) => n.song !== mine && !isNever(n.song));
  player.near(other?.song ?? '', other && near.some((n) => n.song === mine) ? other.share : 0);
}
/** You swam into another place: its song is the one that plays now. The timer and everything else goes on. */
function arrive(id: string): void {
  finishRun('swam');
  if (SLEEPY.has(id)) settings.set({ taste: planNight(myTaste()) });
  settings.set({ lastMode: id });
  set({ modeId: id, startedAt: state.playing ? Date.now() : 0, label: null, layerAdds: {} });
  recompute(true);
  updateMediaSession();
}
/** Whether the places bring their songs. A song of the worlds or one of your own lives nowhere, so it stays until you say otherwise. */
export const isFollowing = (s: SessionState = state): boolean => !s.chosen && OCEAN_SONGS.includes(placeOf(s.modeId));
/** On: the place you are in plays its own song again. Off: what plays now stays with you wherever you swim. */
export function followPlaces(on: boolean, at?: string): void {
  if (!on) return set({ chosen: true });
  settings.set({ auto: false });
  if (state.sessionId) endSession();
  if (at && isNever(at)) at = sceneSongs(at)[0];
  set({ chosen: false });
  if (at && at !== placeOf(state.modeId) && stageFor(at)) arrive(at);
}

// ---- Lock screen / headphone controls
/** What was heard before the song that plays, for the way back. */
let trail: string[] = [];
function nextInOcean(dir: 1 | -1): void {
  const now = state.modeId, w = wants();
  if (dir > 0) {
    const id = nextOf(now, place && stageFor(place) ? place : now, trail, OCEAN_SONGS, settings.get().habits, hourNow(), Date.now(), w);
    trail = [...trail, now].slice(-40);
    return selectMode(id);
  }
  let back = trail.pop();
  while (back && (w.never(back) || back === now)) back = trail.pop();
  if (back) return selectMode(back);
  const list = OCEAN_SONGS.filter((id) => id === now || !w.never(id)), i = list.indexOf(now);
  selectMode(list[i < 0 ? 0 : (i - 1 + list.length) % list.length]);
}
export const previousSong = (): void => nextSong(-1);
/** The next song, or the one before: of the sixteen in the Sea and on the ride, in the ocean of all eighteen without the ones you never want. */
export function nextSong(dir: 1 | -1 = 1): void {
  // Where whole songs play, the next one of them.
  const real = realById(heardSong()), list = real ? realOf(real.home).filter((r) => r.id === real.id || !isNever(r.id)) : [];
  if (real && list.length > 1) return selectMode(list[(list.indexOf(real) + dir + list.length) % list.length].id);
  if (inOcean()) return nextInOcean(dir);
  const i = STAGE_IDS.indexOf(state.modeId);
  selectMode(STAGE_IDS[i < 0 ? 0 : (i + dir + STAGE_IDS.length) % STAGE_IDS.length]);
}
function updateMediaSession(): void {
  const ms = navigator.mediaSession;
  if (!ms) return;
  const m = modeById(state.modeId), real = state.onBreak || state.label || state.sessionId ? undefined : realById(heardSong());
  try {
    ms.metadata = new MediaMetadata({
      title: real ? real.name : state.onBreak ? `${m.name} · break` : state.label ?? (state.sessionId ? sessionById(state.sessionId)?.name ?? m.name : m.name),
      artist: real?.by ?? 'Lull',
      album: m.tagline,
      artwork: [{ src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }],
    });
    ms.playbackState = state.playing ? 'playing' : 'paused';
  } catch { /* ignore */ }
}

/** The next whole song has begun. One you chose hands over to it. */
function trackBegins(track: string | null): void {
  const next = !!track && !!realById(state.modeId) && state.modeId !== track;
  set({ track, ...(next && { modeId: track! }) });
  if (next) { settings.set({ lastMode: track! }); player.goesOn(track!); }
  updateMediaSession();
}

let booted = false;
export function boot(): void {
  if (booted) return;
  booted = true;
  player.onTrack = trackBegins;
  player.refused = isNever;
  player.mixOf = (id) => ({ mix: mixFor(id, settings.get()), trims: savedMix(id, settings.get()).trims });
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
      ms.setActionHandler('nexttrack', () => nextSong());
      ms.setActionHandler('previoustrack', () => nextSong(-1));
    } catch { /* ignore */ }
  }
  window.addEventListener('pagehide', () => finishRun());
  player.onWatch = settings.get().alarm.on;
  window.addEventListener('visibilitychange', () => player.carryOn());
  // Only the end of a touch may start sound on a phone.
  for (const n of ['pointerup', 'touchend', 'click', 'keydown'] as const) window.addEventListener(n, bringBack, true);
  if (onPhone) meetPhone();
}

function meetPhone(): void {
  const withTimer = (id: string, minutes = 0) => void play(id).then(() => { if (minutes > 0) setTimer('fixed', minutes); });
  answerPhone({
    play: withTimer,
    pick: selectMode,
    session: (id: string, minutes?: number) => void startSession(id, minutes || undefined),
    say: (words: string) => void startPrompt(words),
    sleep: () => withTimer('sleep', 90),
    toggle,
    next: () => { nextSong(); if (!state.playing && !state.starting) void play(); },
    pause,
    stop: () => { pause(); setTimer('none'); },
    carryOn: () => player.carryOn(),
    heart: (bpm: number) => { if (stopHeart) { set({ heartRate: bpm }); recompute(); } },
  });
  let last = '';
  const share = () => {
    const m = modeById(state.modeId);
    const now = { id: m.id, name: state.label ?? realById(heardSong())?.name ?? m.name, line: m.tagline, palette: m.palette, playing: state.playing,
      phase: state.onBreak ? 'Break' : undefined, endsAt: state.timerEndsAt || state.phaseEndsAt, stopsAt: state.timerEndsAt };
    // Siri or a widget can start the music before anyone has pressed Start.
    if (state.playing && !settings.get().onboarded) settings.set({ onboarded: true, gardenHints: true });
    const key = JSON.stringify(now);
    if (key !== last) { last = key; void tellPhone('state', now); }
  };
  subs.add(share);
  share();
  const { alarm } = settings.get();
  if (alarm.on) void tellPhone('alarm', alarm);
}
