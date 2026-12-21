// Deep Garden: where each soundscape lives in the underwater world, which sea animal swims there today,
// and the scene the 3D engine draws for it. Pure functions, mirrored in Swift (LullCore/Garden.swift).
import type { WorldMusic } from '../dsp/composer';
import data from '../../../shared/garden.json';
import { MODES, composedMode, composedModes, modeById, registerMode } from './modes';
import { RECIPE_KEYS, type Recipe, recipeToMode } from './recipe';
import type { LayerName, WeatherCondition } from './types';

export type Band = 'shallow' | 'mid' | 'deep' | 'floor';
export type Animal = 'blueWhale' | 'humpback' | 'orca' | 'beluga' | 'narwhal' | 'dolphin' | 'whaleShark' | 'manta' | 'turtle' | 'jelly' | 'freediver'
  | 'hammerhead' | 'mola' | 'sailfish' | 'eagleRay' | 'spermWhale'
  | 'seal' | 'angler' | 'parrotfish' | 'octopus'
  | 'cell' | 'anomalocaris' | 'dunkleosteus' | 'coelacanth' | 'tiktaalik' | 'ammonite' | 'ichthyosaur' | 'plesiosaur';
export type Realm = 'lagoon' | 'coral' | 'kelp' | 'drift' | 'ember' | 'abyss'
  | 'dawn' | 'ediacara' | 'cambrian' | 'devonian' | 'mesozoic' | 'whales' | 'surface';

interface GardenMode { band: Band; place: number; animals: Animal[]; realm: Realm; why?: string }

export const BANDS: Band[] = data.bandOrder as Band[];
export const BAND_DEPTH: Record<Band, number> = data.bands as Record<Band, number>;
export const ANIMAL_NAMES: Record<Animal, string> = data.animalNames as Record<Animal, string>;
const GM = data.modes as Record<string, GardenMode>;

/** How each band feels, shown as the depth marks on the side of the screen. */
export const BAND_FEEL: Record<Band, string> = { shallow: 'Awake', mid: 'Steady', deep: 'Calm', floor: 'Asleep' };

export const gardenMode = (id: string): GardenMode => {
  if (GM[id]) return GM[id];
  const c = composedMode(id);
  if (!c) return GM.focus;
  const base = GM[c.base] ?? GM.focus;
  const cast = Object.values(GM).find(m => m.realm === c.realm)?.animals;
  return { ...base, realm: c.realm as Realm, animals: cast ?? base.animals };
};
export const bandOf = (id: string): Band => gardenMode(id).band;
export const realmOf = (id: string): Realm => gardenMode(id).realm;

/** The realms: each soundscape's own corner of the sea, with its own light, plants and animals. */
export const REALM_NAMES: Record<Realm, string> = Object.fromEntries(
  Object.entries(data.realms).map(([k, v]) => [k, (v as { name: string }).name])) as Record<Realm, string>;

/** The resident school in a world, shared by its soundscapes. */
export function residentSchool(realm: Realm): string | undefined {
  const habitat = data.realms[realm];
  return habitat.schoolSize > 0 ? habitat.school : undefined;
}

/** The six worlds you choose from, surface first. Each holds four sounds; The Surface also holds the Journey of Life. */
export const WORLDS: Realm[] = ['coral', 'lagoon', 'kelp', 'drift', 'ember', 'abyss'];

/** The name card shown when you arrive somewhere, e.g. "Kelp Forest · Steady". */
export const zoneName = (id: string): string => `${REALM_NAMES[realmOf(id)]} · ${BAND_FEEL[bandOf(id)]}`;

/** Soundscapes in a band, in the app's usual order. */
/** The soundscapes that live in a world, the calmest place first. */
export const modesInRealm = (r: string): string[] => MODES.filter((m) => GM[m.id]?.realm === r).sort((a, b) => (GM[a.id].place ?? 0) - (GM[b.id].place ?? 0)).map((m) => m.id);
/** The voice a world gives the music (shared/garden.json worldMusic), by realm. */
export function worldMusicFor(realm: string): WorldMusic | null {
  const key = (data.realms as Record<string, { music?: string }>)[realm]?.music;
  return key ? ((data as unknown as { worldMusic: Record<string, WorldMusic> }).worldMusic[key] ?? null) : null;
}
// ---------------------------------------------------------------- each world's songs
/** One of a world's own songs (shared/garden.json realmSongs): the few choices that give it its sound, and why it lives there. */
export interface SongSeed {
  name: string; why: string; base: string; key: string; scale: string; tempo: number; melody: string;
  sparkle?: string; arp?: string; pad?: string; brightness?: number; density?: number; chordSeconds?: number;
  layers?: Partial<Record<LayerName, number>>;
}
const SEEDS = (data as unknown as { realmSongs: Record<string, SongSeed[]> }).realmSongs;
const REALM_COLOURS = data.realms as Record<string, { deep: string; mid: string; top: string }>;

/** A world's song as a recipe: what it doesn't say comes from its base mode, and it wears the world's colours. */
export function songRecipe(realm: string, s: SongSeed): Recipe {
  const b = modeById(s.base), c = REALM_COLOURS[realm];
  return {
    name: s.name, tagline: s.why, base: s.base, key: s.key, scale: s.scale, tempo: s.tempo,
    chordSeconds: s.chordSeconds ?? b.chordSeconds, brightness: s.brightness ?? b.brightness.base, density: s.density ?? b.density.base,
    melody: s.melody as Recipe['melody'], sparkle: (s.sparkle ?? b.orchestra.sparkle) as Recipe['sparkle'],
    arp: (s.arp ?? b.orchestra.arp) as Recipe['arp'], pad: (s.pad ?? b.orchestra.pad) as Recipe['pad'],
    layers: { ...(s.layers ?? {}) }, realm, palette: c ? [c.deep, c.mid, c.top] : b.palette.slice(),
  };
}

// The songs are registered once, so they play like any other soundscape.
const SONG_IDS: Record<string, string[]> = {};
for (const [r, list] of Object.entries(SEEDS)) {
  SONG_IDS[r] = list.map((s) => { const c = recipeToMode(songRecipe(r, s)); registerMode(c); return c.mode.id; });
}

/** Everything that plays in a world: its soundscapes, its own songs, then the ones grown or composed there. */
export function songsInRealm(r: string): string[] {
  const own = [...modesInRealm(r), ...(SONG_IDS[r] ?? [])];
  const grown = composedModes().filter((c) => c.realm === r && !own.includes(c.mode.id)).map((c) => c.mode.id);
  return [...own, ...grown];
}

/** Why a soundscape lives where it does. */
export const whyOf = (id: string): string => GM[id]?.why ?? modeById(id).tagline;

/** The n-th song grown from a world's own: one song's tune and pace blended with another's voice and textures,
 *  moved up a fifth each time round the list. Pure, so the same n always grows the same song. */
export function growSong(realm: string, n: number): Recipe | null {
  const list = SEEDS[realm];
  if (!list?.length) return null;
  const ia = n % list.length;
  let ib = (n * 5 + 3) % list.length;
  if (ib === ia) ib = (ia + 1) % list.length;
  const a = songRecipe(realm, list[ia]), b = songRecipe(realm, list[ib]);
  const key = RECIPE_KEYS[(RECIPE_KEYS.indexOf(a.key) + 7 * (1 + Math.floor(n / list.length))) % 12];
  const layers: Recipe['layers'] = {};
  for (const k of new Set([...Object.keys(a.layers), ...Object.keys(b.layers)]) as Set<LayerName>) {
    layers[k] = Math.max(a.layers[k] ?? 0, b.layers[k] ?? 0) * 0.8;
  }
  return {
    ...a, name: `${a.name} in ${key}`, tagline: `Grown from ${a.name} and ${b.name}`, key,
    tempo: Math.round((a.tempo + b.tempo) / 2), brightness: (a.brightness + b.brightness) / 2, density: (a.density + b.density) / 2,
    melody: b.melody, layers,
  };
}

/** The next song a world can grow that isn't playing in it yet. */
export function nextGrowth(realm: string): Recipe | null {
  for (let n = 0; n < 240; n++) {
    const r = growSong(realm, n);
    if (!r) return null;
    if (!composedMode(recipeToMode(r).mode.id)) return r;
  }
  return null;
}

export const modesInBand = (b: Band): string[] => MODES.filter((m) => GM[m.id]?.band === b).map((m) => m.id);

export function dayOfYear(d: Date): number {
  const start = Date.UTC(d.getFullYear(), 0, 1);
  return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - start) / 86400000);
}

/** Today's animal for a soundscape: its list rotates one step each day. */
export function animalFor(id: string, d: Date): Animal {
  const a = gardenMode(id).animals;
  return a[dayOfYear(d) % a.length];
}

/** Every kind of animal of a soundscape, today's first: each group plays its own part of the music. */
export function animalsFor(id: string, d: Date): Animal[] {
  const a = gardenMode(id).animals, i = dayOfYear(d) % a.length;
  return a.map((_, k) => a[(i + k) % a.length]);
}

/** The next soundscape across (dir +1 / -1) within the same band, wrapping round. */
export function nextInBand(id: string, dir: 1 | -1): string {
  const list = modesInBand(bandOf(id));
  const i = list.indexOf(id);
  return list[(i + dir + list.length) % list.length];
}

/** Rise (-1) or sink (+1) one band. Returns null at the surface or the floor. */
export function bandStep(id: string, dir: 1 | -1, pickIn: (b: Band) => string = (b) => modesInBand(b)[0]): string | null {
  const i = BANDS.indexOf(bandOf(id)) + dir;
  return i < 0 || i >= BANDS.length ? null : pickIn(BANDS[i]);
}

export function hexToRgb(h: string): [number, number, number] {
  const n = parseInt(h.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export interface GardenScene {
  place: number; depth: number; night: number; glow: number; tint: [number, number, number]; tintAmt: number;
  rain: number; tempo: number; species: Animal[]; seed: number; realm: Realm;
  /** Round 5: the stage id (the mode id). */
  mode: string;
}

export interface SceneInputs { date: Date; daylight: number; weather?: WeatherCondition | null; tempoBpm?: number; playing?: boolean }

/** What the 3D garden shows for a soundscape: its depth and place, today's animal, night, rain and the mood colour. */
export function sceneFor(id: string, inp: SceneInputs): GardenScene {
  const g = gardenMode(id), m = modeById(id), band = g.band;
  const deepness = BANDS.indexOf(band) / (BANDS.length - 1);
  const wet = inp.weather === 'storm' ? 1 : inp.weather === 'rain' ? 0.75 : inp.weather === 'snow' ? 0.3 : 0;
  const rainLayer = Math.max(m.layers.rain ?? 0, (m.layers.thunder ?? 0) * 0.8);
  const night = Math.min(1, Math.max(0, 1 - inp.daylight) * 0.85 + deepness * 0.25);
  const tempo = inp.tempoBpm ? Math.min(1.4, Math.max(0.5, inp.tempoBpm / 80)) : 1;
  return {
    place: g.place, depth: BAND_DEPTH[band], night, glow: inp.playing ? 0.6 : 0.25,
    tint: waterTint(hexToRgb(m.palette[1])), tintAmt: 0.1 + 0.12 * deepness,
    rain: band === 'floor' ? 0 : Math.min(1, Math.max(wet, rainLayer * 0.8)),
    tempo, species: animalsFor(id, inp.date), seed: dayOfYear(inp.date) * 31 + MODES.findIndex((x) => x.id === id) + 1,
    realm: g.realm, mode: id,
  };
}

/** The mood colour pulled halfway toward open-water blue, so warm palettes tint the sea without turning it grey. */
export function waterTint(c: [number, number, number]): [number, number, number] {
  const w = [0.16, 0.58, 0.9];
  return [0, 1, 2].map((i) => c[i] * 0.55 + w[i] * 0.45) as [number, number, number];
}

// ---------------------------------------------------------------- the journey of life
/** One era of the journey: where in the sea it is, what lives there, what the music plays, and what to read. */
export interface Era {
  realm: Realm; mode: string; depth: number; species: Animal[];
  /** Ocean voices heard in this era (animal calls, and 'lighthouse' for the foghorn at the end). */
  voices: string[];
  when: string; line: string;
}

/** From the first cells at a deep vent up to people on the shore, rising toward the light as time goes on. */
export const JOURNEY: Era[] = (data as unknown as { journey: Era[] }).journey;

/** Which era a journey session is in at progress p (0..1), and how far through that era it is. */
export function eraAt(p: number): { index: number; era: Era; within: number } {
  const n = JOURNEY.length;
  const x = Math.min(0.999999, Math.max(0, p)) * n;
  const index = Math.floor(x);
  return { index, era: JOURNEY[index], within: x - index };
}

/** The garden for a moment of the journey. The last era's night turns to dawn as it ends. */
export function journeyScene(p: number, inp: SceneInputs): GardenScene {
  const { index, era, within } = eraAt(p);
  const base = sceneFor(era.mode, inp);
  const deepness = Math.min(1, Math.max(0, -era.depth / 80));
  const last = index === JOURNEY.length - 1;
  return {
    ...base,
    place: index, depth: era.depth, realm: era.realm, species: era.species,
    night: last ? 0.92 - 0.75 * Math.min(1, within * 1.4) : Math.min(1, 0.25 + deepness * 0.7),
    rain: 0, seed: 7_000 + index * 97,
    tintAmt: 0.05,
  };
}
