import type { Rng } from './rng';

export const midiToHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

/** MIDI note for a scale step (can be negative or past one octave). */
export function scaleNote(root: number, scale: number[], step: number): number {
  const n = scale.length;
  const oct = Math.floor(step / n);
  const idx = ((step % n) + n) % n;
  return root + oct * 12 + scale[idx];
}

/** A soft chord: degree, +2 and +4 scale steps, plus an added 9th-ish colour when the scale allows. */
export function chordNotes(root: number, scale: number[], degree: number, size = 4): number[] {
  const steps = [0, 2, 4, 6].slice(0, size);
  if (scale.length <= 2) return [scaleNote(root, scale, degree), scaleNote(root, scale, degree + 1)];
  return steps.map((s) => scaleNote(root, scale, degree + s));
}

/**
 * Next chord in the progression: usually the next one, sometimes a jump,
 * never the same chord twice. Keeps the music moving without looping.
 */
export function nextChordIndex(current: number, length: number, rng: Rng): number {
  if (length <= 1) return 0;
  if (rng.chance(0.7)) return (current + 1) % length;
  let j = rng.int(length - 1);
  if (j >= current) j += 1;
  return j;
}

/**
 * Pick a melody note near the previous one (stepwise motion feels calm),
 * inside the chord-friendly upper register.
 */
export function nextMelodyStep(prev: number, lo: number, hi: number, rng: Rng): number {
  const moves = [-2, -1, -1, 1, 1, 2, 0, 3, -3];
  let s = prev + rng.pick(moves);
  if (s < lo) s = lo + (lo - s);
  if (s > hi) s = hi - (s - hi);
  return Math.max(lo, Math.min(hi, s));
}
