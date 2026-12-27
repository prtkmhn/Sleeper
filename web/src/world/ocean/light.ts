// How bright it is, and in what colours. The hour of the day gives the light: long mornings, long evenings, nights that are calm and never
// black. The sun or the moon only takes from it when a timer pulls it down below the place where it rests at that hour.
import type { V3 } from '../math';
import { clamp, ease, mix, type Palette, restAt } from '../ride/sky';

/** How much daylight an hour has, 0 .. 1 noon. */
export function dayAt(hour: number): number {
  const all = [[0, .06], [4.2, .06], [6, .46], [8, .66], [10.5, .92], [15.5, .92], [18, .55], [20, .36], [21.8, .08], [24, .06]]; let i = 1;
  while (all[i][0] < hour && i < all.length - 1) i++;
  const [a, b] = [all[i - 1], all[i]]; return mix(a[1], b[1], ease((hour - a[0]) / (b[0] - a[0])));
}
/** The light under a sun at `height`: all that the hour has while it rests or stands higher, a third of it when the time is up. */
export const lightUnder = (day: number, height: number, hour: number): number => day * mix(.34, 1, ease(clamp(height / restAt(Math.floor(hour)))));
/** 0 by day and at night, 1 when the sun is low. */
export const duskAt = (light: number): number => ease(clamp((light - .05) / .14)) * (1 - ease(clamp((light - .46) / .30)));

const MOON = { top: 1.9, hor: 1.75, sunc: 1.35, lit: 1.55, shade: 1.9 };
/** The light of the moon: the blue of the night, bright enough that everybody can still be seen. `awake`: 0 when the sea has gone dark for sleep. */
export function moonlit(p: Palette, light: number, awake = 1): Palette {
  const k = awake * (1 - ease(clamp(light / .24))); if (k <= 0) return p;
  return Object.fromEntries((Object.keys(p) as (keyof Palette)[]).map((n) => [n, p[n].map((v) => v * mix(1, MOON[n], k)) as V3])) as unknown as Palette;
}
const REEF = { top: [1.05, 1.32, 1.36], hor: [.66, 1.16, 1.16], sunc: [1, 1.06, .96], lit: [1, 1.14, 1.16], shade: [.62, 1.02, 1.16] }, KELP = { top: [.88, 1.10, 1.50], hor: [.48, 1.02, 1.52], sunc: [1, 1.05, .92], lit: [1, 1.08, 1.12], shade: [.46, .94, 1.60] };
/** The blue-green of water far off, reef and forest, and how much of it the distance, the shadows and the height take on: a place with an amber light of its own keeps that in the sun only. */
const COOL = [[.42, 1.05, 1.75], [.48, 1.10, 1.53]], TAKES: Partial<Record<keyof Palette, number>> = { hor: .62, shade: .62, top: .34 };
/** Low light under water without mud: only what the sun reaches is warm, the distance and the shadows stay blue and green. */
export function evening(p: Palette, light: number, kel: number): Palette {
  const k = duskAt(light); if (!k) return p;
  return Object.fromEntries((Object.keys(p) as (keyof Palette)[]).map((n) => {
    const c = p[n].map((v, i) => v * mix(1, mix(REEF[n][i], KELP[n][i], kel), k)), grey = c[0] * .3 + c[1] * .5 + c[2] * .2, much = k * (TAKES[n] ?? 0);
    return [n, c.map((v, i) => mix(v, grey * mix(COOL[0][i], COOL[1][i], kel), much)) as V3];
  })) as unknown as Palette;
}
