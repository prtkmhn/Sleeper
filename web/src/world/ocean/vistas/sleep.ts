// Sleep: the darkest and the simplest. A wide soft valley, a low moon, and somebody very large who has been asleep here for a long time
// (parts/props-dream.ts). It is night at every hour, and with the timer it grows darker still.
import { type Add, pal, type Vista } from './kind';

/** She lies there with her head towards the way, then for a while nothing, then a pearl in the sand, then nothing again. */
function garden(id: string, index: number, add: Add) {
  const k = index % 3, side = (index + (index >> 1)) % 2 ? -1 : 1, v = .5 + .5 * Math.sin(index * 2.4 + 1);
  if (id === 'sleep-giant') { if (k === 0) add(side * 13, 6, 25 + 3 * v, side > 0 ? Math.PI + .5 : -.5); }
  else if (id === 'sleep-pearl') { if (k === 1) add(-side * 7.4, 0, 6.5 + 2 * v, index); if (k === 2) { add(side * 8.6, 6, 4, index); add(side * 5.6, 0, 1.9, index + 1); } }
  else if (id === 'sleep-rocks') { if (k === 1) for (let i = 0; i < 3; i++) add(-side * (11 + 2.6 * i), 4 - i * 2.4, 2.4 + 1.6 * Math.abs(Math.sin(i * 2 + index)), i * 2.1); if (k === 2) add(-side * 7, -3, 3.6 + v, index); }
}
function wayside(id: string, index: number, long: number, add: Add) {
  if (id === 'sleep-rocks') add((index % 2 ? 1 : -1) * (6.4 + 3 * Math.abs(Math.sin(index * 1.3))), long * .5, 2.6 + 2 * Math.abs(Math.sin(index * 2.1)), index);
}

export const sleep: Vista = {
  garden, wayside, dim: true,
  grows: ['sleep-giant', 'sleep-pearl', 'sleep-rocks', 'sleep-reeds'],
  hills: 22, beams: .55, mist: 1.5, disc: 2.6, orb: .68, pearl: [.52, .70, 1], burn: [.62, .95], soil: [[.16, .21, .34], [.28, .35, .51], [.16, .24, .37]],
  stops: [
    [0, pal([.003, .006, .018], [.008, .014, .036], [.055, .080, .13], [.003, .006, .018], [.09, .11, .16])],
    [.05, pal([.010, .018, .060], [.036, .058, .132], [.26, .35, .54], [.011, .019, .055], [.40, .48, .66])],
    [.34, pal([.014, .027, .088], [.056, .086, .188], [.31, .41, .62], [.015, .027, .078], [.54, .62, .82])],
    [1, pal([.019, .038, .118], [.080, .122, .250], [.36, .47, .70], [.019, .035, .098], [.64, .72, .92])],
  ],
};
