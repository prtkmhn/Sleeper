import type { Stage, StageInstrument } from '../core/stage';
import type { Part } from '../core/types';

export const keys: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, Bb: 10 };
const scales: Record<string, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10],
  'major pentatonic': [0, 2, 4, 7, 9], 'minor pentatonic': [0, 3, 5, 7, 10],
  // No third, so it sits as well over a dark recording as over a bright one.
  suspended: [0, 2, 5, 7, 9],
  dorian: [0, 2, 3, 5, 7, 9, 10], lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10],
};

export function scoreFor(stage: Stage) {
  const instruments: Partial<Record<Part, StageInstrument>> = {};
  for (const { part, instrument } of stage.cast) instruments[part] = instrument;
  const order = [...new Set([...stage.intro.order, ...stage.cast.map(c => c.part)])].filter(k => instruments[k]);
  return { instruments, order, root: 48 + keys[stage.key], scale: scales[stage.scale], bpm: stage.tempo.start };
}

export function tempoAt(stage: Stage, seconds: number, scale = 1, cadence?: number) {
  const t = stage.tempo;
  const progress = Math.max(0, Math.min(1, seconds / (60 * (t.overMinutes ?? 1))));
  const base = t.follows && cadence ? cadence : t.start + ((t.end ?? t.start) - t.start) * progress;
  return Math.max(t.min ?? 0, Math.min(t.max ?? Infinity, base * Math.max(0.8, Math.min(1.25, scale))));
}

export function breathAt(stage: Stage, seconds: number) {
  if (!stage.breath) return 0;
  const { inSeconds: a, outSeconds: b } = stage.breath;
  const t = seconds % (a + b);
  return 0.5 - 0.5 * Math.cos(Math.PI * (t < a ? t / a : (a + b - t) / b));
}

export function subdivision(stage: Stage, index: number) {
  return 0.5 + (index % 2 ? -1 : 1) * (stage.swing ?? 0);
}

// Eighth-note positions in a question and its answer. Each keeps its contour
// when the harmony changes. Leave space at the end for the next animal.
export const motifs: Record<string, [number[], number[], number[], number[]]> = {
  //           calls          contour             answer       harmonic degrees
  sleep:       [[0],          [3, 2, 1, 0],       [8],         [0, 0, 3, 2]],
  lullaby:     [[0, 8],       [4, 3, 2, 0, 1, 2], [14],        [0, 3, 1, 0]],
  hibernation: [[2],          [4, 2, 1, 0],       [],          [0, 0, 3, 0]],
  odyssey:     [[0, 6],       [0, 2, 4, 3],       [9, 14],     [0, 1, 5, 4]],
  study:       [[0, 3, 10],   [2, 4, 5, 2],       [13],        [0, 5, 1, 4]],
  relax:       [[0, 4, 7],    [2, 3, 1],          [12],        [0, 1, 3, 0]],
  rain:        [[5],          [4, 2, 1],          [14],        [0, 5, 2, 6]],
  nature:      [[0, 2, 5],    [0, 1, 4, 2],       [8, 11, 14], [0, 6, 3, 0]],
  focus:       [[0, 5],       [0, 2, 3, 2],       [4, 10],     [0, 3, 2, 1]],
  deeperfocus: [[],           [0, 4, 2, 6],       [3, 11],     [0, 2, 3, 6]],
  uplift:      [[0, 4, 7],    [0, 2, 4, 5, 7],    [12],        [0, 3, 6, 0]],
  recovery:    [[8],          [3, 2, 0],          [],          [0, 2, 1, 0]],
  move:        [[2],          [0, 4, 2, 5, 7, 4], [10],        [0, 4, 5, 3]],
  wake:        [[0, 4, 6, 8], [0, 1, 2, 4],       [14],        [0, 3, 5, 4]],
  ocean:       [[8],          [0, 2, 1, 0],       [],          [0, 2, 3, 0]],
  skipping:    [[3, 5],       [0, 3, 4, 2],       [11],        [0, 2, 3, 1]],
  journey:     [[0, 6],       [0, 1, 3, 2, 4],    [10, 13],    [0, 3, 2, 0]],
  ice:         [[2],          [4, 2, 3, 1],       [10],        [0, 3, 4, 1]],
  fire:        [[4],          [2, 1, 0],          [],          [0, 1, 0, 3]],
};

interface Arrangement {
  /** Eighth notes per phrase. Recovery is a complete four-in, six-out breath. */
  span: number;
  /** How many phrases a held root or chord lasts. */
  sustain: number;
  /** Octave of the main line relative to the stage key. */
  octave: number;
  /** Length of the lead note in beats. */
  length: number;
  /** Percussion or a repeated bass figure. */
  pulse: number[];
}

export const arrangements: Record<string, Arrangement> = {
  sleep:       { span: 16, sustain: 4, octave: -1, length: 4,    pulse: [] },
  lullaby:     { span: 32, sustain: 3, octave:  1, length: 2,    pulse: [] },
  hibernation: { span: 16, sustain: 4, octave: -1, length: 3,    pulse: [] },
  odyssey:     { span: 16, sustain: 2, octave:  0, length: 2.7,  pulse: [] },
  study:       { span: 16, sustain: 2, octave:  0, length: 1.35, pulse: [0, 6, 11] },
  relax:       { span: 16, sustain: 2, octave:  0, length: 2.5,  pulse: [] },
  rain:        { span: 16, sustain: 3, octave:  0, length: 1,    pulse: [] },
  nature:      { span: 16, sustain: 2, octave:  1, length: 1.6,  pulse: [] },
  focus:       { span: 16, sustain: 1, octave:  0, length: 1.5,  pulse: [] },
  deeperfocus: { span: 16, sustain: 2, octave:  0, length: 1.25, pulse: [0, 8, 12] },
  uplift:      { span: 16, sustain: 2, octave:  0, length: 1.8,  pulse: [0, 8] },
  recovery:    { span: 20, sustain: 1, octave:  0, length: 3,    pulse: [] },
  move:        { span: 16, sustain: 4, octave:  1, length: 1.2,  pulse: [0, 4, 8, 12] },
  wake:        { span: 16, sustain: 2, octave:  1, length: 2.8,  pulse: [] },
  ocean:       { span: 16, sustain: 2, octave:  0, length: 3.5,  pulse: [] },
  skipping:    { span: 16, sustain: 3, octave:  1, length: 0.7,  pulse: [0, 6] },
  // A heart: two beats close together, then a rest.
  journey:     { span: 16, sustain: 2, octave:  0, length: 2.6,  pulse: [0, 2, 8, 10] },
  ice:         { span: 16, sustain: 3, octave:  0, length: 3.5,  pulse: [] },
  fire:        { span: 16, sustain: 4, octave: -1, length: 3.5,  pulse: [] },
};

export type SongSection = 'start' | 'grow' | 'big' | 'settle';
export interface SongMoment { energy: number; section: SongSection; pass: number }
type Key = [seconds: number, energy: number, section: SongSection];
/** keys: where the song is going. loop: the key it returns to at the end (none = it stays at the last one).
 *  fade: minutes over which a loop loses most of its energy, for the songs that end in sleep. */
interface SongShape { keys: Key[]; loop?: number; fade?: number }

// How each song moves. Energy .5 is the arrangement as written; less thins it, more fills it.
export const songs: Record<string, SongShape> = {
  // Only sinks, and never comes back up.
  sleep: { keys: [[0, 0.42, 'start'], [28, 0.58, 'grow'], [80, 0.6, 'big'], [240, 0.42, 'settle'], [900, 0.24, 'settle'], [2400, 0.08, 'settle']] },
  // Rocks like a cradle.
  lullaby: { keys: [[0, 0.35, 'start'], [22, 0.55, 'grow'], [44, 0.78, 'big'], [66, 0.42, 'settle'], [88, 0.55, 'grow']], loop: 1, fade: 25 },
  // Nearly flat: slow glows on one drone.
  hibernation: { keys: [[0, 0.36, 'start'], [40, 0.48, 'grow'], [110, 0.62, 'big'], [180, 0.4, 'settle'], [240, 0.48, 'grow']], loop: 1, fade: 60 },
  odyssey: { keys: [[0, 0.35, 'start'], [28, 0.6, 'grow'], [62, 0.92, 'big'], [96, 0.48, 'settle'], [124, 0.6, 'grow']], loop: 1 },
  // Rises, then holds steady.
  study: { keys: [[0, 0.35, 'start'], [24, 0.52, 'grow'], [60, 0.72, 'big'], [120, 0.58, 'settle'], [180, 0.62, 'settle'], [240, 0.52, 'grow']], loop: 1 },
  focus: { keys: [[0, 0.34, 'start'], [22, 0.52, 'grow'], [52, 0.86, 'big'], [84, 0.62, 'settle'], [150, 0.66, 'settle'], [180, 0.6, 'grow'], [212, 0.86, 'big']], loop: 2 },
  // Climbs in steps.
  deeperfocus: { keys: [[0, 0.3, 'start'], [24, 0.45, 'grow'], [54, 0.45, 'grow'], [60, 0.62, 'grow'], [108, 0.62, 'grow'], [114, 0.8, 'grow'], [168, 0.8, 'grow'], [174, 0.96, 'big'], [290, 0.94, 'settle'], [320, 0.62, 'grow']], loop: 4 },
  relax: { keys: [[0, 0.38, 'start'], [24, 0.6, 'grow'], [48, 0.74, 'big'], [84, 0.36, 'settle'], [120, 0.6, 'grow']], loop: 1, fade: 25 },
  // The rain comes and goes.
  rain: { keys: [[0, 0.2, 'start'], [26, 0.48, 'grow'], [70, 0.8, 'big'], [130, 0.34, 'settle'], [170, 0.48, 'grow']], loop: 1 },
  // Weather passes: clear, storm, sun.
  nature: { keys: [[0, 0.35, 'start'], [28, 0.58, 'grow'], [70, 0.92, 'big'], [104, 0.4, 'settle'], [140, 0.58, 'grow']], loop: 1 },
  // Climb, rest, climb.
  uplift: { keys: [[0, 0.42, 'start'], [22, 0.7, 'grow'], [38, 0.52, 'grow'], [70, 1, 'big'], [104, 0.6, 'settle'], [126, 0.7, 'grow']], loop: 1 },
  // The breath leads here, so the song under it hardly moves.
  recovery: { keys: [[0, 0.4, 'start'], [30, 0.54, 'grow'], [80, 0.64, 'big'], [140, 0.42, 'settle'], [180, 0.54, 'grow']], loop: 1 },
  move: { keys: [[0, 0.5, 'start'], [16, 0.72, 'grow'], [48, 1, 'big'], [80, 0.66, 'settle'], [104, 0.72, 'grow']], loop: 1 },
  // Only rises.
  wake: { keys: [[0, 0.14, 'start'], [40, 0.36, 'grow'], [120, 0.62, 'grow'], [300, 0.9, 'big'], [600, 1, 'big']] },
  // Swells like the waves under it.
  ocean: { keys: [[0, 0.3, 'start'], [24, 0.5, 'grow'], [46, 0.8, 'big'], [72, 0.36, 'settle'], [96, 0.5, 'grow']], loop: 1 },
  // A burst, then calm water.
  skipping: { keys: [[0, 0.45, 'start'], [12, 0.6, 'grow'], [26, 1, 'big'], [44, 0.34, 'settle'], [62, 0.6, 'grow']], loop: 1 },
  // The eras shape it (shared/garden.json); this only lets it breathe.
  journey: { keys: [[0, 0.4, 'start'], [30, 0.55, 'grow'], [75, 0.72, 'big'], [120, 0.48, 'settle'], [160, 0.55, 'grow']], loop: 1 },
  // The light in the ice comes and goes with the clouds far above.
  ice: { keys: [[0, 0.34, 'start'], [32, 0.5, 'grow'], [84, 0.68, 'big'], [140, 0.4, 'settle'], [190, 0.5, 'grow']], loop: 1 },
  // An ember: it glows, and it sinks.
  fire: { keys: [[0, 0.36, 'start'], [36, 0.5, 'grow'], [96, 0.64, 'big'], [160, 0.4, 'settle'], [220, 0.5, 'grow']], loop: 1 },
};

/** The weather of a song, part by part: 0 clear, 1 the middle of it. The sound and the picture both read this. */
const weather: Record<string, Record<SongSection, number>> = {
  // It comes, it pours, it thins to drops.
  rain: { start: 0.5, grow: 0.75, big: 1, settle: 0.25 },
  // Clear, a storm goes over, the sun returns.
  nature: { start: 0, grow: 0, big: 1, settle: 0 },
};
export const weatherAt = (id: string | undefined, section: SongSection = 'start') => weather[id ?? '']?.[section] ?? 0;

/** The bed of a stage in this weather. Only songs that have weather change. */
export function weatherBed(id: string, bed: Readonly<Record<string, number>>, section: SongSection): Readonly<Record<string, number>> {
  if (!weather[id]) return bed;
  const w = weatherAt(id, section), clear = 1 - w;
  return id === 'rain'
    ? { ...bed, rain: (bed.rain ?? 0) * (0.65 + 0.55 * w), thunder: (bed.thunder ?? 0) * (0.4 + 2 * w * w) }
    // Birds stop singing when a storm comes over.
    : { ...bed, birds: (bed.birds ?? 0) * clear, rain: 0.6 * w, thunder: 0.5 * w, waves: (bed.waves ?? 0) * (1 + 0.5 * w) };
}

/** A repeatable random number, 0..1. */
export function chance(n: number) {
  let x = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
  x = Math.imul(x ^ x >>> 13, 0xc2b2ae35);
  return ((x ^ x >>> 16) >>> 0) / 4294967296;
}

/** Where the song is. Each time around the high and low points land a little differently. */
export function songAt(id: string, seconds: number, seed = 0): SongMoment {
  const { keys, loop, fade } = songs[id];
  const end = keys.length - 1;
  let t = Math.max(0, seconds), pass = 0;
  if (loop !== undefined && t > keys[end][0]) {
    const span = keys[end][0] - keys[loop][0];
    pass = Math.floor((t - keys[loop][0]) / span);
    t -= pass * span;
  }
  let i = 0;
  while (i < end && t >= keys[i + 1][0]) i++;
  const next = Math.min(end, i + 1);
  // The seam must agree from both sides, so the points a loop joins at stay put.
  const at = (k: number) => keys[k][1] + (k === end || k === loop || !k ? 0 : (chance(seed + pass * 31 + k) - 0.5) * 0.12);
  const x = next === i ? 0 : (t - keys[i][0]) / (keys[next][0] - keys[i][0]);
  let energy = at(i) + (at(next) - at(i)) * x * x * (3 - 2 * x);
  if (fade) energy *= 1 - 0.7 * Math.min(1, seconds / (fade * 60));
  return { energy: Math.max(0, Math.min(1, energy)), section: keys[i][2], pass };
}

/** What is heard and seen: the song, held back or filled out by the Tide (0 calm, .5 as written, 1 full). */
export function fullness(energy: number, tide: number) {
  return Math.max(0, Math.min(1, energy * (0.5 + tide) + (tide - 0.5) * 0.3));
}
