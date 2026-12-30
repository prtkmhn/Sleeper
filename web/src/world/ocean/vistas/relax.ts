// Relax: an evening in a cathedral of kelp. Two rows of old columns, their crowns meet above you, amber light between them and plum in the shade.
import { type Add, pal, type Vista } from './kind';
import { border, days } from './shore';

function garden(id: string, index: number, add: Add) {
  // The nave widens into a round chapel, its columns all leaning over one place.
  if (id === 'kelp-pillar') for (let i = 0; i < 8; i++) { const a = (i + .5) * Math.PI / 4; add(Math.sin(a) * 8.6, Math.cos(a) * 8.6, 16, a); }
  else if (id === 'rain-bells') for (let i = 0; i < 9; i++) { const a = i * .698, s = Math.sin(a); add((Math.abs(s) < .3 ? .3 * Math.sign(s || 1) : s) * 11, Math.cos(a) * 6, 1.9 + .5 * Math.sin(i * 2 + index), i); }
}
function wayside(id: string, index: number, long: number, add: Add) {
  if (id === 'kelp-pillar') for (let z = 11; z < long - 10; z += 7.4) for (const s of [-1, 1]) { const v = Math.sin(index * 3 + z + s); add(s * (5.7 + .3 * v), z + .5 * v, 15.6 + .8 * v, index + z + s); if (Math.floor(z) % 2) add(s * (12.5 + v), z + 3, 14 + v, z); }
  else if (id === 'rain-bells') border(add, index, long, 3, 3, 4, 1.1, 2.4, 1);
  else if (id === 'moss-stones') border(add, index, long, 6, 3.4, 5, 1.2, 3.6, 2);
}
export const relax: Vista = {
  garden, wayside, planted: ['kelp-pillar'], grows: ['kelp-pillar', 'moss-stones', 'moss-fern', 'rain-bells'],
  hills: 5, beams: 1.5, mist: .7, disc: 2.2, pearl: [1, .64, .30], burn: [.8, 1.3],
  stops: days(pal([.38, .25, .46], [.76, .53, .52], [.94, .78, .74], [.24, .14, .32], [1, .72, .46]),
    pal([.34, .16, .34], [.74, .36, .24], [.96, .64, .46], [.18, .070, .20], [1, .56, .26]), pal([.050, .034, .110], [.080, .066, .180], [.42, .36, .48], [.032, .016, .070], [.62, .42, .34])),
  shore: {
    sand: [.70, .56, .62, .55], hollow: [.42, .32, .52, 0], carpet: [.38, .27, .50, .50], crust: [.72, .50, .48, .26], skin: [.55, 0, .6, .85],
    leaf: [.32, .18, .34], tip: [.90, .62, .42], stain: [.56, .38, .52], second: [.72, .50, .48], third: [.44, .30, .54], firm: .84, shoal: [1, .74, .42], air: [.15, 1],
  },
};
