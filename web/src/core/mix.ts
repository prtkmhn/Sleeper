import { stageFor } from './stage';
import { lerp } from './context';
import { LAYER_NAMES, type ModeSpec, type SoundParams } from './types';

/** Levels are multipliers. Warmth, complexity and adaptation are fractions. */
export const DEFAULT_MIX = {
  music: 1, animals: 1, melody: 1, bass: 1, rhythm: 1,
  ambience: 1, sea: 1, weather: 1, warmth: .5, complexity: .5, adaptation: 1,
};
export type SongMix = typeof DEFAULT_MIX;
export type MixKey = keyof SongMix;

export function mixLimit(k: MixKey) {
  return k === 'warmth' || k === 'complexity' || k === 'adaptation' ? 1 : 2;
}

export const isSea = (name: string) => ['deepHum', 'whaleSong', 'whaleClicks', 'reef', 'waves'].includes(name);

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
