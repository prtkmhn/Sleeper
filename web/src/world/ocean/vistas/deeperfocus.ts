// Deeper Focus: the blue drop-off. A great wall on one side, slender towers on the other, one deep blue, and the light far above.
import { type Add, pal, type Vista } from './kind';
import { days } from './shore';

/** The wall stays on one hand for a long while, and then the open water opens on that side instead. */
const hand = (index: number) => (Math.floor(index / 3) % 2 ? 1 : -1);
function garden(id: string, index: number, add: Add) {
  const s = hand(index), v = .5 + .5 * Math.sin(index * 2.4 + 1);
  if (id === 'coral-wall') add(s * 18, 0, 25 + 2 * v, s > 0 ? -Math.PI / 2 : Math.PI / 2);
  else if (id === 'coral-needle') { if (index % 3 === 1) for (const q of [-1, 1]) add(q * 6.6, q * 2, 15 + v, index + q); add(-s * (9 + 2 * v), 6, 15.5 - 2 * v, index); add(-s * 15, -5, 13, index + 2); add(-s * 21, 10, 16, index + 4); }
  else if (id === 'coral-fan') for (let i = 0; i < 3; i++) add(-s * (5 + i * 1.1), i * 2.6 - 3, 3.4 - .5 * i, s * .4);
}
function wayside(id: string, index: number, long: number, add: Add) {
  const s = hand(index);
  if (id === 'coral-wall') for (let i = 0; i < 2; i++) add(s * (18.5 + i), long * (.26 + .42 * i), 24 + 2 * i, s > 0 ? -Math.PI / 2 : Math.PI / 2);
  else if (id === 'coral-needle') for (let i = 0; i < 4; i++) add(-s * (8.6 + 5.4 * ((i * 2 + index) % 3)), long * (.16 + .22 * i), 11.5 + 4 * Math.abs(Math.sin(index + i * 2)), index + i);
  else if (id === 'coral-fan') for (let i = 0; i < 4; i++) add((i % 2 ? s : -s) * (4.8 + (i % 3)), long * (.14 + .24 * i), 2.2 + 1.4 * Math.abs(Math.sin(index + i)), i);
}
export const deeperfocus: Vista = {
  garden, wayside, planted: ['coral-wall', 'coral-needle', 'coral-fan'], grows: ['coral-wall', 'coral-needle', 'coral-fan'],
  hills: 17, beams: 1.5, mist: 1.5, disc: 1.15, pearl: [.62, .86, 1], burn: [.05, .4],
  stops: days(pal([.16, .50, .86], [.10, .36, .66], [.70, .88, 1], [.012, .10, .30], [.80, .94, 1]),
    pal([.17, .24, .58], [.30, .22, .50], [.70, .66, .88], [.040, .060, .24], [.96, .70, .66]), pal([.012, .044, .130], [.022, .074, .170], [.30, .44, .66], [.006, .020, .070], [.44, .54, .66])),
  shore: {
    sand: [.36, .58, .80, .5], hollow: [.18, .36, .62, 0], carpet: [.10, .26, .50, .55], crust: [.30, .42, .74, .25], skin: [.85, 0, .55, 0],
    leaf: [.06, .22, .44], tip: [.40, .66, .90], stain: [.24, .46, .80], second: [.40, .62, .92], third: [.46, .44, .84], firm: .90, shoal: [.74, .88, 1], air: [.13, .3],
  },
};
