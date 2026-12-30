// Recovery: a gentle lagoon. A meadow of sea grass, soft leather corals in rose, sage and mint, and a low sun.
import { type Add, pal, type Vista } from './kind';
import { border, days } from './shore';

function garden(id: string, index: number, add: Add) {
  const k = index % 3, side = index % 2 ? -1 : 1, v = .5 + .5 * Math.sin(index * 2.4 + 1);
  // Tall soft parasols that you glide between, a great shell in the grass, a ring of small ones round open sand.
  if (id === 'coral-leather') {
    if (k === 0) for (const s of [-1, 1]) for (let i = 0; i < 2; i++) add(s * (6.6 + 1.2 * i), i * 9 - 4 + s, 7.8 - i * 1.6 + v * .4, index + i * 2 + s);
    if (k === 1) for (let i = 0; i < 4; i++) add(-side * (5 + 1.6 * i), i * 3 - 6, 3 + 1.2 * i, i * 1.9);
    if (k === 2) for (let i = 0; i < 8; i++) { const s = i % 2 ? -1 : 1, bow = Math.cos((i >> 1) * .8 - 1.2); add(s * (3.6 + 4 * bow), (i >> 1) * 4.6 - 7, (i === 3 ? 4.6 : 2.8) + .8 * Math.abs(Math.sin(i * 2 + index)), i); }
  } else if (id === 'shore-shell' && k === 1) add(side * 7.4, 1, 6.4 + 1.6 * v, side > 0 ? Math.PI + .5 : -.5);
}
function wayside(id: string, index: number, long: number, add: Add) {
  if (id === 'coral-leather') { border(add, index, long, 4.2, 4, 6, 1.4, 5, 1); add((index % 2 ? 1 : -1) * 9.4, long * .5, 7.6, index); }
  else if (id === 'shore-grass') border(add, index, long, .42, 2.2, 9, .9, 2, 2);
  else if (id === 'coral-bush') border(add, index, long, 4.4, 3, 5, .7, 1.5, 3);
}
export const recovery: Vista = {
  garden, wayside, planted: ['coral-leather', 'shore-shell'], grows: ['coral-leather', 'shore-grass', 'shore-shell', 'coral-bush'],
  hills: 9, beams: .7, mist: .5, disc: 2, pearl: [1, .82, .74], burn: [.35, .9],
  stops: days(pal([.76, .62, .68], [.86, .78, .75], [1, .94, .90], [.36, .48, .44], [1, .82, .72]),
    pal([.48, .40, .56], [.80, .55, .55], [.94, .78, .78], [.22, .26, .34], [1, .66, .54]), pal([.050, .078, .130], [.090, .140, .190], [.42, .50, .54], [.024, .052, .072], [.54, .52, .54])),
  shore: {
    sand: [.97, .84, .78, .6], hollow: [.80, .72, .68, 0], carpet: [.56, .70, .54, .60], crust: [.84, .62, .62, .34], skin: [.55, 0, .7, 0],
    leaf: [.36, .56, .44], tip: [.80, .94, .72], stain: [.92, .58, .62], second: [.60, .76, .58], third: [.70, .92, .82], firm: .84, shoal: [.98, .84, .70], air: [.07, .7],
  },
};
