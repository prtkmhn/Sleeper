// Your taste: what Lull learns about you, night by night. Every listener gets their own seed, so the music
// grows from a different place for each person, and five leanings (tempo, brightness, warmth, density,
// nature) that drift toward what helps you. Each night tries one small experiment around your leanings;
// the morning's result (how fast you fell asleep, how long you slept, your one-tap rating) pulls the
// leanings toward the experiments that worked. Mirrored in Swift (LullCore/Taste.swift); fixtures keep
// the two identical.
import { Rng } from './rng';
import type { LayerName, SoundParams } from './types';

export const TASTE_KEYS = ['tempo', 'brightness', 'warmth', 'density', 'nature'] as const;
const NATURE: LayerName[] = ['birds', 'stream', 'thunder', 'wind', 'rain', 'fire', 'waves', 'crickets'];
/** How far one night's experiment strays from your leanings. */
export const TASTE_SIGMA = 0.3;
const RATE = 0.5;

export interface Taste {
  /** Yours alone: the music's family. */
  seed: number;
  /** Nights learned from. */
  nights: number;
  /** -1..1 per TASTE_KEYS. */
  lean: number[];
  /** What an average night scores for you, 0..1. */
  baseline: number;
  /** Tonight's experiment, until the morning scores it. */
  trial: number[] | null;
}

export interface NightResult {
  /** Minutes from lights out to asleep. */
  latencyMin?: number;
  /** Minutes asleep. */
  asleepMin?: number;
  /** Morning tap: -1 rough, 0 okay, 1 rested. */
  rating?: number;
  /** Minutes listened, when nothing else is known. */
  listenedMin?: number;
}

const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
const clamp01 = (x: number): number => clamp(x, 0, 1);

export function newTaste(seed: number): Taste {
  return { seed: seed >>> 0 || 1, nights: 0, lean: [0, 0, 0, 0, 0], baseline: 0.5, trial: null };
}

/** The engine seed for tonight: your family, a new piece each night. */
export function nightSeed(t: Taste): number {
  return ((t.seed ^ Math.imul(t.nights + 1, 0x9e3779b9)) >>> 0) || 1;
}

/** Picks tonight's experiment (kept until it is learned from). */
export function planNight(t: Taste): Taste {
  if (t.trial) return t;
  const rng = new Rng(nightSeed(t));
  return { ...t, trial: TASTE_KEYS.map(() => rng.range(-TASTE_SIGMA, TASTE_SIGMA)) };
}

/** Leanings plus tonight's experiment. */
export function tasteNow(t: Taste): number[] {
  return t.lean.map((v, i) => clamp(v + (t.trial ? t.trial[i] : 0), -1, 1));
}

/** Shapes the soundscape toward you. A new listener hears the soundscape as designed. */
export function applyTaste(p: SoundParams, t: Taste): SoundParams {
  const v = tasteNow(t);
  if (v.every((x) => x === 0)) return p;
  const layers = { ...p.layers };
  for (const k of NATURE) if (layers[k] > 0) layers[k] = clamp01(layers[k] * (1 + 0.5 * v[4]));
  return {
    ...p,
    tempo: p.tempo * (1 + 0.1 * v[0]),
    brightness: clamp01(p.brightness + 0.12 * v[1]),
    warmth: clamp01(p.warmth + 0.12 * v[2]),
    density: clamp01(p.density + 0.12 * v[3]),
    layers,
  };
}

/** One number for the night, 0..1, or null when nothing is known. */
export function nightReward(r: NightResult): number | null {
  let sum = 0;
  let w = 0;
  if (r.rating !== undefined) { sum += 0.5 * ((clamp(r.rating, -1, 1) + 1) / 2); w += 0.5; }
  if (r.latencyMin !== undefined) { sum += 0.3 * clamp01(1 - (r.latencyMin - 5) / 40); w += 0.3; }
  if (r.asleepMin !== undefined) { sum += 0.2 * clamp01((r.asleepMin - 300) / 180); w += 0.2; }
  if (w === 0 && r.listenedMin !== undefined) { sum += 0.2 * clamp01(r.listenedMin / 30); w += 0.2; }
  return w === 0 ? null : sum / w;
}

/** The morning: leanings move toward experiments that beat your average night. */
export function learn(t: Taste, reward: number): Taste {
  const r = clamp01(reward);
  const adv = r - t.baseline;
  const lean = t.trial ? t.lean.map((v, i) => clamp(v + RATE * adv * (t.trial as number[])[i] / TASTE_SIGMA, -1, 1)) : t.lean;
  return { seed: t.seed, nights: t.nights + 1, lean, baseline: t.baseline * 0.7 + r * 0.3, trial: null };
}

const WORDS: [string, string][] = [
  ['slower', 'a little quicker'], ['darker', 'brighter'], ['cleaner', 'warmer'], ['sparser', 'fuller'], ['less nature', 'more nature'],
];

/** Up to three words for what Lull has learned you like, strongest first. */
export function describeTaste(t: Taste): string[] {
  const idx = t.lean.map((_, i) => i).filter((i) => Math.abs(t.lean[i]) > 0.15);
  idx.sort((a, b) => Math.abs(t.lean[b]) - Math.abs(t.lean[a]) || a - b);
  return idx.slice(0, 3).map((i) => WORDS[i][t.lean[i] > 0 ? 1 : 0]);
}
