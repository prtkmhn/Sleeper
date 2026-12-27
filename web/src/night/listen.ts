// Who listens for snoring, and what the music does about it. On the iPhone the app listens (ios/Lull/Web/LullNight.swift), on a computer
// the page does (ear-worklet.ts). In a phone's browser nobody does: there an open microphone turns the music into a telephone call.
import { useSyncExternalStore } from 'react';
import { player } from '../audio/player';
import { can, listenOnPhone, onPhoneNews } from './bridge';
import earUrl from './ear-worklet.ts?worker&url';
import { Cover, Ear } from './snore';

export type Where = 'app' | 'page' | null;
export const where = (): Where => can.snore ? 'app' : typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof AudioWorkletNode !== 'undefined' && matchMedia('(pointer:fine)').matches && navigator.maxTouchPoints < 5 ? 'page' : null;

/** off: nothing listens. no: it may not. later: not from behind the lock screen, it tries again. on: it listens. */
export type Listening = 'off' | 'asking' | 'on' | 'no' | 'later';
let state: Listening = 'off', close: (() => void) | null = null, turn = 0;
const subs = new Set<() => void>(), set = (s: Listening) => { if (s === state) return; state = s; subs.forEach((f) => f()); };
export const listening = (): Listening => state;
export const useListening = (): Listening => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => state, () => state);

/** The microphone of a computer, without the filters that would take snoring for noise. */
async function openEar(heard: () => void): Promise<() => void> {
  const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }), quiet = () => mic.getTracks().forEach((t) => t.stop());
  let ctx: AudioContext | undefined;
  try {
    ctx = new AudioContext({ latencyHint: 'playback' }); await ctx.audioWorklet.addModule(earUrl);
    const node = new AudioWorkletNode(ctx, 'lull-ear', { numberOfInputs: 1, numberOfOutputs: 1 }), ear = new Ear();
    node.port.onmessage = (e: MessageEvent<[number, number]>) => { if (ear.push(e.data[0], e.data[1], player.telemetry.level)) heard(); };
    // Its way out is silent. It only has to be there for the browser to keep it running.
    ctx.createMediaStreamSource(mic).connect(node).connect(ctx.destination); void ctx.resume();
    const open = ctx; return () => { quiet(); node.port.onmessage = null; void open.close().catch(() => {}); };
  } catch (e) { quiet(); void ctx?.close().catch(() => {}); throw e; }
}

const cover = new Cover();
let snores = 0, told = 0, tick = 0;
const seconds = () => performance.now() / 1000;
function heard(): void {
  snores++; cover.heard(seconds());
  // A step a second is enough: the engine glides between them.
  if (!tick) tick = window.setInterval(() => { player.setCover(cover.at(seconds())); if (!cover.active) { clearInterval(tick); tick = 0; } }, 1000);
}
onPhoneNews({ heard: (what) => { if (what === 'snoring' && state === 'on') heard(); }, deaf: () => { if (state === 'on') set('later'); } });

/** Begins to listen. Asks for the microphone if nobody has yet, so the first time it belongs in a touch. */
export async function listen(): Promise<void> {
  if (state === 'on' || state === 'asking') return;
  const mine = ++turn, at = where(); if (!at) return; set('asking');
  try {
    if (at === 'app') { const said = await listenOnPhone(true); if (mine !== turn) { if (state === 'off') void listenOnPhone(false); return; } if (said === 'on') close = () => { void listenOnPhone(false); }; set(said); return; }
    const shut = await openEar(heard); if (mine !== turn) { shut(); return; } close = shut; set('on');
  } catch (e) { if (mine === turn) set((e as Error)?.name === 'NotAllowedError' ? 'no' : 'later'); }
}
/** The microphone is closed. A cover that is up stays until the music ends. */
export function hush(): void { turn++; close?.(); close = null; set('off'); }
/** The music has stopped: nothing is left to cover. */
export function uncover(): void { cover.drop(); player.setCover(0); clearInterval(tick); tick = 0; }
/** What was heard since this was asked last, for the note of the night. */
export function counted(): { snores: number; covers: number } { const c = { snores, covers: cover.times - told }; snores = 0; told = cover.times; return c; }
