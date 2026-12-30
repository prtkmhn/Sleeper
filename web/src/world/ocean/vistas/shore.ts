// What the eight worlds of the shelf share: how a day is made out of three lights, and how a garden is laid along the way.
import type { V3 } from '../../math';
import { mix, type Palette } from '../../ride/sky';
import type { Add } from './kind';

const KEYS = ['top', 'hor', 'lit', 'shade', 'sunc'] as const;
const between = (a: Palette, b: Palette, t: number): Palette => Object.fromEntries(KEYS.map((k) => [k, a[k].map((v, i) => mix(v, b[k][i], t)) as V3])) as unknown as Palette;
const dimmed = (a: Palette, by: number): Palette => Object.fromEntries(KEYS.map((k) => [k, a[k].map((v) => v * by) as V3])) as unknown as Palette;
/** The light of a world at noon, in the evening and at night; everything between is between them, and at the very end it is dark. */
export const days = (noon: Palette, evening: Palette, night: Palette): [number, Palette][] => [[0, dimmed(night, .20)], [.05, night], [.14, between(night, evening, .30)], [.34, evening], [.62, between(evening, noon, .66)], [1, noon]];
/** Numbers that always fall the same. */
export const chance = (n: number) => { const s = Math.sin(n * 91.7 + 4.1) * 43758.5453; return s - Math.floor(s); };
/** A border on both sides of the way, `long` metres of it: every `every` metres one, `near` metres from the middle at the least and up to `wide` further out, the large ones further away than the small ones. */
export function border(add: Add, index: number, long: number, every: number, near: number, wide: number, small: number, large: number, salt = 0) {
  for (let i = 0; (i + .5) * every < long; i++) { const n = index * 37 + i * 3 + salt, size = small + (large - small) * chance(n) * chance(n + 1), side = (i + index + salt) % 2 ? -1 : 1; add(side * (near + .42 * size + wide * chance(n + 2)), (i + .2 + .6 * chance(n + 5)) * every, size, chance(n + 7) * 6.28); }
}
