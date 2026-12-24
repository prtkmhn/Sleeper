import { stageFor } from './stage';
import { lerp } from './context';
import { LAYER_NAMES, type LayerTrims, type ModeSpec, type SoundParams } from './types';

/** Levels are multipliers. Warmth, complexity and adaptation are fractions. */
export const DEFAULT_MIX = {
  music: 1, animals: 1, melody: 1, bass: 1, rhythm: 1,
  ambience: 1, sea: 1, weather: 1, warmth: .5, complexity: .5, adaptation: 1,
  /** Only the recorded piece; `music` holds the recording and the live animals together. */
  recording: 1,
};
export type SongMix = typeof DEFAULT_MIX;
export type MixKey = keyof SongMix;

export function mixLimit(k: MixKey) {
  return k === 'warmth' || k === 'complexity' || k === 'adaptation' ? 1 : 2;
}

export const isSea = (name: string) => ['deepHum', 'whaleSong', 'whaleClicks', 'reef', 'waves'].includes(name);

/** Every sound of nature a listener can put into any song, and how loud it is there when its fader is in the middle.
 * A song that is written with one of them keeps its own level instead. */
export const NATURE = {
  waves: 1, rain: 1, wind: .6, birds: 2.2, stream: 1.05, thunder: .5, fire: .5, crickets: 1.5,
  gulls: 2, reef: 1.8, whaleSong: 2, whaleClicks: 1.6, deepHum: 2, softHush: 1.4, vinyl: 1.5,
} as const;
export type NatureName = keyof typeof NATURE;
export const NATURE_NAMES = Object.keys(NATURE) as NatureName[];

/** What a nature fader does above its middle: at the top a sound stands about 14 dB forward, so it can lead. */
export const lift = (v: number) => (v <= 1 ? v : v ** 2.3);

/** How far up a sound of nature is, 0..2: its own fader, within the family it was written in. */
export function natureLevel(id: string, name: NatureName, mix: SongMix, trims: LayerTrims): number {
  const written = Object.keys(stageFor(id)?.ambience ?? {});
  const family = isSea(name) ? mix.sea : mix.weather, own = trims[name as keyof LayerTrims];
  if (written.includes(name)) return Math.min(2, family * (own ?? 1));
  if (own !== undefined) return own;
  return standsIn(id, name) ? family : 0;
}

/** Surf stands in for the sea, and rain for the weather, in a song written without any. */
function standsIn(id: string, name: NatureName): boolean {
  const written = Object.keys(stageFor(id)?.ambience ?? {});
  return name === 'waves' ? !written.some(isSea) : name === 'rain' && written.every(isSea);
}

export interface Mixed { mix: Partial<SongMix>; trims: LayerTrims }
/** The same sound with every sound of nature on its own fader, so one can move without its family. */
export function unfold(id: string, saved: Partial<SongMix>, mix: SongMix, trims: LayerTrims): Mixed {
  const written = Object.keys(stageFor(id)?.ambience ?? {}), own: Record<string, number> = {};
  for (const n of NATURE_NAMES) {
    const v = natureLevel(id, n, mix, trims);
    if (v || written.includes(n) || standsIn(id, n)) own[n] = v;
  }
  return { mix: { ...saved, sea: 1, weather: 1 }, trims: { ...trims, ...own } };
}

type Recipe = Partial<SongMix> & { nature?: Partial<Record<NatureName, number>>; only?: boolean };
/** Mixes to start from. `nature` adds sounds; `only` leaves out the ones the song was written with. */
export const READY: Record<string, Recipe> = {
  'As written': {},
  'Only music': { only: true },
  'No animals': { animals: 0 },
  'Animals in front': { recording: .5, animals: 1.6 },
  'Only the sea': { music: 0, only: true, nature: { waves: 1.4, deepHum: .6 } },
  'Rainy night': { music: .8, nature: { rain: 1.4, thunder: 1.2 } },
  'By the fire': { music: .75, nature: { fire: 1.3, crickets: 1 } },
  'Deep and dark': { warmth: 1, complexity: .25, bass: 1.35, melody: .6, nature: { deepHum: 1.2 } },
  'Old record': { warmth: .8, nature: { vinyl: 1.3 } },
};
export function readyMix(id: string, name: string): Mixed {
  const { nature = {}, only, ...mix } = READY[name] ?? {};
  if (!only && !Object.keys(nature).length) return { mix, trims: {} };
  const plain = unfold(id, {}, songMix(), {});
  const trims: Record<string, number> = {};
  for (const [k, v] of Object.entries(plain.trims)) trims[k] = only || !Object.keys(stageFor(id)?.ambience ?? {}).includes(k) ? 0 : v!;
  return { mix: { ...mix, sea: 1, weather: 1 }, trims: { ...trims, ...nature } as LayerTrims };
}

/** Missing families can be added by the listener, but stay silent by default. */
export function mixFor(id: string, st: {
  mixes: Record<string, Partial<SongMix>>; ocean: number; ambience: number;
}): SongMix {
  const stage = stageFor(id);
  const names = Object.keys(stage?.ambience ?? {});
  return songMix({
    ambience: st.ambience * 4,
    sea: !stage || names.some(isSea) ? st.ocean * 2 : 0,
    weather: !stage || names.some(k => !isSea(k)) ? 1 : 0,
    ...st.mixes[id],
  });
}

export function songMix(saved?: Partial<SongMix>): SongMix {
  const mix = { ...DEFAULT_MIX };
  if (saved) for (const k of Object.keys(mix) as MixKey[]) {
    const v = saved[k];
    if (typeof v === 'number' && Number.isFinite(v)) mix[k] = Math.max(0, Math.min(mixLimit(k), v));
  }
  return mix;
}

/** Scale only the contextual variation. Explicit tuning and guided sections are applied afterwards. */
export function adaptSound(m: ModeSpec, p: SoundParams, amount: number): SoundParams {
  if (amount === 1) return p;
  const layers = { ...m.layers };
  for (const k of LAYER_NAMES) layers[k] = lerp(layers[k], p.layers[k], amount);
  return {
    ...p, layers, tempo: lerp(m.tempo.base, p.tempo, amount),
    intensity: lerp(m.intensity.base, p.intensity, amount),
    density: lerp(m.density.base, p.density, amount),
    brightness: lerp(m.brightness.base, p.brightness, amount),
    warmth: lerp(.5, p.warmth, amount), settle: (p.settle ?? 0) * amount,
    leading: amount ? p.leading : 'time',
  };
}
