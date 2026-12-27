// What the sea is told of the mix: how loud every sound is that has a body in the water (weather.ts). Only numbers and names, so any page can ask.
import { NATURE_NAMES, type NatureName, natureLevel, type SongMix } from '../../core/mix';
import type { LayerTrims } from '../../core/types';

/** Every sound of nature, and three of the music: `pulse` is the fader the mix calls rhythm. */
export type SoundId = NatureName | 'melody' | 'bass' | 'pulse';
export const SOUND_NAME: Record<SoundId, string> = {
  rain: 'Rain', wind: 'Wind', waves: 'Waves', thunder: 'Thunder', fire: 'Fire', crickets: 'Night', birds: 'Birds', gulls: 'Gulls', stream: 'Stream', reef: 'Reef',
  whaleSong: 'Whale song', whaleClicks: 'Whale clicks', deepHum: 'Deep hum', softHush: 'Soft hush', vinyl: 'Vinyl', melody: 'Melody', bass: 'Bass', pulse: 'Rhythm',
};
export const SOUND_IDS = Object.keys(SOUND_NAME) as SoundId[];
export const isSound = (id: string): id is SoundId => id in SOUND_NAME;
/** `level`: where each fader stands, 0..2. `nature` and `music`: how loud the two families are. `warmth` 0..1. */
export interface SeaMix { level: Record<SoundId, number>; nature: number; music: number; warmth: number }
/** The mix of a song as the sea shows it. */
export function seaMix(id: string, mix: SongMix, trims: LayerTrims): SeaMix {
  const level = { melody: mix.melody, bass: mix.bass, pulse: mix.rhythm } as SeaMix['level'];
  for (const n of NATURE_NAMES) level[n] = natureLevel(id, n, mix, trims);
  return { level, nature: mix.ambience, music: mix.music * Math.min(1, mix.recording + mix.animals), warmth: mix.warmth };
}
