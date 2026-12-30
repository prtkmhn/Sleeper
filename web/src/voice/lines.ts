// The words, and the spoken files that belong to them. One file holds all lines of a set for one speaker, one small m4a after the other;
// lines.json says how long each of them is (scripts/voice.py makes both).
import words from './words.json';
import table from './lines.json';

export interface Spoken { t: string; /** Seconds of quiet after it, in a guide. */ rest?: number }
export interface Reading { id: string; kind: 'set' | 'guide'; name: string; say: string; lines: Spoken[] }
export const READINGS = words as Reading[];
export const readingById = (id: string): Reading | undefined => READINGS.find((r) => r.id === id);

export type Who = 'anna' | 'theo';
export const SPEAKERS: readonly (readonly [Who, string])[] = [['anna', 'Anna'], ['theo', 'Theo']];
type Table = Record<string, { v: string; lines: [bytes: number, seconds: number][] }>;
const TABLE = table as unknown as Table;

/** Minutes a guide takes from its first word to its last. */
export function minutesOf(r: Reading, who: Who): number {
  const t = TABLE[`${who}-${r.id}`]?.lines ?? [];
  return Math.max(1, Math.round(r.lines.reduce((a, l, i) => a + (l.rest ?? 0) + (t[i]?.[1] ?? l.t.length / 14), 0) / 60));
}
export const urlOf = (id: string, who: Who): string => `${import.meta.env.BASE_URL}voice/${who}-${id}.voice?v=${TABLE[`${who}-${id}`]?.v ?? ''}`;
/** Cuts a file into its lines. Rejects one that is not what it should be: half a file, or a page that says "not found". */
export function cut(all: ArrayBuffer, id: string, who: Who): ArrayBuffer[] {
  const t = TABLE[`${who}-${id}`]?.lines; if (!t?.length || t.reduce((a, l) => a + l[0], 0) !== all.byteLength) throw new Error(`${who}-${id} is not whole`);
  let at = 0; return t.map(([n]) => all.slice(at, at += n));
}
/** Once fetched they stay: the service worker keeps them (public/sw.js). */
export async function fetchLines(id: string, who: Who): Promise<ArrayBuffer[]> {
  const r = await fetch(urlOf(id, who)); if (!r.ok) throw new Error(`${who}-${id}: ${r.status}`);
  return cut(await r.arrayBuffer(), id, who);
}
