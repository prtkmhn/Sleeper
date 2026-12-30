// The voice of the app: what it reads, who speaks, how loud, and that it goes with the music. It starts only by a touch, and it is never two.
import { useSyncExternalStore } from 'react';
import { player } from '../audio/player';
import { ENDING_MS, getSession, toggle } from '../state/session';
import { fetchLines, readingById, READINGS, SPEAKERS, type Who } from './lines';
import { loudFor, nearEnd, wayThrough } from './plan';
import { FIRST, Speaker, type Talk } from './speaker';

export interface VoiceState {
  /** What is being read: a set, a guide, or 'own'. Null: nobody speaks. */ on: string | null;
  who: Who; /** 0..1, .5 as measured. */ loud: number; /** What was read last. */ last: string | null;
  /** The files are on their way. */ coming: boolean; /** Why it does not speak, in plain words. */ trouble: string;
}
const KEY = 'lull.voice.v1';
function read(): Pick<VoiceState, 'who' | 'loud' | 'last'> {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<VoiceState>;
    return { who: SPEAKERS.some(([w]) => w === s.who) ? s.who! : 'anna', loud: typeof s.loud === 'number' && s.loud >= 0 && s.loud <= 1 ? s.loud : .5, last: typeof s.last === 'string' ? s.last : null };
  } catch { return { who: 'anna', loud: .5, last: null }; }
}
let state: VoiceState = { on: null, coming: false, trouble: '', ...read() };
const subs = new Set<() => void>(), watch = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
function set(p: Partial<VoiceState>): void {
  state = { ...state, ...p }; const { who, loud, last } = state;
  if ('who' in p || 'loud' in p || 'last' in p) try { localStorage.setItem(KEY, JSON.stringify({ who, loud, last })); } catch { /* a private window */ }
  subs.forEach((f) => f());
}
export const voice = (): VoiceState => state;
export const useVoice = (): VoiceState => useSyncExternalStore(watch, voice, voice);

export const NOT_HERE = 'The voice is not on this phone yet. Once there is internet it comes, and then it stays.';
/** Your own words come from their own place (own.ts), which hands them over when they are ready. */
export interface Own { lines: number; sound(i: number): Promise<ArrayBuffer> }

interface Live { id: string; who: Who; speaker: Speaker; rooms: BaseAudioContext | null; own?: Own; level: number }
let live: Live | null = null, turn = 0, clock = 0, off: (() => void) | undefined, heard = 0;

const near = () => { const s = getSession(); return nearEnd(Date.now(), s.timerKind === 'fixed' ? s.timerEndsAt : 0, s.timerMinutes, !!s.endingAt); };
/** With the bow, the volume of everything, and the last breath of the timer. */
const levelNow = () => loudFor(state.loud) * Math.min(1.2, player.loudness / .8);

/** Reads something, instead of whatever was read before. Call it inside the touch: the music starts with it when it was silent. */
export function speak(id: string, { own, from = 0 }: { own?: Own; from?: number } = {}): void {
  const reading = readingById(id); if (!reading && !own) return;
  quiet(); const mine = ++turn, { who } = state;
  const s = getSession(); if (!s.playing && !s.starting) toggle();
  const rests = own ? Array.from({ length: own.lines }, () => undefined) : reading!.lines.map((l) => l.rest);
  let files: Promise<ArrayBuffer[]> | undefined;
  const next = wayThrough(rests, reading?.kind === 'guide', from), talk: Talk = {
    near, next: () => fading() ? null : next(),
    sound: async (i) => own ? own.sound(i) : (await (files ??= fetchLines(id, who).catch((e) => { files = undefined; throw e; })))[i],
  };
  const speaker = new Speaker(talk, {
    end: () => { if (live?.speaker === speaker) stopVoice(); },
    trouble: () => { if (live?.speaker === speaker) { stopVoice(); set({ trouble: own ? 'These words could not be read. Try to make them again.' : NOT_HERE }); } },
  });
  live = { id, who, speaker, rooms: null, own, level: 0 }; set({ on: id, last: id, coming: !own, trouble: '' });
  // The other readings of this speaker follow quietly, so that all of it is here when the internet is not.
  if (!own) void (files = fetchLines(id, who)).then(() => { if (mine === turn) { set({ coming: false }); keepRest(who); } }, () => { files = undefined; if (mine === turn) set({ coming: false }); });
  heard = 0; clock ||= window.setInterval(tick, 500);
  // While the page sleeps behind a locked screen its clock is slow. The sound itself goes on telling the time.
  off ??= player.onTelemetry(() => { const t = performance.now(); if (t - heard > 400) { heard = t; tick(); } });
  tick();
}
/** The last third of the timer's fade belongs to the water alone. */
const fading = () => { const { endingAt } = getSession(); return !!endingAt && Date.now() - endingAt > ENDING_MS / 3; };

let wasEnding = false;
function tick(): void {
  if (!live) return; const s = getSession(), room = s.playing && player.state === 'running' ? player.voiceRoom() : null;
  if (s.endingAt) wasEnding = true; else if (s.playing) wasEnding = false;
  // The timer is over: good night. Only a pause waits for you.
  if (!s.playing && !s.starting && wasEnding) { wasEnding = false; stopVoice(); return; }
  if (!s.playing && s.audioError) { stopVoice(); return; }
  if (!room) { if (live.rooms && !s.playing) { live.speaker.halt(); live.rooms = null; } return; }
  const level = levelNow();
  if (live.rooms !== room.ctx) { const first = !live.level; if (live.rooms) live.speaker.halt(0); live.rooms = room.ctx; live.level = level; live.speaker.begin(room, level, first ? FIRST : 1.6); return; }
  if (Math.abs(level - live.level) > .004) { live.level = level; live.speaker.loud(level); }
  live.speaker.tick();
}
function quiet(): void {
  turn++; live?.speaker.halt(); live = null; clearInterval(clock); clock = 0; off?.(); off = undefined; wasEnding = false;
}
/** The voice goes, the music stays. */
export function stopVoice(): void { if (!live && !state.on) return; quiet(); set({ on: null, coming: false }); }
export function setLoud(v: number): void { set({ loud: Math.min(1, Math.max(0, v)) }); tick(); }
/** Somebody else speaks: the same reading goes on where it is. */
export function setWho(who: Who): void {
  if (who === state.who) return; set({ who });
  if (!live || live.own) return; const at = Math.max(0, live.speaker.line); speak(live.id, { from: at });
}
/** Only for the pages: is a word in the air? */
export const isSpeaking = (): boolean => !!live?.speaker.speaking;

let kept: Who | undefined;
function keepRest(who: Who): void {
  const net = (navigator as Navigator & { connection?: { saveData?: boolean; type?: string } }).connection;
  if (kept === who || !('serviceWorker' in navigator) || !navigator.serviceWorker?.controller || net?.saveData || net?.type === 'cellular') return; kept = who;
  void (async () => { for (const r of READINGS) if (r.id !== state.on) await fetchLines(r.id, who).catch(() => { kept = undefined; }); })();
}
