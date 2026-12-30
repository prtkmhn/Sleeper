// Rain: a grey-blue forest under rain. Rings open and close on the surface above, and small warm lights are lit below.
import { type Add, pal, type Vista } from './kind';
import { border, days } from './shore';

function garden(id: string, index: number, add: Add) {
  const k = index % 3, side = index % 2 ? -1 : 1;
  // A hollow full of lights, with old trunks round it to shelter under.
  if (id === 'rain-bells') for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 2.6 + 6 * Math.sqrt(i / 14), x = Math.cos(a) * r; add(x + (x < 0 ? -1.4 : 1.4), Math.sin(a) * r, 1.4 + 1.3 * Math.abs(Math.sin(i * 1.7 + index)), i); }
  else if (id === 'kelp-pillar') { if (k !== 1) for (const s of [-1, 1]) add(s * 6.6, s * 2, 16, index + s); else for (let i = 0; i < 3; i++) add(side * (6.4 + 3.2 * i), i * 5 - 5, 16 - i, i); }
  else if (id === 'moss-stones') for (let i = 0; i < 4; i++) add(-side * (5 + 1.8 * i), i * 2.4 - 3, 2 + 1.9 * Math.abs(Math.sin(i + index)), i * 2);
}
function wayside(id: string, index: number, long: number, add: Add) {
  if (id === 'rain-bells') border(add, index, long, 1.7, 2.5, 6, 1, 2.6, 1);
  else if (id === 'kelp-holdfast') border(add, index, long, 3.6, 4.4, 10, .8, 1.3, 3);
  else if (id === 'moss-stones') border(add, index, long, 4.6, 3.4, 6, 1.3, 4.4, 2);
  else if (id === 'kelp-pillar') { const s = index % 2 ? 1 : -1; add(s * 7, long * .36, 15.4, index); add(-s * 8, long * .66, 15, index + 2); }
}
export const rain: Vista = {
  garden, wayside, planted: ['kelp-pillar', 'kelp-holdfast'], grows: ['kelp-pillar', 'kelp-holdfast', 'moss-stones', 'moss-fern', 'rain-bells'],
  hills: 7, beams: .35, mist: .9, disc: 1.3, pearl: [1, .66, .34], burn: [1.0, 1.5],
  stops: days(pal([.32, .42, .52], [.52, .62, .70], [.82, .90, .98], [.17, .24, .33], [.84, .90, .96]),
    pal([.24, .28, .40], [.52, .39, .43], [.72, .68, .74], [.13, .15, .24], [.86, .62, .54]), pal([.026, .054, .096], [.046, .092, .146], [.34, .42, .52], [.012, .028, .056], [.44, .48, .54])),
  shore: {
    sand: [.60, .68, .74, .55], hollow: [.38, .47, .56, 0], carpet: [.22, .36, .40, .60], crust: [.44, .50, .60, .30], skin: [.85, .75, .35, .75],
    leaf: [.08, .19, .24], tip: [.42, .58, .56], stain: [.34, .44, .50], second: [.42, .50, .60], third: [.30, .44, .44], firm: .86, shoal: [.80, .88, .96], air: [.05, .4], pearl: [1, .70, .40],
  },
};
