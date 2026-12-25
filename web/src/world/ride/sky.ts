// The light of the ride, and the clock in its sky: how high the sun or the moon stands is how long the music still plays.
import type { V3 } from '../math';

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ease = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };

/** Where the sun rests while no timer runs: a golden evening, or dusk once it is late. */
export const restAt = (hour: number) => hour >= 21 || hour < 5 ? .34 : .56;
/** Songs for the night fly under the moon. */
export const NIGHT = new Set(['sleep', 'hibernation', 'lullaby', 'odyssey']);

/** The lowest and the highest place of the sun on the glass, -1..1. */
export const SUN = [.215, .67] as const;
/** Up here the sun leaves its clock: the music plays until you stop it. */
const TOP = .95;
/** The minutes a height stands for, in steps a person would say. 0: no end. */
export function minutesAt(h: number): number {
  if (h > TOP) return 0;
  if (h < .5) return Math.max(5, Math.round(h * 120 / 5) * 5);
  return Math.round((60 + (h - .5) / (TOP - .5) * 420) / 30) * 30;
}
/** Where the sun stands with so many minutes left. */
export const heightOf = (minutes: number) => clamp(minutes <= 60 ? minutes / 120 : .5 + (minutes - 60) / 420 * (TOP - .5), 0, TOP);
export const sayMinutes = (m: number) => m === 0 ? 'No end' : m < 60 ? `${m} minutes` : m === 60 ? '1 hour' : m % 60 ? `${Math.floor(m / 60)} and a half hours` : `${m / 60} hours`;

export interface Palette { top: V3; hor: V3; sunc: V3; lit: V3; shade: V3 }
const STOPS: [number, Palette][] = [
  [0, { top: [.010, .016, .055], hor: [.085, .110, .235], sunc: [.34, .40, .58], lit: [.25, .31, .50], shade: [.028, .040, .105] }],
  [.30, { top: [.075, .070, .215], hor: [.62, .30, .36], sunc: [1, .45, .30], lit: [.80, .46, .50], shade: [.135, .115, .270] }],
  [.62, { top: [.20, .24, .47], hor: [1, .60, .40], sunc: [1, .62, .34], lit: [1, .74, .60], shade: [.36, .30, .50] }],
  [1, { top: [.23, .43, .70], hor: [.98, .84, .68], sunc: [1, .84, .58], lit: [1, .955, .89], shade: [.50, .56, .74] }],
];
/** The colours of the sky at a height of the light, 0 night to 1 day. */
export function palette(light: number): Palette {
  let i = 0;
  while (i < STOPS.length - 2 && light > STOPS[i + 1][0]) i++;
  const [a, A] = STOPS[i], [b, B] = STOPS[i + 1], t = ease((light - a) / (b - a));
  const at = (k: keyof Palette) => A[k].map((v, j) => mix(v, B[k][j], t)) as V3;
  return { top: at('top'), hor: at('hor'), sunc: at('sunc'), lit: at('lit'), shade: at('shade') };
}
