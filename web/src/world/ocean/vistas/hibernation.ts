// Hibernation: a grove to crawl into for the winter. Bamboo stands close on both sides, garlands of small lamps hang from stem to stem,
// teal ones and violet ones, and every now and then the grove closes over the way (parts/props-dream.ts).
import { type Add, pal, type Vista } from './kind';

function garden(id: string, index: number, add: Add) {
  const k = index % 3, side = index % 2 ? -1 : 1, v = .5 + .5 * Math.sin(index * 2.4 + 1);
  if (id === 'night-bower') { if (k === 0) for (let i = 0; i < 2; i++) add(0, i * 11 - 5, 16.5 + 1.5 * v - i * .8, i ? 0 : Math.PI); if (k === 2) add(0, 0, 17.5, side > 0 ? 0 : Math.PI); }
  else if (id === 'night-bamboo') {
    if (k === 1) for (const s of [-1, 1]) for (let i = 0; i < 4; i++) add(s * (5.4 + 1.5 * (i % 2) + .5 * v), i * 5 - 9, 11 + 3 * Math.abs(Math.sin(i * 2 + index + s)), i * 1.9 + index + s);
    else for (const s of [-1, 1]) add(s * 9.6, 8, 12 + 2 * v, index + s);
  } else if (id === 'night-garland') for (let i = 0; i < 8; i++) add((i % 2 ? 1 : -1) * (4 + 1 * (i % 3) + .6 * v), i * 2.7 - 9, 1.6 + 1.7 * Math.abs(Math.sin(i * 2.3 + index)), i + index);
}
function wayside(id: string, index: number, long: number, add: Add) {
  if (id === 'night-bamboo') for (let i = 0; i < 4; i++) for (const s of [-1, 1]) add(s * (5.3 + 2.8 * Math.abs(Math.sin(index * 1.3 + i * 2 + s))), long * (.26 + .16 * i) + s * 1.5, 8.5 + 4.5 * Math.abs(Math.sin(index * 1.9 + i + s)), index * 1.7 + i + s);
  if (id === 'night-garland') for (let i = 0; i < 4; i++) add((i % 2 ? 1 : -1) * (4 + 1.3 * Math.abs(Math.sin(index + i * 1.9))), long * (.2 + .19 * i), 1.5 + 1.4 * Math.abs(Math.sin(index * 2.1 + i)), index + i);
}

export const hibernation: Vista = {
  garden, wayside, dim: true,
  grows: ['night-bower', 'night-bamboo', 'night-garland', 'night-reeds'],
  hills: 12, beams: .45, mist: 1.5, disc: 1.3, orb: .40, pearl: [.22, .98, .80], pearl2: [.60, .30, 1], burn: [1.15, 1.35], soil: [[.13, .21, .29], [.24, .36, .42], [.38, .26, .58]],
  stops: [
    [0, pal([.002, .009, .014], [.006, .022, .026], [.050, .095, .10], [.003, .008, .016], [.07, .13, .14])],
    [.05, pal([.010, .025, .050], [.022, .068, .082], [.21, .34, .38], [.013, .024, .052], [.36, .56, .56])],
    [.34, pal([.015, .036, .072], [.033, .102, .120], [.30, .44, .48], [.018, .034, .076], [.48, .70, .68])],
    [1, pal([.020, .050, .096], [.044, .140, .160], [.38, .54, .58], [.022, .046, .096], [.58, .82, .78])],
  ],
};
