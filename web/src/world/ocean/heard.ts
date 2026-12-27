// What the sea is told of the mix: how loud every sound is that has a body in the water (weather.ts). Only numbers and names, so any page can ask.
import { NATURE_NAMES, type NatureName, natureLevel, SOFT, type SongMix } from '../../core/mix';
import type { LayerTrims } from '../../core/types';

/** Every sound of nature, and three of the music, by the names the mix has for them. */
export type SoundId = NatureName | 'melody' | 'bass' | 'rhythm';
export const SOUND_NAME: Record<SoundId, string> = {
  rain: 'Rain', wind: 'Wind', waves: 'Waves', thunder: 'Thunder', fire: 'Fire', crickets: 'Night', birds: 'Birds', gulls: 'Gulls', stream: 'Stream', reef: 'Reef',
  whaleSong: 'Whale song', whaleClicks: 'Whale clicks', deepHum: 'Deep hum', softHush: 'Soft hush', vinyl: 'Vinyl', melody: 'Melody', bass: 'Bass', rhythm: 'Rhythm',
};
export const SOUND_IDS = Object.keys(SOUND_NAME) as SoundId[];
export const isSound = (id: string): id is SoundId => id in SOUND_NAME;
/** One measure for everything a hand can pull: 0 to 2, with 1 as the song is written. The faders of nature go from 0 to 1 and rest at a soft place; here that place is 1. */
export const toThing = (v: number, rest: number): number => v <= rest ? v / rest : 1 + (v - rest) / (1 - rest);
export const toFader = (v: number, rest: number): number => v <= 1 ? v * rest : rest + (v - 1) * (1 - rest);
/** `level`: where each fader stands, nature 0..1 and music 0..2. `rest`: where nature stands as the song is written. `nature` and `music`: how loud the two families are. `warmth` 0..1. */
export interface SeaMix { noise?: number; color?: string; level: Record<SoundId, number>; rest: Partial<Record<SoundId, number>>; nature: number; music: number; warmth: number }
/** The mix of a song as the sea shows it. */
export function seaMix(id: string, mix: SongMix, trims: LayerTrims, written: (n: NatureName) => number = () => SOFT): SeaMix {
  const level = { melody: mix.melody, bass: mix.bass, rhythm: mix.rhythm } as SeaMix['level'], rest: SeaMix['rest'] = {};
  // With all of nature turned down nothing of it is there, and the page says so too.
  for (const n of NATURE_NAMES) { level[n] = mix.ambience < .01 ? 0 : Math.min(1, natureLevel(id, n, mix, trims)); rest[n] = written(n); }
  return { level, rest, nature: mix.ambience, music: mix.music * Math.min(1, mix.recording + mix.animals), warmth: mix.warmth };
}
