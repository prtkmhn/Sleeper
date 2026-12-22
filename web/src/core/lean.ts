import type { ModeSpec, SoundParams } from './types';
import { clamp } from './context';

/**
 * What this moment asks of a song: the hour, the daylight, the weather, your heart, your taste and a guided session,
 * as small steps away from the song as written. The songs own their shape, so only the difference is passed on.
 */
export interface Lean {
  /** Times the song's own pace. */
  tempo: number;
  /** Added to how much is going on, animals and notes alike. */
  energy: number;
  /** Added to how open and bright the sound is. */
  light: number;
  /** Times the loudness. */
  level: number;
}

export const NO_LEAN: Readonly<Lean> = { tempo: 1, energy: 0, light: 0, level: 1 };

export function leanOf(mode: ModeSpec, p: SoundParams): Lean {
  // The sleep songs already sink by themselves, so take the older slow fade back out before comparing.
  const settle = p.settle ?? 0;
  const faded = 0.5 - Math.sin(Math.asin(1 - 2 * settle) / 3);
  const { tempo, density, brightness, intensity } = mode;
  return {
    // Steps set the pace themselves (Move).
    tempo: p.leading === 'steps' ? 1 : clamp(p.tempo / (tempo.base + (tempo.min - tempo.base) * settle * 0.8), 0.85, 1.15),
    energy: clamp(p.density - Math.max(density.min, density.base - 0.2 * settle), -0.2, 0.2),
    light: clamp(p.brightness - Math.max(brightness.min, brightness.base - 0.12 * settle), -0.25, 0.25),
    level: clamp(p.intensity / (intensity.base * (1 + (intensity.sleepFloor - 1) * faded)), 0.3, 1.2),
  };
}
