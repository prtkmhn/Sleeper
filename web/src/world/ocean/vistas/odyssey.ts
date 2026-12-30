// 8D Odyssey: a voyage among the stars, under water. Great rings of light stand in the way and you swim through them, croziers of stars roll up
// beside it, and over the hills turns a golden galaxy (its things: parts/props-dream.ts; its sky: `heaven` in vista.ts).
import { type Add, pal, type Vista } from './kind';

function garden(id: string, index: number, add: Add) {
  const k = index % 4, side = (index + (index >> 2)) % 2 ? -1 : 1, v = .5 + .5 * Math.sin(index * 2.4 + 1);
  // The middle of the ring lies a little beside the middle of the whole.
  const through = (forward: number, s: number, turned: boolean) => add((turned ? -1 : 1) * .105 * s, forward, s, turned ? Math.PI : 0);
  if (id === 'great-ring') { if (k === 0) through(0, 19 + 2 * v, side < 0); if (k === 2) for (let i = 0; i < 3; i++) through(i * 11 - 8, 18 + i * 1.6, i % 2 > 0); if (k === 3) add(side * 13, 8, 20, side * .8); }
  else if (id === 'great-spiral') {
    if (k === 1) { add(side * 7.4, 0, 17 + 2 * v, side > 0 ? Math.PI : 0); add(-side * 7.5, 8, 12, side > 0 ? 0 : Math.PI); add(-side * 5.6, -5, 7.5, index); }
    if (k === 3) { add(-side * 6.8, 0, 15, side > 0 ? 0 : Math.PI); add(side * 6, -7, 8, index); }
    if (k === 0) for (const s of [-1, 1]) add(s * 12.5, 10, 12 + 2 * v, s > 0 ? Math.PI : 0);
  }
}
function wayside(id: string, index: number, long: number, add: Add) {
  if (id === 'great-spiral') for (let i = 0; i < 2; i++) { const s = (index + i) % 2 ? 1 : -1, size = 8 + 6 * Math.abs(Math.sin(index * 1.3 + i * 2)); add(s * (4.2 + .22 * size), long * (.38 + .26 * i), size, (s > 0 ? Math.PI : 0) + .3 * Math.sin(index + i)); }
}

export const odyssey: Vista = {
  garden, wayside, dim: true,
  grows: ['great-ring', 'great-spiral', 'great-reeds'],
  hills: 13, beams: .25, mist: 1, disc: .95, orb: .8, pearl: [1, .70, .30], pearl2: [.62, .56, 1], burn: [1.25, 1.45], stars: 1, soil: [[.13, .12, .30], [.25, .22, .44], [.30, .22, .34]],
  stops: [
    [0, pal([.003, .003, .016], [.011, .009, .036], [.070, .068, .13], [.004, .004, .018], [.14, .10, .08])],
    [.05, pal([.010, .010, .056], [.048, .038, .140], [.32, .32, .56], [.013, .011, .056], [.62, .44, .28])],
    [.34, pal([.015, .015, .084], [.076, .058, .200], [.42, .42, .70], [.018, .016, .080], [.82, .58, .34])],
    [1, pal([.021, .022, .116], [.112, .084, .270], [.52, .52, .82], [.024, .022, .102], [.95, .70, .42])],
  ],
};
