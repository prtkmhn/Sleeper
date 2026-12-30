// "Your own words": the phone speaks what you typed, by itself. The voice is fetched once, checked byte for byte, and kept; each line is
// made once and then lies here as sound. Nothing you type leaves the phone. Loaded only by the Voice page.
import { useSyncExternalStore } from 'react';
import wasmUrl from 'phonon-tts/wasm/phonon_tts_bg.wasm?url';
import { SPEAKERS, type Who } from './lines';
import type { Ask, Told } from './own-worker';
import { speak, voice } from './voice';

// gradium/phonon-31m-en, Apache 2.0, always this very state of it.
const HUB = 'https://huggingface.co/gradium/phonon-31m-en/resolve/92741c5b07d085ff840e26fea8ce43110b87852f/';
const FILES = [
  ['model', 'model.q8.gguf', 64512352, 'a7d9aad2cd6dc66473f24a08bc6d2939030ef4d751ef82349361fbef3272dbae'],
  ['tokenizer', 'tokenizer.json', 277967, '691a00068fa7b989f2f3e5ae5daa2d1a5bb319f2d5360deafcfb19a8bb6e7936'],
  ['config', 'config.json', 4634, 'b5d0f88353638370d94035b7d73d7d6577c0554d78f8d7ecfd40490aae39ae85'],
] as const;
const ALL = FILES.reduce((a, f) => a + f[2], 0), CACHE = 'lull-own-voice', TEXT = 'lull.voice.own.v1';
/** About what comes over the line, in megabytes: the voice, and the small engine that is packed on its way. */
export const MEGABYTES = 68;
export const LONGEST = 240, MOST = 40;

export interface OwnState {
  /** look: not known yet. unable: this phone cannot. none: not fetched. fetching, here. */ voice: 'look' | 'unable' | 'none' | 'fetching' | 'here';
  /** 0..1 of the fetching. */ got: number; /** Lines made, of so many. Null: nothing is being made. */ making: { done: number; all: number } | null; trouble: string; text: string;
}
let state: OwnState = { voice: 'look', got: 0, making: null, trouble: '', text: readText() };
function readText(): string { try { return localStorage.getItem(TEXT) ?? ''; } catch { return ''; } }
const subs = new Set<() => void>(), watch = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const set = (p: Partial<OwnState>) => { state = { ...state, ...p }; subs.forEach((f) => f()); };
export const own = (): OwnState => state;
export const useOwn = (): OwnState => useSyncExternalStore(watch, own, own);
export function setText(text: string): void { set({ text, trouble: '' }); try { localStorage.setItem(TEXT, text); } catch { /* a private window */ } }

/** One breath each: every line of its own, and a long one cut where its sentences end. */
export function linesOf(text: string): string[] {
  const out: string[] = [];
  for (const row of text.split(/\n+/)) {
    let part = ''; const say = () => { const t = part.trim(); if (/[\p{L}\p{N}]/u.test(t)) out.push(t); part = ''; };
    for (const piece of row.replace(/\s+/g, ' ').match(/[^.!?…]+[.!?…]*["'”’)]*\s*|[.!?…]+/g) ?? []) {
      if (part && part.length + piece.length > LONGEST) say(); part += piece;
      while (part.length > LONGEST) { const at = part.lastIndexOf(' ', LONGEST), cut = at > 40 ? at : LONGEST, rest = part.slice(cut); part = part.slice(0, cut); say(); part = rest; }
    }
    say();
  }
  // A last sound breaks off less easily when the sentence has an end.
  return out.slice(0, MOST).map((t) => /[.!?…]["'”’)]*$/.test(t) ? t : t.replace(/[,;:–-]+$/, '') + '.');
}

/** The smallest program that needs what the voice needs (fixed-width SIMD). */
const SIMD = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
export const able = (): boolean => typeof WebAssembly === 'object' && WebAssembly.validate(SIMD) && typeof caches !== 'undefined' && typeof indexedDB !== 'undefined' && typeof Worker !== 'undefined' && !!globalThis.crypto?.subtle;
const whole = (u: string) => new URL(u, location.href).href;

/** Is the voice here already? Nothing is fetched. */
export async function look(): Promise<void> {
  if (state.voice === 'fetching') return; if (!able()) { set({ voice: 'unable' }); return; }
  try {
    const c = await caches.open(CACHE), here = await Promise.all(FILES.map(([, f]) => c.match(HUB + f))), all = here.every(Boolean); set({ voice: all ? 'here' : 'none' });
    // A new version of Lull brings a new engine: fetched while there is internet, for when there is none.
    if (all) void engine(c).catch(() => {});
  } catch { set({ voice: 'unable' }); }
}
/** A small file of Lull's own that the voice needs. It is kept beside the voice, so that it is there without internet; in the iPhone app it is always
 *  there and cannot be kept, which is no harm. */
async function part(c: Cache, path: string, signal?: AbortSignal): Promise<ArrayBuffer> {
  const url = whole(path), had = await c.match(url).catch(() => undefined); if (had) return had.arrayBuffer();
  const r = await fetch(url, { signal, headers: { 'x-keep': '1' } }); if (!r.ok) throw new Error(`${path} ${r.status}`);
  const bytes = await r.arrayBuffer(); await c.put(url, new Response(bytes.slice(0))).catch(() => {}); return bytes;
}
/** The engine. An older one goes. */
async function engine(c: Cache, signal?: AbortSignal): Promise<ArrayBuffer> {
  const bytes = await part(c, wasmUrl, signal), now = whole(wasmUrl); for (const k of await c.keys()) if (k.url.endsWith('.wasm') && k.url !== now) await c.delete(k);
  return bytes;
}
/** How somebody sounds: a quarter of a megabyte for each. */
const sound = (c: Cache, who: Who, signal?: AbortSignal) => part(c, `${import.meta.env.BASE_URL}voice/${who}.safetensors`, signal);
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((v) => v.toString(16).padStart(2, '0')).join('');

let stop: AbortController | null = null;
/** Fetches the voice, once. A finger has just said yes. */
export async function fetchVoice(): Promise<boolean> {
  if (stop || !able()) return false; const mine = stop = new AbortController(), { signal } = mine; set({ voice: 'fetching', got: 0, trouble: '' });
  try {
    const room = await navigator.storage?.estimate?.().catch(() => undefined);
    if (room?.quota && ALL * 1.2 + 20e6 > room.quota - (room.usage ?? 0)) throw new DOMException('', 'QuotaExceededError');
    void navigator.storage?.persist?.().catch(() => false);
    const c = await caches.open(CACHE); let got = 0, shown = 0; await engine(c, signal); for (const [w] of SPEAKERS) await sound(c, w, signal);
    for (const [, name, size, sum] of [...FILES].reverse()) {
      const url = HUB + name; if (await c.match(url)) { got += size; continue; }
      const r = await fetch(url, { signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok || !r.body) throw new Error(`${name} ${r.status}`);
      const all = new Uint8Array(size), read = r.body.getReader(); let at = 0;
      for (;;) { const { done, value } = await read.read(); if (done) break; if (at + value.length > size) throw new Error(name + ' is too long'); all.set(value, at); at += value.length; got += value.length; if (got / ALL - shown > .004) { shown = got / ALL; set({ got: shown }); } }
      if (at !== size || hex(await crypto.subtle.digest('SHA-256', all)) !== sum) throw new Error(name + ' is not what it should be');
      if (signal.aborted) throw new DOMException('', 'AbortError');
      await c.put(url, new Response(all));
    }
    set({ voice: 'here', got: 1 }); return true;
  } catch (e) {
    const name = (e as Error)?.name; if (name !== 'AbortError') console.warn('Voice:', e);
    set({ voice: 'none', got: 0, trouble: name === 'AbortError' || signal.aborted ? '' : name === 'QuotaExceededError' ? 'There is not enough room left on this phone.' : 'It did not arrive. Try again when the internet is good.' }); return false;
  } finally { if (stop === mine) stop = null; }
}
export function cancel(): void { stop?.abort(); worker?.end(); }
/** Takes the voice off this phone again. Lines that are ready stay and still sound. */
export async function forgetVoice(): Promise<void> { cancel(); await caches.delete(CACHE).catch(() => false); set({ voice: able() ? 'none' : 'unable', got: 0 }); }

// ---- the ready lines ----
const STORE = 'said', wait = <T>(r: IDBRequest<T>) => new Promise<T>((yes, no) => { r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
async function inStore<T>(mode: IDBTransactionMode, what: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const open = indexedDB.open('lull-said', 1); open.onupgradeneeded = () => { open.result.createObjectStore(STORE); }; const db = await wait(open);
  try { const t = db.transaction(STORE, mode), done = new Promise<void>((yes, no) => { t.oncomplete = () => yes(); t.onabort = t.onerror = () => no(t.error); }), got = await wait(what(t.objectStore(STORE))); await done; return got; } finally { db.close(); }
}
const keyOf = (who: Who, line: string) => `${who} ${line}`;
const missing = async (who: Who, lines: string[]) => { const have = new Set(await inStore('readonly', (s) => s.getAllKeys()) as string[]); return [...new Set(lines)].filter((l) => !have.has(keyOf(who, l))); };
/** Lines nobody wants any more make room. */
async function tidy(lines: string[]): Promise<void> {
  const want = new Set(SPEAKERS.flatMap(([w]) => lines.map((l) => keyOf(w, l)))); for (const k of await inStore('readonly', (s) => s.getAllKeys())) if (!want.has(k as string)) await inStore('readwrite', (s) => s.delete(k));
}

let worker: { end(): void } | null = null;
function make(who: Who, lines: string[]): Promise<boolean> {
  return new Promise((yes, no) => {
    const w = new Worker(new URL('./own-worker.ts', import.meta.url), { type: 'module' }); let saved: Promise<unknown> = Promise.resolve();
    const end = (ok: boolean, e?: unknown) => { w.terminate(); worker = null; if (e) no(e); else yes(ok); }; worker = { end: () => end(false) };
    w.onerror = (e) => end(false, new Error(e.message || 'worker'));
    w.onmessage = ({ data }: MessageEvent<Told>) => {
      if ('failed' in data) end(false, new Error(data.failed));
      else if ('i' in data) saved = saved.then(() => inStore('readwrite', (s) => s.put(data.sound, keyOf(who, lines[data.i])))).then(() => set({ making: { done: data.i + 1, all: lines.length } }));
      else if ('done' in data) saved.then(() => end(true), (e) => end(false, e));
    };
    void (async () => {
      const c = await caches.open(CACHE), of = async (f: string) => { const r = await c.match(HUB + f); if (!r) throw new Error(f + ' is gone'); return r.arrayBuffer(); };
      const files = { model: await of(FILES[0][1]), tokenizer: await of(FILES[1][1]), config: await of(FILES[2][1]), voice: await sound(c, who), wasm: await engine(c) };
      if (worker) w.postMessage({ files, lines } satisfies Ask, Object.values(files));
    })().catch((e) => end(false, e));
  });
}
/** Makes what is not ready yet. True when all of it is there. */
export async function prepare(who = voice().who): Promise<boolean> {
  const lines = linesOf(state.text); if (!lines.length || state.making) return false; set({ trouble: '' });
  try {
    const todo = await missing(who, lines);
    if (todo.length) { if (state.voice !== 'here') return false; set({ making: { done: 0, all: todo.length } }); if (!await make(who, todo)) { set({ making: null }); return false; } }
    set({ making: null }); void tidy(lines).catch(() => {}); return true;
  } catch (e) {
    const full = (e as Error)?.name === 'QuotaExceededError'; console.warn('Voice:', e);
    if (/ is gone$/.test((e as Error)?.message)) set({ voice: 'none' });
    set({ making: null, trouble: full ? 'There is not enough room left on this phone.' : 'This phone could not make these words. The other voices still work.' }); return false;
  }
}
/** Is every line ready, so that no voice is needed at all? */
export const ready = async (who = voice().who): Promise<boolean> => { const l = linesOf(state.text); return !!l.length && able() && !(await missing(who, l).catch(() => l)).length; };
/** Reads your words, round and round. Call it inside the touch. */
export function speakOwn(): void {
  const lines = linesOf(state.text), { who } = voice(); if (!lines.length) return;
  speak('own', { own: { lines: lines.length, sound: async (i) => { const b = await inStore<ArrayBuffer | undefined>('readonly', (s) => s.get(keyOf(who, lines[i]))); if (!b) throw new Error('not made'); return b; } } });
}
