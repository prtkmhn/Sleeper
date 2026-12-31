// Whole songs by real artists, free to use when they are named. A place that has them plays one after the other, and round
// again (audio/reel.ts). Nobody adds a note to them: the animals hold the deep, the warm, the singing and the bright part
// of the song itself (dsp/pieces.ts). The files and real.json come from scripts/real-songs.py.
import type { BedPiece, BedSong } from '../audio/beds';
import { track } from '../audio/reel';
import { welcome } from './guests';
import data from './real.json';
import { stageFor } from './stage';
import type { World } from './worlds';

export interface Real { id: string; name: string; by: string; home: string; license: string; url: string; seconds: number; pieces: BedPiece[] }
/** Where each licence can be read. */
export const LICENSES: Record<string, string> = {
  'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0/', 'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/', CC0: 'https://creativecommons.org/publicdomain/zero/1.0/',
};
export const REAL = data as unknown as Real[];
for (const r of REAL) welcome(r, 'By ' + r.by);

const known = new Map(REAL.map((r) => [r.id, r]));
export const realById = (id: string | null | undefined): Real | undefined => known.get(id ?? '');
/** The place whose music this song is: its own for a song of a place, else the song itself. */
export const placeOf = (id: string): string => known.get(id)?.home ?? id;
/** The places that play whole songs. */
export const HOMES: readonly string[] = [...new Set(REAL.map((r) => r.home))];
export const realOf = (place: string): Real[] => REAL.filter((r) => r.home === place);

/** Their notes are written from C, whatever key the song is in. */
const song = (from: Real[], any = false): BedSong => {
  const tracks = from.map((r) => track(r.id, r.pieces));
  return { key: 'C', tempo: 60, reel: { tracks, any }, pieces: tracks.flatMap((t) => t.pieces) };
};
/** What a place played before stays, as a song of its own. */
const before = (place: string) => 'old-' + place;
for (const place of HOMES) welcome({ id: before(place), name: 'Old ' + (stageFor(place)?.name ?? place), home: place }, 'What played here before');

/** A song you choose begins with itself and goes on with the others of its place. */
const REAL_SONGS: Record<string, BedSong> = Object.fromEntries([
  ...HOMES.map((place) => [place, song(realOf(place), true)] as const),
  ...REAL.map((r) => { const list = realOf(r.home), i = list.indexOf(r); return [r.id, song([...list.slice(i), ...list.slice(0, i)])] as const; }),
]);
/** The list of recordings with the whole songs in it. */
export const withReal = (songs: Record<string, BedSong>): Record<string, BedSong> =>
  ({ ...songs, ...Object.fromEntries(HOMES.filter((p) => songs[p]).map((p) => [before(p), songs[p]])), ...REAL_SONGS });

export const realSongs = (): World[] => [{ world: 'real', name: 'Real songs', songs: REAL.map((r) => ({ id: r.id, name: r.name, why: 'By ' + r.by })) }];
export const oldSongs = (): World[] => [{ world: 'before', name: 'Before', songs: HOMES.map((p) => ({ id: before(p), name: 'Old ' + (stageFor(p)?.name ?? p), why: 'What played here before' })) }];
