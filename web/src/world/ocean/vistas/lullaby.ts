// Lullaby: a moon garden seen from a cradle (its things: parts/props-moon.ts).
import { type Add, pal, type Vista } from './kind';

/** The six sights of a round through the garden come in another order every time, the gate always first. */
const ROUNDS = [[0, 1, 2, 3, 4, 5], [0, 2, 4, 5, 1, 3], [0, 3, 1, 5, 2, 4]];
/** What waits along the way through the moon garden, one after the other, about every twenty-five seconds. The great things take turns, and each comes
 *  back turned round, larger or smaller, on the other side, with other company: twelve sights in a row before any of them has been seen before.
 *  `add`: metres across the way and along it, its size, and how it is turned. */
export function garden(id: string, index: number, add: Add) {
  const round = Math.floor(index / 6), k = ROUNDS[round % 3][index % 6], side = (index + round) % 2 ? -1 : 1, v = .5 + .5 * Math.sin(index * 2.4 + 1);
  if (id === 'moon-gate') {
    // You swim through the hollow of it; its middle lies a little beside the middle of the whole.
    if (k === 0) { const s = 20 + 3 * v; add(side * .105 * s, 0, s, side > 0 ? 0 : Math.PI); }
    if (k === 5) add(side * 17, 5, 15 + 3 * v, side * .75);
  } else if (id === 'great-shell') {
    if (k === 1) add(side * (8.4 + v), 2, 8 + 2.4 * v, side > 0 ? Math.PI + .5 : -.5);
    if (k === 4) add(-side * 7.5, -7, 4.2 + v, side > 0 ? .4 : Math.PI - .4);
  } else if (id === 'lantern-tree') {
    if (k === 2) add(side * 16.5, 3, 17 + 3 * v, v * 3);
    if (k === 3) for (const s of [-1, 1]) for (let i = 0; i < 2; i++) add(s * (13.6 + i), i * 13 - 6, 12.5 + 2 * v - i, index + s + i * 2);
    if (k === 5) add(-side * 13, -4, 11 + 2 * v, index);
    // Young ones, never the same two or three.
    if (k === 1 || k === 4 || k === 0) for (let i = 0; i < 2 + round % 2; i++) add((i % 2 && k !== 1 ? side : -side) * ((k === 0 ? 15 : 8.5) + 2.2 * i + 2 * v), i * 6 - 7 + 3 * Math.sin(index * 1.7 + i), 5.5 + 4 * Math.abs(Math.sin(index * 2.1 + i * 1.3)), index + i);
  } else if (id === 'sleep-stones') {
    if (k === 1 || k === 4) for (let i = 0; i < 3; i++) add(side * (6.5 + 2.6 * i), -5 - i * 1.7, 2.4 + 1.3 * Math.abs(Math.sin(i * 2 + index)), i * 2.1);
  }
}

/** Trees beside the way from one sight to the next, `long` metres of it, so it is never empty: near and far, their crowns well clear of you. */
export function wayside(id: string, index: number, long: number, add: Add) {
  if (id === 'lantern-tree') for (let i = 0; i < 2; i++) { const size = 7 + 3.5 * Math.abs(Math.sin(index * 1.3 + i * 2)) + 2 * i; add(((index >> 1) + i) % 2 ? 6.5 + .62 * size + 2 * i : -(6.5 + .62 * size + 2 * i), long * (.40 + .24 * i + .06 * Math.sin(index * 3.1)), size, index * 1.7 + i); }
}

export const lullaby: Vista = {
  garden, wayside,
  grows: ['moon-gate', 'lantern-tree', 'great-shell', 'night-bells', 'sleep-stones', 'moon-reeds', 'deep-lily'],
  hills: 15, beams: 1, mist: 1, disc: 2.1, pearl: [1, .78, .50], burn: [.80, 1.5],
  stops: [
    [0, pal([.006, .010, .036], [.020, .032, .078], [.085, .115, .19], [.008, .014, .036], [.12, .13, .17])],
    [.05, pal([.026, .040, .124], [.110, .150, .296], [.34, .42, .62], [.030, .043, .110], [.52, .53, .60])],
    [.13, pal([.052, .062, .200], [.230, .200, .390], [.46, .48, .70], [.048, .058, .160], [.70, .60, .62])],
    [.34, pal([.150, .165, .430], [.680, .420, .520], [.82, .68, .80], [.115, .120, .340], [1, .66, .46])],
    [.62, pal([.260, .310, .620], [.760, .600, .680], [.94, .84, .88], [.190, .190, .430], [1, .80, .60])],
    [1, pal([.260, .400, .720], [.600, .700, .860], [.92, .94, 1], [.170, .235, .490], [1, .92, .80])],
  ],
};
