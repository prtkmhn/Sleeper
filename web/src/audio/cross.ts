// How two songs sound together while you cross from the place of one into the place of the other. Both stay equally loud
// together all the way. The bright half of the old one goes first, in the middle only the deep and dark of both is left, and
// the bright half of the new one opens last: so there are never two melodies. Where the keys or the beats do not fit, the
// two hardly overlap at all.
import type { BedPiece } from './beds';

/** Seconds a whole crossing takes at least, also when you race over the border; and a song somebody chose. */
export const CROSS = 9, CHOSEN = 3.5;
/** Hz: below this is what is left of a recording in the middle of a crossing, and of two that do not fit. */
const DARK = 480, DARKER = 320;
/** The four points where every recording says how much quieter it is without what lies above them (BedPiece.dark). */
export const POINTS = [320, 640, 1280, 2560];
const TOP = 24000, ROOM = 9;
const clamp = (v: number) => Math.max(0, Math.min(1, v)), ease = (t: number) => t * t * (3 - 2 * t);

export interface Heard { /** 0..1, before the recording's own level. */ level: number; /** Hz. */ cut: number }
/** The old one and the new one. `x`: how far across. `clash`: 0 they fit .. 1 not at all. */
export function crossing(x: number, clash: number): [Heard, Heard] {
  // Wide where they fit, narrow where they do not.
  const wide = 1 - .68 * clamp(clash), t = clamp((x - .5) / wide + .5) * Math.PI / 2;
  const dark = DARK * (DARKER / DARK) ** clamp(clash), open = (o: number) => dark * (TOP / dark) ** ease(clamp(o));
  return [{ level: Math.cos(t), cut: open(1 - x / .4) }, { level: Math.sin(t), cut: open((x - .6) / .4) }];
}

/** How much a recording has to come up so that it stays as loud as it was, now that nothing above `cut` is left. */
export function makeup(dark: readonly number[] | undefined, cut: number): number {
  if (!dark || cut >= POINTS[3] * 2) return 1;
  const at = Math.log2(cut / POINTS[0]), i = Math.max(0, Math.min(3, Math.floor(at))), a = dark[i], b = dark[i + 1] ?? 0;
  return 10 ** (Math.min(ROOM, a + (b - a) * clamp(at - i)) / 20);
}

const list = (p: BedPiece, second: number) => p.notes[Math.max(0, Math.min(p.notes.length - 1, Math.floor(second / 2)))] ?? [];
/** How badly two recordings go together from here on, 0..1: the notes they do not share, and two different beats. */
export function clashOf(a: BedPiece, keyA: number, from: number, b: BedPiece, keyB: number, start: number): number {
  let sum = 0;
  for (let i = 0; i < 6; i++) {
    const x = list(a, from + i * 2).map((n) => (n + keyA) % 12), y = list(b, start + i * 2).map((n) => (n + keyB) % 12);
    sum += x.length && y.length ? 1 - x.filter((n) => y.includes(n)).length / Math.min(x.length, y.length) : 0;
  }
  const beats = a.beat && b.beat && Math.abs(Math.log2(a.beat.bpm / b.beat.bpm)) > .015 ? .25 : 0;
  return clamp(sum / 6 + beats);
}
