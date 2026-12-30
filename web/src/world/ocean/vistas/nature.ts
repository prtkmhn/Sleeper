// Nature: a forest in spring. Shafts of sun, moss on every stone, and old arches that the green has taken back.
import { type Add, pal, type Vista } from './kind';
import { border, days } from './shore';

function garden(id: string, index: number, add: Add) {
  const k = index % 3, side = index % 2 ? -1 : 1, v = .5 + .5 * Math.sin(index * 2.4 + 1);
  if (id === 'moss-arch') { if (k !== 1) add(0, 0, 12.8 + 1.2 * v, 0); else add(side * 13, 2, 13.4, side * -.5); }
  else if (id === 'moss-stones') for (let i = 0; i < 6; i++) add((i % 2 ? 1 : -1) * (k === 1 ? 4.6 + i * .8 : 7.8 + i * .5), i * 3 - 8, 2.6 + 1.7 * Math.abs(Math.sin(i * 2 + index)), i * 2.1);
  else if (id === 'kelp-holdfast') for (const s of [-1, 1]) for (let i = 0; i < 3; i++) add(s * (9 + 1.2 * i), i * 3 - 3, 1.2, i);
}
function wayside(id: string, index: number, long: number, add: Add) {
  if (id === 'moss-stones') border(add, index, long, 3.2, 3.2, 6, 1.2, 4.4, 1);
  else if (id === 'moss-fern') border(add, index, long, .7, 2.3, 7, .9, 2, 2);
  else if (id === 'kelp-holdfast') border(add, index, long, 2.9, 4.2, 9, .8, 1.3, 3);
  else if (id === 'moss-arch') add(index % 2 ? 14 : -14, long * .5, 12, index % 2 ? -.7 : .7);
}
export const nature: Vista = {
  garden, wayside, planted: ['moss-arch', 'kelp-holdfast'], grows: ['moss-arch', 'moss-stones', 'moss-fern', 'kelp-holdfast'],
  hills: 6, beams: 1.6, mist: .4, disc: 1.6, pearl: [.96, 1, .62], burn: [.10, .6],
  stops: days(pal([.34, .62, .42], [.72, .80, .62], [.98, 1, .84], [.16, .34, .24], [1, .95, .66]),
    pal([.30, .38, .34], [.74, .54, .34], [.94, .80, .60], [.14, .18, .18], [1, .70, .38]), pal([.022, .070, .094], [.046, .118, .130], [.36, .48, .46], [.012, .042, .050], [.50, .54, .48])),
  shore: {
    sand: [.84, .80, .60, .5], hollow: [.56, .60, .42, 0], carpet: [.42, .62, .24, .78], crust: [.62, .76, .36, .35], skin: [.70, 0, .9, .55],
    leaf: [.16, .36, .12], tip: [.74, .90, .34], stain: [.40, .58, .24], second: [.56, .72, .32], third: [.30, .50, .30], firm: .88, shoal: [.96, .92, .56], air: [.24, 1.2],
  },
};
