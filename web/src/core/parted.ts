// Songs in four real parts. Each part was made on its own and in several takes over the same chords, so an animal holds
// exactly one instrument and the song is laid together anew every half minute (audio/weave.ts). They were made with a
// free music model (ACE-Step 1.5, MIT licence) along chords written here; nobody recorded them in a room.
import type { BedPiece, BedSong } from '../audio/beds';
import type { Chapter } from '../audio/weave';
import { welcome } from './guests';
import data from './parted.json';
import type { World } from './worlds';

interface Take { file: string; gain: number }
interface Written {
  id: string; name: string; home: string; key: string; tempo: number;
  /** What the four animals hold, deep to bright. */
  parts: [string, string, string, string];
  /** Seconds before and after a round in which two takes hand over. */
  lap: number; round: number;
  chapters: { id: string; /** Half steps above the key, one list per two seconds of the file. */ notes: number[][]; takes: Take[][] }[];
}
export interface Parted { id: string; name: string; home: string; parts: readonly string[]; song: BedSong }

/** Dark enough that half the rate holds all of it, at half the memory. */
const RATE = 24000;
const build = (w: Written): Parted => {
  const chapters: Chapter[] = w.chapters.map((c) => ({ id: c.id, takes: c.takes.map((takes) => takes.map(({ file, gain }): BedPiece => ({
    file: `../parted/${file}`, start: 0, end: w.lap * 2 + w.round, gain, rate: RATE, beat: { bpm: w.tempo, first: w.lap }, notes: c.notes,
  }))) }));
  return { id: w.id, name: w.name, home: w.home, parts: w.parts, song: { key: w.key, tempo: w.tempo, chapters, pieces: chapters.flatMap((c) => c.takes.flat()) } };
};
export const PARTED: Parted[] = (data as unknown as Written[]).map(build);
for (const p of PARTED) welcome(p, 'Four real parts, never the same twice');
export const PARTED_SONGS: Record<string, BedSong> = Object.fromEntries(PARTED.map((p) => [p.id, p.song]));

const names = new Map(PARTED.map((p) => [p.id, p.parts]));
/** What each animal holds in this song, deep to bright, where that is a real instrument. */
export const partNames = (song: string): readonly string[] | undefined => names.get(song);
export const partedSongs = (): World[] => [{ world: 'parted', name: 'Endless', songs: PARTED.map((p) => ({ id: p.id, name: p.name, why: p.parts.join(', ') })) }];
