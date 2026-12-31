// "Keep all songs on this phone": what to fetch, in which order, whether now is a good moment, and the fetching itself, one by one.
// The songs lie in their own cache, `lull-songs`, which a new version of Lull leaves alone (public/sw.js). In the iPhone app they are already inside.
import { useSyncExternalStore } from 'react';
import { GUEST_SONGS } from '../core/guests';
import { PARTED_SONGS } from '../core/parted';
import { withReal } from '../core/real';
import { bedUrl, type BedFile, type BedPiece } from '../audio/beds';
import { bedId, readFeedback } from '../core/auditions';
import { settings } from '../state/store';
import { book } from './nights';

export type Want = 'loved' | 'all';
type Piece = BedPiece & { seconds?: number };

/** The recordings weigh about this much, in bytes a second. The list says how long they are; the true size is known once they are here. */
export const SECOND = 9415;
export const sizeOf = (pieces: Piece[]): number => pieces.reduce((a, p) => a + (p.seconds ?? p.end) * SECOND, 0);
export const megabytes = (bytes: number): string => `${Math.max(1, Math.round(bytes / 1e6))} MB`;

/** A song you gave a heart, or one of whose recordings you love. */
export const isLoved = (id: string, pieces: BedPiece[], hearts: string[], love: (file: string) => boolean): boolean => hearts.includes(`m:${id}`) || pieces.some((p) => love(p.file));
/** What to fetch: the songs you love first, then the ones you played lately, then the rest. */
export function planOf(songs: BedFile['songs'], want: Want, hearts: string[], recents: string[], love: (file: string) => boolean): BedPiece[] {
  const ids = Object.keys(songs), loved = ids.filter((id) => isLoved(id, songs[id].pieces, hearts, love)), late = recents.filter((k) => k.startsWith('m:') && songs[k.slice(2)]).map((k) => k.slice(2));
  const all = want === 'loved' ? loved : [...new Set([...loved, ...late, ...ids])], seen = new Set<string>();
  return all.flatMap((id) => songs[id].pieces.filter((p) => !seen.has(p.file) && seen.add(p.file)));
}

/** What a browser tells about its connection. Many tell nothing. */
export interface Net { online: boolean; type?: string; saveData?: boolean }
/** `asked`: a finger has just said so, knowing it may cost. `byItself`: it goes on from last time, nobody touched anything. */
export function mayFetch(net: Net, asked: boolean, byItself: boolean, phone: boolean): 'yes' | 'ask' | 'off' {
  if (!net.online) return 'off';
  if (net.saveData || net.type === 'cellular' || net.type === 'bluetooth' || net.type === 'wimax') return asked ? 'yes' : 'ask';
  // A phone that does not say how it is connected goes on by itself only after a touch.
  return byItself && phone && !net.type ? 'ask' : 'yes';
}
/** Whether it fits, with some room left for everything else. No answer from the browser: try. */
export const fits = (bytes: number, space?: { quota?: number; usage?: number }): boolean => !space?.quota || bytes * 1.05 + 20e6 < space.quota - (space.usage ?? 0);

/** asking: only mobile data here, or nobody knows. off: no internet at the moment. */
export type State = 'none' | 'going' | 'stopped' | 'asking' | 'off' | 'full' | 'done';
export interface Kept { ready: boolean; state: State; want: Want; /** Bytes. */ here: number; all: number; free?: number; /** What each choice weighs altogether. */ sizes: Record<Want, number> }

const CACHE = 'lull-songs', phone = () => typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches;
export const canKeep = (): boolean => typeof caches !== 'undefined';
let now: Kept = { ready: false, state: 'none', want: 'all', here: 0, all: 0, sizes: { loved: 0, all: 0 } }, stop: AbortController | null = null, songs: BedFile['songs'] | null = null;
const subs = new Set<() => void>(), set = (p: Partial<Kept>) => { now = { ...now, ...p }; subs.forEach((f) => f()); };
const watch = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const kept = (): Kept => now;
export const useKept = (): Kept => useSyncExternalStore(watch, () => now, () => now);

const net = (): Net => { const c = (navigator as Navigator & { connection?: { type?: string; saveData?: boolean } }).connection; return { online: navigator.onLine !== false, type: c?.type, saveData: c?.saveData }; };
const loves = () => { const said = readFeedback(); return (file: string) => said.get(bedId(file))?.vote === 'Love'; };
const wanted = (want: Want) => { const { favorites, recents } = settings.get(); return planOf(songs!, want, favorites, recents, loves()); };
const whole = (u: string) => new URL(u, location.href).href;

/** Looks what is already here, and throws away recordings that no song uses any more. */
async function look(want: Want): Promise<{ missing: BedPiece[] }> {
  songs ??= { ...GUEST_SONGS, ...PARTED_SONGS, ...withReal(((await (await fetch(`${import.meta.env.BASE_URL}beds/beds.json`)).json()) as BedFile).songs) };
  const cache = await caches.open(CACHE), here = new Set((await cache.keys()).map((r) => r.url)), known = new Set(Object.values(songs).flatMap((s) => s.pieces.map((p) => whole(bedUrl(p)))));
  for (const url of here) if (!known.has(url)) { here.delete(url); await cache.delete(url); }
  const pieces = wanted(want), missing = pieces.filter((p) => !here.has(whole(bedUrl(p)))), all = sizeOf(pieces);
  set({ ready: true, want, all, here: all - sizeOf(missing), sizes: { loved: sizeOf(wanted('loved')), all: sizeOf(wanted('all')) } });
  return { missing };
}

/** The recorded instruments are small and belong to every song. The service worker keeps them as they pass by. */
async function instruments(signal: AbortSignal): Promise<void> {
  const base = `${import.meta.env.BASE_URL}samples/`, list = await (await fetch(`${base}bank.json`, { signal })).json() as { instruments: Record<string, { file: string }[]> };
  await Promise.all(Object.values(list.instruments).flat().map(async (z) => (await fetch(base + z.file, { signal })).arrayBuffer()));
}

/** Fetches what is missing, one after the other. `asked`: also on mobile data. */
export async function keep(want: Want, { asked = false, byItself = false } = {}): Promise<void> {
  if (stop) return;
  const mine = stop = new AbortController(), { signal } = mine; book.set({ keep: want }); set({ state: 'going', want });
  const end = (state: State) => { if (stop === mine) { stop = null; set({ state }); } };
  try {
    const { missing } = await look(want), cache = await caches.open(CACHE), room = await navigator.storage?.estimate?.().catch(() => undefined);
    if (!missing.length) return end('done');
    const may = mayFetch(net(), asked, byItself, phone()); if (may !== 'yes') return end(may === 'ask' ? 'asking' : 'off');
    if (!fits(sizeOf(missing), room)) { set({ free: Math.max(0, (room?.quota ?? 0) - (room?.usage ?? 0)) }); return end('full'); }
    // Asked for once, the browser does not clear the songs away when space gets short.
    void navigator.storage?.persist?.().catch(() => false);
    if (!byItself) await instruments(signal);
    for (const p of missing) {
      // On the way out of the house the phone may change to mobile data.
      if (mayFetch(net(), asked, false, phone()) !== 'yes') return end('asking');
      // The mark tells the service worker to stay out of it: the song is kept here, once.
      const res = await fetch(bedUrl(p), { signal, cache: 'no-store', headers: { 'x-keep': '1' } });
      if (!res.ok) throw new Error(`${p.file}: ${res.status}`);
      await cache.put(whole(bedUrl(p)), res); if (signal.aborted) return;
      set({ here: Math.min(now.all, now.here + sizeOf([p])) });
    }
    end('done');
  } catch (e) { if (!signal.aborted) end((e as Error)?.name === 'QuotaExceededError' ? 'full' : 'off'); }
}
export function rest(): void { stop?.abort(); stop = null; set({ state: 'stopped' }); }
/** Takes the songs off this device again. They still play with internet. */
export async function forget(): Promise<void> { stop?.abort(); stop = null; book.set({ keep: 'none' }); await caches.delete(CACHE); await look(now.want).catch(() => {}); set({ state: 'none' }); }

/** Once per visit: goes on where it was, or only looks. */
let begun = false;
export async function resume(): Promise<void> {
  if (begun || !canKeep()) return; begun = true;
  const { keep: want } = book.get();
  if (want === 'none') await look('all').catch(() => { begun = false; }); else await keep(want, { byItself: true });
}
/** The internet is back: whatever waited for it goes on. */
export const goOn = (): void => { if (now.state === 'off' && book.get().keep !== 'none') void keep(now.want, { byItself: true }); };
