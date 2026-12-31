// Whole songs, one after the other, round and round. A song is stored in files of about forty seconds that share half a
// second with the next one. Both hold the same sound there, so nobody hears where one file ends: the song is heard
// exactly as its artist made it, and a phone never holds more than two short files of it.
import type { BedPiece } from './beds';

/** One song, its files in order. */
export interface Track { id: string; pieces: BedPiece[] }
/** `any`: the place begins with another song each time. Without it, with the first. */
export interface Reel { tracks: Track[]; any?: boolean }

/** Seconds: two files of the same song share so much, and the last breath of a song lies under the beginning of the next. */
export const SEAM = .5, TURN = 1.5;
/** This file goes on where the other one ends. */
export const joins = (now: BedPiece, next: BedPiece): boolean => !!now.goes && now.goes === next.file;

/** Names the song in every one of its files, and which file comes after it. */
export const track = (id: string, files: readonly BedPiece[]): Track => ({ id, pieces: files.map((p, i) => ({ ...p, track: id, goes: files[i + 1]?.file })) });

export class Round {
  private readonly all: BedPiece[];
  private at: number;
  /** `refused`: a song nobody wants to hear again is left out, as long as there is another one. */
  constructor({ tracks, any }: Reel, random: () => number = Math.random, private refused: (track: string) => boolean = () => false) {
    this.all = tracks.flatMap((t) => t.pieces);
    const open = tracks.filter((t) => !refused(t.id)), first = (any && open.length ? open : tracks)[any ? Math.floor(random() * (open.length || tracks.length)) : 0];
    this.at = this.all.indexOf(first.pieces[0]) - 1;
  }
  /** Everything from the next file on, once round. */
  get coming(): BedPiece[] {
    const { all } = this, n = all.length, list = Array.from({ length: n }, (_, i) => all[(this.at + 1 + i + n) % n]);
    const now = all[this.at]?.track, open = list.filter((p) => p.track === now && !!all[this.at]?.goes || !this.refused(p.track!));
    return open.length ? open : list;
  }
  next(): BedPiece { const p = this.coming[0]; this.at = this.all.indexOf(p); return p; }
  /** Go on after this file. */
  stand(p: BedPiece): void { this.at = this.all.indexOf(p); }
  /** This file could not be had: it is next again. */
  back(p: BedPiece): void { this.at = this.all.indexOf(p) - 1; }
}
