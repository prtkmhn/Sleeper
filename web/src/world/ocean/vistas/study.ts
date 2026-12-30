// Study: tidy tall columns of kelp in rows, like the shelves of a quiet library, in a cool green.
import { type Add, pal, type Vista } from './kind';
import { days } from './shore';

/** Every seven metres a pair, whatever else happens: you can count on it. */
function wayside(id: string, _index: number, long: number, add: Add) {
  const n = Math.max(1, Math.round(long / 7));
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const z = (i + .5) * long / n;
    if (id === 'kelp-pillar') { add(s * 6.2, z, 15.4, 0); if (i % 4 === 1) add(s * 15, z, 15, 1); }
    else if (id === 'kelp-holdfast') { add(s * 9.2, z + 3.5, 1.1, 0); add(s * 12.2, z, 1.1, 0); }
    else if (id === 'moss-stones') add(s * 6.2, z + 3.5, 1.7, s);
    else if (id === 'moss-fern') for (let j = 0; j < 4; j++) add(s * (4.4 + .1 * (j % 2)), z + j * 1.75, 1.05, j);
  }
}
function garden(id: string, index: number, add: Add) {
  // A round reading room, with one large stone at its side.
  if (id === 'kelp-pillar') for (const s of [-1, 1]) for (let i = 0; i < 3; i++) add(s * (i === 1 ? 8.4 : 6.8), i * 6 - 6, 16.4, 0);
  else if (id === 'moss-stones') { add((index % 2 ? 1 : -1) * 6.2, 0, 4.2, index); add((index % 2 ? -1 : 1) * 6.4, 0, 2.6, index); }
}
export const study: Vista = {
  garden, wayside, planted: ['kelp-pillar', 'kelp-holdfast', 'moss-stones', 'moss-fern'], grows: ['kelp-pillar', 'kelp-holdfast', 'moss-stones', 'moss-fern'],
  hills: 3, beams: .7, mist: .35, disc: 1.4, pearl: [.86, 1, .90], burn: [.08, .45],
  stops: days(pal([.16, .40, .44], [.52, .68, .70], [.94, .98, .96], [.12, .26, .31], [.98, 1, .88]),
    pal([.18, .30, .36], [.64, .47, .39], [.86, .78, .70], [.09, .16, .22], [1, .72, .48]), pal([.010, .062, .092], [.028, .112, .140], [.34, .48, .50], [.008, .036, .050], [.46, .54, .52])),
  shore: {
    sand: [.80, .88, .78, .9], hollow: [.52, .68, .62, 0], carpet: [.34, .52, .46, .20], crust: [.60, .76, .66, .15], skin: [.62, 0, .75, .75],
    leaf: [.05, .26, .24], tip: [.44, .76, .56], stain: [.30, .54, .48], second: [.40, .64, .54], third: [.30, .54, .48], firm: .86, shoal: [.84, .96, .88], air: [.09, .3],
  },
};
