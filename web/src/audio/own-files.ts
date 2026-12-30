// Your own songs: files you picked, kept on this phone and nowhere else. The sound lies in the browser's database, what is
// known about it beside the settings. They are played, shared by the animals and joined without end like every recording.
import { welcome } from '../core/guests';
import { OCEAN_SONGS, stageFor } from '../core/stage';
import type { BedSong } from './beds';
import { hear, LONGEST } from './hear';

export interface OwnFile { id: string; name: string; home: string; song: BedSong }
const KEY = 'lull.own.v1', STORE = 'files', MARK = 'own:';
const plain = (e: string) => new Error(e);

function read(): OwnFile[] {
  try { const all: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(all) ? all.filter((f): f is OwnFile => typeof f?.id === 'string' && typeof f.name === 'string' && Array.isArray(f.song?.pieces)) : []; } catch { return []; }
}
let files = read();
const told = new Set<() => void>();
const know = (f: OwnFile) => welcome(f, 'A song of yours');
files.forEach(know);
function keep(next: OwnFile[]): void { localStorage.setItem(KEY, JSON.stringify(next)); files = next; told.forEach((f) => f()); }

export const ownFiles = (): OwnFile[] => files;
export const watchOwn = (f: () => void): (() => void) => { told.add(f); return () => { told.delete(f); }; };
/** What the player asks for: the song, and the sound of a piece of it. */
export const ownSong = (id: string): BedSong | undefined => files.find((f) => f.id === id)?.song;
export const isOwn = (file: string): boolean => file.startsWith(MARK);

const wait = <T>(r: IDBRequest<T>) => new Promise<T>((yes, no) => { r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
async function inStore<T>(mode: IDBTransactionMode, what: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const open = indexedDB.open('lull-own', 1); open.onupgradeneeded = () => { open.result.createObjectStore(STORE); };
  const db = await wait(open);
  try {
    const t = db.transaction(STORE, mode), done = new Promise<void>((yes, no) => { t.oncomplete = () => yes(); t.onabort = t.onerror = () => no(t.error); });
    const got = await wait(what(t.objectStore(STORE))); await done; return got;
  } finally { db.close(); }
}
export async function ownBytes(file: string): Promise<ArrayBuffer> {
  const bytes = await inStore<ArrayBuffer | undefined>('readonly', (s) => s.get(file.slice(MARK.length)));
  if (!bytes) throw plain('This song is not on this phone any more.');
  return bytes;
}

/** How long it is, before anything of it is unpacked: an hour of music unpacked would be too much for a phone. */
function secondsOf(file: File): Promise<number> {
  return new Promise((yes) => {
    const url = URL.createObjectURL(file), el = new Audio(), end = (s: number) => { clearTimeout(t); URL.revokeObjectURL(url); el.removeAttribute('src'); yes(s); }, t = setTimeout(() => end(NaN), 8000);
    el.preload = 'metadata'; el.onloadedmetadata = () => end(el.duration); el.onerror = () => end(NaN); el.src = url;
  });
}
/** The longer it is the less of its height is kept, so that it always fits into a phone. */
const rateFor = (s: number) => s <= 5 * 60 ? 44100 : s <= 8 * 60 ? 32000 : 24000;

/** `home`: the place whose water it is heard in when you are nowhere else. Rejects in plain words. */
export async function addOwnFile(file: File, home = 'relax'): Promise<{ id: string; name: string }> {
  const seconds = await secondsOf(file), long = 'This one is too long. Pick a song of up to twelve minutes.';
  if (seconds > LONGEST) throw plain(long);
  // Its length is not always told. Then its size has to do: twelve minutes of a good m4a or mp3 are about 30 MB.
  if (!Number.isFinite(seconds) && file.size > 30e6) throw plain(long);
  const rate = rateFor(Number.isFinite(seconds) ? seconds : LONGEST), bytes = await file.arrayBuffer().catch(() => { throw plain('This file could not be opened.'); });
  let sound: AudioBuffer;
  try { sound = await new OfflineAudioContext(2, 1, rate).decodeAudioData(bytes.slice(0)); } catch { throw plain('This file is not music that can be played here.'); }
  if (sound.duration > LONGEST + 1) throw plain(long);
  const piece = hear(Array.from({ length: Math.min(2, sound.numberOfChannels) }, (_, c) => sound.getChannelData(c)), sound.sampleRate);
  const place = OCEAN_SONGS.includes(home) ? home : 'relax', id = 'own-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name = file.name.replace(/\.[^.]+$/, '').replace(/[_\s]+/g, ' ').trim().slice(0, 60) || 'My song';
  const mine: OwnFile = { id, name, home: place, song: { key: 'C', tempo: stageFor(place)!.tempo.start, pieces: [{ file: MARK + id, ...piece }] } };
  try { await inStore('readwrite', (s) => s.put(bytes, id)); keep([mine, ...files]); }
  catch { void inStore('readwrite', (s) => s.delete(id)).catch(() => {}); throw plain('There is no room left for it on this phone.'); }
  // Asked for once, the browser does not clear it away when space gets short.
  void navigator.storage?.persist?.().catch(() => {});
  know(mine); return { id, name };
}
export function renameOwnFile(id: string, name: string): void {
  const to = name.trim().slice(0, 60); if (!to) return;
  const next = files.map((f) => f.id === id ? { ...f, name: to } : f), one = next.find((f) => f.id === id); if (one) know(one); keep(next);
}
/** Only the file here goes. Whoever plays it chooses another song first (state/own-songs.ts). */
export async function removeOwnFile(id: string): Promise<void> {
  keep(files.filter((f) => f.id !== id));
  await inStore('readwrite', (s) => s.delete(id)).catch(() => {});
}
