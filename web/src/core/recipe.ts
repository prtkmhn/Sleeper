// Composed soundscapes: a few words become a brand new mode, not a pick from the list.
// A Recipe is the small, safe shape a language model writes (on the device: Chrome's built-in model on the web,
// Apple's Foundation Models on iPhone). recipeToMode turns it into a full ModeSpec, clamping every value, so a
// strange answer can never break the engine. sketchRecipe writes a recipe without any model, from the words
// alone, and is what plays when no model is available. Mirrored in Swift (ios/LullCore/Sources/LullCore/Recipe.swift).
import { clamp, clamp01 } from './context';
import { MODES, modeById } from './modes';
import { parsePrompt } from './sessions';
import type { InstrumentId, LayerName, ModeSpec } from './types';

export const RECIPE_SCALES: Record<string, number[]> = {
  'major pentatonic': [0, 2, 4, 7, 9],
  'minor pentatonic': [0, 3, 5, 7, 10],
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  'in sen': [0, 1, 5, 7, 10],
  hirajoshi: [0, 2, 3, 7, 8],
  'whole tone': [0, 2, 4, 6, 8, 10],
};
export const RECIPE_KEYS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const RECIPE_INSTRUMENTS: InstrumentId[] = ['piano', 'strings'];
export const RECIPE_REALMS = ['lagoon', 'coral', 'kelp', 'drift', 'ember', 'abyss', 'whales', 'cambrian', 'ediacara'];
/** Modes a recipe may grow from: the music and nature ones (not the tones). */
export const RECIPE_BASES = MODES.filter((m) => m.group === 'music' || m.group === 'nature').map((m) => m.id);
/** Layers a recipe can set; the rest come from its base mode. */
export const RECIPE_LAYERS: LayerName[] = ['pulse', 'arp', 'noise', 'rain', 'wind', 'waves', 'fire', 'vinyl', 'birds', 'stream', 'thunder', 'crickets'];

export interface Recipe {
  name: string;
  tagline: string;
  base: string;
  key: string;
  scale: string;
  tempo: number;
  chordSeconds: number;
  brightness: number;
  density: number;
  melody: string;
  sparkle: string;
  arp: string;
  pad: string;
  layers: Partial<Record<LayerName, number>>;
  realm: string;
  palette: string[];
}

/** Progressions by scale size, as scale degrees: they move slowly and come home. */
const PROGRESSIONS: Record<number, number[]> = { 5: [0, 3, 1, 4, 2], 6: [0, 2, 4, 1, 3], 7: [0, 5, 3, 4, 1] };

const HEX = /^#[0-9a-fA-F]{6}$/;

/** FNV-1a, for stable ids and keys from words. */
export function hashText(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

const pickOr = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  (typeof v === 'string' && (allowed as readonly string[]).includes(v) ? v : fallback) as T;
const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const text = (v: unknown, max: number, fallback: string): string => {
  const t = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
  return t.length ? t : fallback;
};

/** Turns any recipe, even a half-wrong one, into a mode the engine can play. */
export function recipeToMode(r: Partial<Recipe>): { mode: ModeSpec; realm: string; base: string } {
  const base = modeById(pickOr(r.base, RECIPE_BASES, 'relax'));
  const scaleName = pickOr(r.scale, Object.keys(RECIPE_SCALES), 'major pentatonic');
  const scale = RECIPE_SCALES[scaleName];
  const keyIdx = Math.max(0, RECIPE_KEYS.indexOf(pickOr(r.key, RECIPE_KEYS, 'D')));
  let root = 48 + keyIdx;
  if (root > 56) root -= 12;
  const tempo = clamp(num(r.tempo, base.tempo.base), 40, 140);
  const bright = clamp(num(r.brightness, base.brightness.base), 0.1, 0.9);
  const dens = clamp(num(r.density, base.density.base), 0.1, 0.9);
  const layers = { ...base.layers };
  for (const k of RECIPE_LAYERS) {
    const v = r.layers?.[k];
    if (typeof v === 'number' && Number.isFinite(v)) layers[k] = clamp(v, 0, k === 'pulse' || k === 'arp' ? 0.35 : 0.6);
  }
  const melody = pickOr(r.melody, RECIPE_INSTRUMENTS, base.orchestra.melody === 'flute' ? 'strings' : base.orchestra.melody);
  const sparkle = pickOr(r.sparkle, [...RECIPE_INSTRUMENTS, 'none'] as const, base.orchestra.sparkle);
  const arp = pickOr(r.arp, RECIPE_INSTRUMENTS, base.orchestra.arp);
  const pad = pickOr(r.pad, ['strings', 'synth'] as const, base.orchestra.pad);
  const palette = Array.isArray(r.palette) && r.palette.length >= 3 && r.palette.slice(0, 3).every((c) => typeof c === 'string' && HEX.test(c))
    ? (r.palette.slice(0, 3).map((c) => c.toUpperCase()) as [string, string, string])
    : base.palette;
  const name = text(r.name, 28, 'Your soundscape');
  const tagline = text(r.tagline, 60, 'Composed from your words');
  const chordSeconds = clamp(num(r.chordSeconds, base.chordSeconds), 5, 30);
  const id = `ai-${hashText(`${name}|${scaleName}|${keyIdx}|${Math.round(tempo)}|${melody}`).toString(36)}`;
  const mode: ModeSpec = {
    ...base,
    id,
    name,
    tagline,
    palette,
    rootMidi: root,
    scale,
    progression: PROGRESSIONS[scale.length] ?? PROGRESSIONS[5],
    chordSeconds,
    tempo: { ...base.tempo, base: tempo, min: Math.max(36, Math.round(tempo * 0.85)), max: Math.round(tempo * 1.15) },
    brightness: { ...base.brightness, base: bright, min: clamp01(bright - 0.25), max: clamp01(bright + 0.25) },
    density: { ...base.density, base: dens, min: clamp01(dens - 0.25), max: clamp01(dens + 0.25) },
    layers,
    orchestra: { ...base.orchestra, melody, sparkle, arp, pad },
    group: base.group,
  };
  delete mode.tone;
  delete mode.orbit;
  delete mode.tune;
  return { mode, realm: pickOr(r.realm, RECIPE_REALMS, 'lagoon'), base: base.id };
}

/** Words that steer a sketch. Each entry nudges the recipe; several can apply. */
interface Nudge { words: string[]; apply: (r: Recipe) => void }
const add = (r: Recipe, k: LayerName, v: number) => { r.layers[k] = Math.max(r.layers[k] ?? 0, v); };
const NUDGES: Nudge[] = [
  { words: ['japan', 'japanese', 'kyoto', 'tokyo', 'zen', 'temple', 'koto', 'shrine', 'bamboo'], apply: (r) => { r.scale = 'in sen'; r.melody = 'piano'; r.sparkle = 'strings'; r.realm = 'kelp'; } },
  { words: ['space', 'stars', 'star', 'cosmos', 'cosmic', 'galaxy', 'astronaut', 'orbit', 'nebula', 'planet'], apply: (r) => { r.scale = 'lydian'; r.melody = 'piano'; r.sparkle = 'strings'; r.realm = 'abyss'; r.chordSeconds += 6; r.palette = ['#05061A', '#3B2A8C', '#B9A8FF']; } },
  { words: ['dark', 'night', 'midnight', 'noir', '2am', '3am', 'lonely', 'sad', 'melancholy', 'blue', 'grief'], apply: (r) => { r.scale = r.scale === 'major pentatonic' ? 'minor pentatonic' : 'dorian'; r.brightness -= 0.15; r.tempo -= 6; r.palette = ['#070B1A', '#26355E', '#7C8DB8']; } },
  { words: ['happy', 'sunny', 'joy', 'bright', 'summer', 'morning', 'sunrise', 'cheerful', 'hopeful'], apply: (r) => { r.scale = 'major'; r.brightness += 0.15; r.tempo += 8; r.realm = 'coral'; r.palette = ['#3A1C05', '#F29E38', '#FFE7A3']; } },
  { words: ['forest', 'woods', 'birds', 'spring', 'garden', 'meadow', 'jungle'], apply: (r) => { add(r, 'birds', 0.35); add(r, 'stream', 0.2); r.realm = 'kelp'; r.melody = 'strings'; } },
  { words: ['rain', 'rainy', 'drizzle', 'storm', 'stormy', 'thunder', 'monsoon'], apply: (r) => { add(r, 'rain', 0.4); r.brightness -= 0.05; } },
  { words: ['storm', 'stormy', 'thunder', 'lightning'], apply: (r) => { add(r, 'thunder', 0.3); add(r, 'wind', 0.2); } },
  { words: ['fire', 'fireplace', 'cabin', 'cozy', 'cosy', 'hearth', 'campfire', 'winter', 'snow'], apply: (r) => { add(r, 'fire', 0.35); r.realm = 'ember'; r.pad = 'strings'; } },
  { words: ['snow', 'ice', 'frozen', 'arctic', 'glacier', 'winter', 'cold'], apply: (r) => { add(r, 'wind', 0.25); r.realm = 'drift'; r.sparkle = 'strings'; r.palette = ['#06141F', '#3C7A9E', '#D9F3FF']; } },
  { words: ['ocean', 'sea', 'beach', 'waves', 'shore', 'island', 'tide'], apply: (r) => { add(r, 'waves', 0.4); r.realm = 'coral'; } },
  { words: ['cafe', 'coffee', 'jazz', 'lofi', 'lo', 'vinyl', 'record', 'bookstore', 'library'], apply: (r) => { add(r, 'vinyl', 0.3); r.melody = 'piano'; r.scale = 'dorian'; add(r, 'pulse', 0.18); } },
  { words: ['dream', 'dreamy', 'float', 'floating', 'cloud', 'clouds', 'ambient', 'drift', 'ethereal'], apply: (r) => { r.melody = 'strings'; r.chordSeconds += 6; r.density -= 0.1; r.pad = 'synth'; } },
  { words: ['desert', 'egypt', 'arabic', 'mystic', 'mystery', 'ancient', 'sahara'], apply: (r) => { r.scale = 'phrygian'; r.melody = 'strings'; r.realm = 'ember'; } },
  { words: ['magic', 'fairy', 'wonder', 'whimsical', 'enchanted', 'mystical'], apply: (r) => { r.scale = 'whole tone'; r.melody = 'piano'; r.sparkle = 'strings'; } },
  { words: ['crickets', 'summer', 'evening', 'porch', 'countryside'], apply: (r) => add(r, 'crickets', 0.3) },
  { words: ['focus', 'work', 'study', 'code', 'coding', 'deep', 'write', 'writing'], apply: (r) => { r.density += 0.1; add(r, 'pulse', 0.15); } },
  { words: ['sleep', 'tired', 'calm', 'relax', 'unwind', 'rest', 'bed', 'peace', 'peaceful'], apply: (r) => { r.tempo -= 10; r.density -= 0.15; r.brightness -= 0.08; } },
  { words: ['energy', 'run', 'running', 'workout', 'gym', 'dance', 'party', 'pump'], apply: (r) => { r.tempo += 30; add(r, 'pulse', 0.3); add(r, 'arp', 0.25); r.melody = 'piano'; r.realm = 'lagoon'; } },
];

/** A recipe from the words alone: no model needed. Deterministic, so the same words give the same soundscape. */
export function sketchRecipe(words: string): Recipe {
  const p = parsePrompt(words);
  const baseId = RECIPE_BASES.includes(p.modeId) ? p.modeId : 'relax';
  const base = modeById(baseId);
  const h = hashText(words.toLowerCase().trim());
  const r: Recipe = {
    name: titleFrom(words),
    tagline: 'Composed from your words',
    base: baseId,
    key: RECIPE_KEYS[h % 12],
    scale: Object.keys(RECIPE_SCALES).find((k) => RECIPE_SCALES[k].join() === base.scale.join()) ?? 'major pentatonic',
    tempo: base.tempo.base,
    chordSeconds: base.chordSeconds,
    brightness: base.brightness.base,
    density: base.density.base,
    melody: base.orchestra.melody === 'flute' ? 'strings' : base.orchestra.melody,
    sparkle: base.orchestra.sparkle,
    arp: base.orchestra.arp,
    pad: base.orchestra.pad,
    layers: { ...p.layers },
    realm: RECIPE_REALMS[(h >>> 4) % RECIPE_REALMS.length],
    palette: base.palette.slice(),
  };
  const tokens = words.toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter(Boolean);
  for (const n of NUDGES) if (tokens.some((t) => n.words.includes(t))) n.apply(r);
  return r;
}

const SMALL_WORDS = ['a', 'an', 'the', 'on', 'in', 'at', 'of', 'with', 'by', 'for', 'to', 'and', 'or'];
/** "rain on a tin roof in kyoto at 2am" → "Rain on a Tin Roof". */
function titleFrom(words: string): string {
  const w = words.replace(/[^\p{L}\p{N}' ]+/gu, ' ').split(/\s+/).filter(Boolean).slice(0, 5);
  while (w.length > 1 && SMALL_WORDS.includes(w[w.length - 1].toLowerCase())) w.pop();
  if (!w.length) return 'Your soundscape';
  let t = w.map((x, i) => {
    const low = x.toLowerCase();
    return i > 0 && SMALL_WORDS.includes(low) ? low : low[0].toUpperCase() + low.slice(1);
  }).join(' ');
  if (t.length > 28) t = t.slice(0, 28).replace(/\s+\S*$/, '');
  return t;
}

/** What the model is told. The same words go to Apple's model on iPhone. */
export const RECIPE_INSTRUCTIONS = `You are the composer inside Lull, an app that plays endless generative soundscapes in a living ocean.
Turn the listener's words into a recipe for a new soundscape. Be evocative and specific: pick the scale, key, instruments,
pace and textures that make the place or feeling they describe come alive. Name it like a short poem title (2 to 4 words)
and write a one-line tagline that speaks to them. Keep it gentle enough to live with for an hour.
Fields: base (closest existing soundscape), key, scale, tempo (bpm 40-140; 50-64 calm, 70-90 focus, 100+ energy),
chordSeconds (5-30: how long each chord lasts), brightness (0.1 dark to 0.9 bright), density (0.1 sparse to 0.9 busy),
melody and arp (piano or strings), sparkle (piano, strings or none), pad (strings or synth), layers (0 to 0.6 each; pulse and arp at most 0.35),
realm (lagoon sunlit reef, coral sea surface, kelp kelp forest, drift ice cave, ember fire vents, abyss glowing deep),
palette (three hex colours from deep to light).`;

/** JSON schema for the recipe, for models that can follow one. */
export function recipeSchema(): object {
  const nums = (min: number, max: number) => ({ type: 'number', minimum: min, maximum: max });
  return {
    type: 'object',
    properties: {
      name: { type: 'string' },
      tagline: { type: 'string' },
      base: { type: 'string', enum: RECIPE_BASES },
      key: { type: 'string', enum: RECIPE_KEYS },
      scale: { type: 'string', enum: Object.keys(RECIPE_SCALES) },
      tempo: nums(40, 140),
      chordSeconds: nums(5, 30),
      brightness: nums(0.1, 0.9),
      density: nums(0.1, 0.9),
      melody: { type: 'string', enum: RECIPE_INSTRUMENTS },
      sparkle: { type: 'string', enum: [...RECIPE_INSTRUMENTS, 'none'] },
      arp: { type: 'string', enum: RECIPE_INSTRUMENTS },
      pad: { type: 'string', enum: ['strings', 'synth'] },
      layers: { type: 'object', properties: Object.fromEntries(RECIPE_LAYERS.map((k) => [k, nums(0, 0.6)])) },
      realm: { type: 'string', enum: RECIPE_REALMS },
      palette: { type: 'array', items: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' }, minItems: 3, maxItems: 3 },
    },
    required: ['name', 'tagline', 'base', 'key', 'scale', 'tempo', 'chordSeconds', 'brightness', 'density', 'melody', 'sparkle', 'arp', 'pad', 'layers', 'realm', 'palette'],
  };
}
