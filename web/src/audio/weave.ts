// A song that never ends the same way: four real parts, each recorded on its own and in several takes, all over the same
// chords and to the same clock. Every 32 seconds one take of each part is laid together anew. The four stay apart all the
// way into the engine (dsp/hands.ts), so each animal holds exactly one of them.
import type { BedPiece } from './beds';

/** One round of chords. `takes`: for each part, deep to bright, the takes that fit it. */
export interface Chapter { id: string; takes: BedPiece[][] }

/** How often a part sits a round out. Never two at once, never the same one twice in a row. */
const REST = .16;
/** Rounds in the same chapter before another one has to come. */
const STAY = 2;

/** Channels: the first two are for finished recordings, then two for each of the four parts. */
export const PARTS = 4, CHANNELS = 2 + PARTS * 2;

export class Weave {
  private chapter?: Chapter;
  private stayed = 0;
  private rested = -1;
  private round = 0;
  /** When each take, and each laying of four, was last heard. */
  private last = new Map<BedPiece, number>();
  private heard = new Map<string, number>();
  constructor(readonly chapters: readonly Chapter[], private random: () => number = Math.random) {}

  /** How many different layings with all four parts there are. */
  get layings(): number { return this.chapters.reduce((sum, c) => sum + c.takes.reduce((all, t) => all * t.length, 1), 0); }

  next(): BedPiece {
    const now = ++this.round, { chapters } = this;
    // The first round is whole, so that every animal is heard once.
    let rest = now > 1 && this.random() < REST * PARTS ? Math.floor(this.random() * PARTS) : -1;
    if (rest === this.rested) rest = -1;
    this.rested = rest;
    const open = now === 1 ? chapters.slice(0, 1) : chapters.filter((c) => c !== this.chapter || this.stayed < STAY || chapters.length === 1);
    // A chapter with much that is still new comes more often than one that has been heard.
    const all = open.map((c) => this.choices(c, rest, now)), size = all.map((l) => l.filter((x) => !this.heard.has(x.id)).length + .01);
    let at = this.random() * size.reduce((x, y) => x + y, 0), k = 0;
    while (k < size.length - 1 && (at -= size[k]) > 0) k++;
    const chapter = open[k], fresh = all[k].filter((x) => !this.heard.has(x.id));
    // New if there is one, and then the one whose takes have been silent the longest; if all are known, the oldest.
    const best = fresh.length ? most(fresh, (x) => x.rested + this.random() * .3) : most(all[k], (x) => -this.heard.get(x.id)!);
    this.stayed = chapter === this.chapter ? this.stayed + 1 : 1; this.chapter = chapter;
    this.heard.set(best.id, now);
    for (const p of best.parts) if (p) this.last.set(p, now);
    const model = best.parts.find((p): p is BedPiece => !!p)!;
    return { ...model, file: best.id, gain: 1, parts: best.parts };
  }

  /** Every way to lay this chapter now. A take that is still ringing waits, as long as there is another one. */
  private choices(c: Chapter, rest: number, now: number): { id: string; parts: (BedPiece | null)[]; rested: number }[] {
    let ways: { parts: (BedPiece | null)[]; rested: number }[] = [{ parts: [], rested: 0 }];
    c.takes.forEach((takes, k) => {
      const age = (t: BedPiece) => now - (this.last.get(t) ?? -Infinity), quiet = takes.filter((t) => age(t) > 1), from = k === rest ? [null] : quiet.length ? quiet : takes;
      // The longest silent of a part counts 1, the one just heard 0.
      const order = [...takes].sort((x, y) => age(x) - age(y));
      ways = ways.flatMap((w) => from.map((t) => ({ parts: [...w.parts, t], rested: w.rested + (t ? order.indexOf(t) / Math.max(1, takes.length - 1) : 0) })));
    });
    return ways.map((w) => ({ ...w, id: name(w.parts) }));
  }
}
const most = <T>(list: readonly T[], worth: (x: T) => number): T => list.map((x) => [worth(x), x] as const).reduce((a, b) => b[0] > a[0] ? b : a)[1];
const name = (parts: readonly (BedPiece | null)[]) => parts.map((p) => p?.file ?? '-').join('+');

/** The four sounds side by side, two channels each. `gain` is each take's own. */
export function lay(sounds: readonly (AudioBuffer | null)[], parts: readonly (BedPiece | null)[], make: (channels: number, length: number, rate: number) => AudioBuffer = (numberOfChannels, length, sampleRate) => new AudioBuffer({ numberOfChannels, length, sampleRate })): AudioBuffer {
  const real = sounds.filter((s): s is AudioBuffer => !!s), out = make(PARTS * 2, Math.max(...real.map((s) => s.length)), real[0].sampleRate);
  sounds.forEach((s, k) => {
    if (!s) return;
    const gain = parts[k]?.gain ?? 1;
    for (let side = 0; side < 2; side++) {
      const from = s.getChannelData(Math.min(side, s.numberOfChannels - 1)), to = out.getChannelData(k * 2 + side);
      for (let i = 0; i < from.length; i++) to[i] = from[i] * gain;
    }
  });
  return out;
}
