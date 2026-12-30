// Uplift: a golden morning over a generous coral garden, and arches of coral to swim through.
import { type Add, pal, type Vista } from './kind';
import { border, days } from './shore';

function garden(id: string, index: number, add: Add) {
  const k = index % 4, side = index % 2 ? -1 : 1, v = .5 + .5 * Math.sin(index * 2.4 + 1);
  if (id === 'coral-arch') { if (k !== 3) add(0, 0, 12.6 + 1.4 * v, k === 2 ? .3 : 0); if (k === 2) add(side * 5, 15, 11, -.35); }
  else if (id === 'coral-terrace') {
    if (k === 3) for (let i = 0; i < 4; i++) add((i % 2 ? 1 : -1) * (7.4 + i * .8), i * 4 - 6, 7.8 - i * .8, i * 1.7);
    else for (const s of [-1, 1]) add(s * (11.5 + v), 5 * s - 3, 6.4 + 1.6 * v, index + s);
  } else if (id === 'coral-fan') for (let i = 0; i < 6; i++) add((i % 2 ? 1 : -1) * (6.1 + .7 * (i >> 1)), (i >> 1) * 4.4 - 9, 2.8 + 1.5 * Math.abs(Math.sin(index + i)), .25 * Math.sin(i * 2 + index));
}
function wayside(id: string, index: number, long: number, add: Add) {
  if (id === 'coral-terrace') border(add, index, long, 7.5, 5.2, 4, 3, 8, 1);
  else if (id === 'coral-fan') border(add, index, long, 5.2, 4.2, 5, 1.6, 4.4, 2);
  else if (id === 'coral-bush') border(add, index, long, 1.25, 2.7, 6, .8, 2.2, 3);
  else if (id === 'coral-leather') border(add, index, long, 5.6, 3.6, 6, 1.2, 3.4, 5);
  else if (id === 'coral-arch') add(index % 2 ? 15 : -15, long * .55, 11, index % 2 ? -.6 : .6);
}
export const uplift: Vista = {
  garden, wayside, planted: ['coral-arch', 'coral-terrace', 'coral-fan', 'coral-leather'],
  grows: ['coral-arch', 'coral-terrace', 'coral-fan', 'coral-bush', 'coral-leather', 'shore-grass'],
  hills: 6, beams: 1.1, mist: .25, disc: 1.7, pearl: [1, .74, .46], burn: [.10, .55],
  stops: days(pal([.17, .50, .74], [.76, .62, .55], [1, .95, .88], [.24, .36, .50], [1, .86, .60]),
    pal([.30, .36, .56], [.80, .52, .42], [.96, .76, .64], [.20, .18, .34], [1, .64, .38]), pal([.022, .070, .150], [.072, .128, .230], [.42, .46, .58], [.022, .040, .100], [.54, .50, .52])),
  shore: {
    sand: [.94, .80, .64, .85], hollow: [.80, .60, .54, 0], carpet: [.62, .74, .62, .34], crust: [.94, .62, .52, .34], skin: [.75, 0, 1.0, 0],
    leaf: [.12, .42, .42], tip: [.52, .84, .66], stain: [1, .56, .52], second: [1, .76, .56], third: [.30, .78, .78], firm: .86, shoal: [1, .50, .16], air: [.10, .8],
  },
};
