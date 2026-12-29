import { atFader, atPower, NATURE_REST, shareAtRest } from './nature-curve';
import { stageFor } from './stage';
import { lerp } from './context';
import { LAYER_NAMES, type LayerTrims, type ModeSpec, type SoundParams } from './types';

// A live score inherits its home arrangement. Keep this registry separate
// from stageFor so these scores are never mistaken for recordings.
const arrangements = new Map<string, string>();
export function registerArrangement(id: string, home: string) { arrangements.set(id, home); }
export const arrangement = (id: string) => stageFor(arrangements.get(id) ?? id);

/** Levels are multipliers. Warmth, complexity and adaptation are fractions. */
export const DEFAULT_MIX = {
  /** The animals start at half: they play with the recording, never over it. */
  music: 1, animals: .5, melody: 1, bass: 1, rhythm: 1,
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

/** Where every sound of nature starts: behind the music, never over it. */
export const SOFT = NATURE_REST;
/** A level someone saved before nature was turned down, brought back to at most half. */
export const LOUDEST_SAVED = .5;

/** The Nature master along its slider, 0..1. As written it stands far behind the music, so most of the way is for bringing it forward. */
export const NATURE_AT = .3;
export const natureTravel = (level: number) => level <= 1 ? Math.max(0, level) * NATURE_AT : NATURE_AT + (Math.min(2, level) - 1) * (1 - NATURE_AT);
export const natureFrom = (travel: number) => travel <= NATURE_AT ? Math.max(0, travel) / NATURE_AT : 1 + (Math.min(1, travel) - NATURE_AT) / (1 - NATURE_AT);

/** What a nature fader does above its middle: at the top a sound stands about 14 dB forward, so it can lead. */
export const lift = (v: number) => (v <= 1 ? v : v ** 2.3);

/** How far up a sound of nature is, 0..2: its own fader, within the family it was written in. */
export function natureLevel(id: string, name: NatureName, mix: SongMix, trims: LayerTrims): number {
  const written = Object.keys(arrangement(id)?.ambience ?? {});
  const family = isSea(name) ? mix.sea : mix.weather, own = trims[name as keyof LayerTrims];
  if (written.includes(name)) return Math.min(2, family * (own ?? 1));
  if (own !== undefined) return own;
  return standsIn(id, name) ? family : 0;
}

/** Surf stands in for the sea, and rain for the weather, in a song written without any. */
function standsIn(id: string, name: NatureName): boolean {
  const written = Object.keys(arrangement(id)?.ambience ?? {});
  return name === 'waves' ? !written.some(isSea) : name === 'rain' && written.every(isSea);
}

export interface Mixed { mix: Partial<SongMix>; trims: LayerTrims }
/** The same sound with every sound of nature on its own fader, so one can move without its family. */
export function unfold(id: string, saved: Partial<SongMix>, mix: SongMix, trims: LayerTrims): Mixed {
  const written = Object.keys(arrangement(id)?.ambience ?? {}), own: Record<string, number> = {};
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
  'Animals in front': { recording: .4, animals: 1 },
  'Only the sea': { music: 0, only: true, nature: { waves: .5, deepHum: .3 } },
  'Rainy night': { music: .8, nature: { rain: .5, thunder: .3 } },
  'By the fire': { music: .75, nature: { fire: .5, crickets: .3 } },
  'Deep and dark': { warmth: 1, complexity: .25, bass: 1, melody: .5, nature: { deepHum: .5 } },
  'Old record': { warmth: .8, nature: { vinyl: .5 } },
};
export function readyMix(id: string, name: string): Mixed {
  const { nature = {}, only, ...mix } = READY[name] ?? {};
  if (!only && !Object.keys(nature).length) return { mix, trims: {} };
  const plain = unfold(id, {}, songMix({ sea: SOFT, weather: SOFT }), {});
  const trims: Record<string, number> = {};
  for (const [k, v] of Object.entries(plain.trims)) trims[k] = only || !Object.keys(arrangement(id)?.ambience ?? {}).includes(k) ? 0 : v!;
  return { mix: { ...mix, sea: 1, weather: 1 }, trims: { ...trims, ...nature } as LayerTrims };
}

/** Turns saved nature levels down to half, once. Music and animals stay where they were put. */
export function soften<T extends Partial<Mixed>>(saved: T): T {
  const cap = (o: Record<string, unknown> | undefined, keys: readonly string[]) => o && Object.fromEntries(Object.entries(o).map(([k, v]) => [k, keys.includes(k) && typeof v === 'number' ? Math.min(LOUDEST_SAVED, v) : v]));
  const out = { ...saved };
  // Once a mix is unfolded its families stand at 1 and each sound has its own level: only one of the two is turned down.
  const own = Object.keys(saved.trims ?? {}).some((k) => k in NATURE);
  if (saved.trims) out.trims = cap(saved.trims as Record<string, number>, NATURE_NAMES) as LayerTrims;
  if (saved.mix && !own) out.mix = cap(saved.mix, ['sea', 'weather']) as Partial<SongMix>;
  if (out.mix && (out.mix.ambience ?? 0) > 1) out.mix = { ...out.mix, ambience: 1 };
  return out;
}

interface Saved {
  whole?: boolean; look?: string; oceanMix?: Mixed;
  mixes: Record<string, Partial<SongMix>>; trims?: Record<string, LayerTrims>;
  ocean: number; ambience: number;
}
export function savedMix(id: string, st: Saved): Mixed {
  if (st.whole && st.look === 'ride' && st.oceanMix) return st.oceanMix;
  return { mix: st.mixes[id] ?? {}, trims: st.trims?.[id] ?? {} };
}

/** Record even the silences so the next place cannot bring a muted sound back.
 * Old per-song saves are never overwritten by the shared ocean controls. */
export function carryMix(id: string, st: Saved, from: Mixed = savedMix(id, st)): Mixed {
  const base = mixFor(id, { ...st, oceanMix: undefined, mixes: { [id]: from.mix } });
  const trims = { ...from.trims } as Record<string, number>;
  const written = arrangement(id)?.ambience ?? {};
  const plain = !Object.keys(from.mix).length && !Object.keys(from.trims).length;
  const keys = NATURE_NAMES.filter(n => written[n]).sort((a, b) => written[b]! - written[a]!);
  const first = keys.slice(0, 2);
  const total = keys.reduce((sum, n) => sum + written[n]!, 0);
  const retained = first.reduce((sum, n) => sum + written[n]!, 0);
  for (const n of NATURE_NAMES) {
    trims[n] = plain && !first.includes(n) ? 0 : natureLevel(id, n, base, from.trims);
    if (plain && trims[n] && retained < total && retained > 0) {
      // Divide the original energy between the two audible sources once.
      // A subsequent mute, edit or journey never changes another fader.
      const rest = shareAtRest(written[n]! / total);
      trims[n] = atFader(Math.min(1, atPower(trims[n], rest) * Math.sqrt(total / retained)), rest);
    }
  }
  return { mix: { ...base, sea: 1, weather: 1 }, trims };
}

/** Missing families can be added by the listener, but stay silent by default. */
export function mixFor(id: string, st: Saved): SongMix {
  const stage = arrangement(id);
  const names = Object.keys(stage?.ambience ?? {});
  return songMix({
    ambience: st.ambience * 4,
    sea: !stage || names.some(isSea) ? st.ocean * 2 * SOFT : 0,
    weather: !stage || names.some(k => !isSea(k)) ? SOFT : 0,
    ...savedMix(id, st).mix,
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

/** Compare effective levels even when an old save lists the channels in a different order. */
export function sameMix(a: Mixed, b: Mixed): boolean {
  const left = songMix(a.mix), right = songMix(b.mix);
  if ((Object.keys(left) as MixKey[]).some(k => left[k] !== right[k])) return false;
  const keys = new Set([...Object.keys(a.trims), ...Object.keys(b.trims)] as (keyof LayerTrims)[]);
  for (const key of keys) if (a.trims[key] !== b.trims[key]) return false;
  return true;
}
