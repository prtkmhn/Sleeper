// Fire: the embers of a hearth at the bottom of the sea. Black glass and slow sparks, amber from below, and round it a dusk of plum and teal:
// warm where you are, cool where you are not (its things: parts/props-dream.ts and props-below.ts).
import { type Add, pal, type Vista } from './kind';

/** The gate, a street of chimneys, a great hearth with the smallest sitting round it, an open field of embers. */
function garden(id: string, index: number, add: Add) {
  const k = index % 4, side = (index + (index >> 2)) % 2 ? -1 : 1, v = .5 + .5 * Math.sin(index * 2.4 + 1);
  if (id === 'fire-gate') { if (k === 0) add(0, 0, 17.5 + 2 * v, side > 0 ? 0 : Math.PI); if (k === 3) add(-side * 17, 6, 15 + v, side * .6); }
  else if (id === 'fire-stack') {
    if (k === 0) for (const s of [-1, 1]) add(s * 12.5, 9, 15 + 3 * v, index + s);
    if (k === 1) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) add(s * (6.8 + .7 * i), i * 9 - 9, 14 + 5 * Math.abs(Math.sin(i * 2 + index + s)), i * 1.9 + index + s);
    if (k === 2) { add(side * 8.4, 4, 21 + 2 * v, index); add(side * 12, -2, 14, index + 1); add(-side * 10, 12, 16, index + 3); }
  } else if (id === 'fire-pillow') { if (k === 2 || k === 1) for (let i = 0; i < 6; i++) add((i % 2 ? side : -side) * (4.8 + 1.5 * (i % 3)), i * 3.2 - 8, 2.4 + 2.2 * Math.abs(Math.sin(i * 1.7 + index)), i * 1.3); }
  else if (id === 'fire-worms') for (let i = 0; i < 7; i++) add((i % 2 ? 1 : -1) * (4.3 + 1.1 * (i % 3) + .6 * v), i * 2.6 - 8, 1.5 + 1.5 * Math.abs(Math.sin(i * 2.3 + index)), i + index);
}
function wayside(id: string, index: number, long: number, add: Add) {
  if (id === 'fire-stack') for (let i = 0; i < 2; i++) for (const s of i ? [-1, 1] : [index % 2 ? 1 : -1]) add(s * (6.8 + 4 * Math.abs(Math.sin(index * 1.3 + i * 2 + s))), long * (.36 + .30 * i) + s * 2, 12 + 7 * Math.abs(Math.sin(index * 1.9 + i + s)), index * 1.7 + i + s);
  if (id === 'fire-worms') for (let i = 0; i < 3; i++) add((i % 2 ? 1 : -1) * (4.3 + 1.3 * Math.abs(Math.sin(index + i * 1.9))), long * (.24 + .2 * i), 1.6 + 1.3 * Math.abs(Math.sin(index * 2.1 + i)), index + i);
}

export const fire: Vista = {
  garden, wayside, dim: true,
  grows: ['fire-gate', 'fire-stack', 'fire-pillow', 'fire-worms', 'fire-reeds'],
  hills: 17, beams: .30, mist: 1.1, disc: 2.2, orb: .85, pearl: [1, .50, .17], burn: [1.0, 1.35],
  stops: [
    [0, pal([.004, .009, .016], [.018, .011, .022], [.080, .060, .064], [.004, .008, .016], [.16, .075, .035])],
    [.05, pal([.004, .052, .066], [.043, .038, .092], [.25, .29, .34], [.010, .024, .050], [.48, .20, .070])],
    [.34, pal([.006, .086, .106], [.070, .060, .142], [.37, .43, .50], [.013, .036, .072], [.58, .25, .085])],
    [1, pal([.008, .125, .150], [.098, .084, .195], [.48, .55, .64], [.016, .050, .094], [.66, .29, .095])],
  ],
};
