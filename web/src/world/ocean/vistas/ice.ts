// Ice: a cathedral under the floes. The day comes through the vault in turquoise and white, and where the sun gets in there is a touch of rose and gold
// (its things: parts/props-dream.ts and props-below.ts; its vault: `vault` in ground.ts).
import { type Add, pal, type Vista } from './kind';

/** The nave you swim down, a gate of ice, a chapel of broken blocks, a wide bright bay: one after the other, every time with other company. */
function garden(id: string, index: number, add: Add) {
  const k = index % 4, side = (index + (index >> 2)) % 2 ? -1 : 1, v = .5 + .5 * Math.sin(index * 2.4 + 1);
  if (id === 'ice-column') {
    if (k === 0) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) add(s * (6.1 + .5 * i + .5 * v), i * 10 - 10, 17 + .5 * Math.sin(i * 2 + index), i * 1.9 + index + s);
    if (k === 1) for (const s of [-1, 1]) add(s * 11, 8, 17, index + s);
    if (k === 2) { add(-side * 6.4, -4, 17.2, index); add(side * 9, 12, 17, index + 2); }
    if (k === 3) { add(side * 6, 0, 18, index); add(-side * 9.5, 13, 17, index * 2); }
  } else if (id === 'ice-gate') { if (k === 1) add(0, 0, 14.6 + 1.6 * v, side > 0 ? 0 : Math.PI); if (k === 3) add(-side * 12, 4, 13.4 + v, side * .7); }
  else if (id === 'ice-blocks') { if (k === 2) for (let i = 0; i < 5; i++) add(side * (5.2 + 1.7 * (i % 3)), i * 3.1 - 7, 3 + 2.6 * Math.abs(Math.sin(i * 1.7 + index)), i * 1.3); }
  else if (id === 'ice-shards') for (let i = 0; i < 6; i++) add((i % 2 ? 1 : -1) * (4.4 + 1.1 * (i % 3) + .6 * v), i * 3.4 - 8, 1.6 + 1.9 * Math.abs(Math.sin(i * 2.3 + index)), i + index);
}
/** Columns stand all the way, two by two, near ones and far ones. */
function wayside(id: string, index: number, long: number, add: Add) {
  if (id === 'ice-column') for (let i = 0; i < 2; i++) for (const s of [-1, 1]) add(s * (6.2 + 3 * Math.abs(Math.sin(index * 1.3 + i * 2 + s))), long * (.36 + .30 * i) + s * 2.2, 17 + .6 * Math.sin(index + i), index * 1.7 + i + s);
  if (id === 'ice-shards') for (let i = 0; i < 4; i++) add((i % 2 ? 1 : -1) * (4.3 + 1.3 * Math.abs(Math.sin(index + i * 1.9))), long * (.24 + .17 * i), 1.3 + 1.7 * Math.abs(Math.sin(index * 2.1 + i)), index + i);
}

export const ice: Vista = {
  garden, wayside,
  grows: ['ice-column', 'ice-gate', 'ice-crown', 'ice-shards', 'ice-teeth', 'ice-blocks', 'ice-lily', 'ice-gum'],
  hills: 9, beams: 1.5, mist: .8, disc: 1.7, pearl: [.62, .95, 1], burn: [.42, .85],
  stops: [
    [0, pal([.006, .020, .036], [.014, .034, .060], [.080, .13, .17], [.005, .014, .030], [.13, .13, .15])],
    [.05, pal([.040, .105, .180], [.070, .170, .260], [.34, .52, .60], [.014, .046, .096], [.52, .55, .60])],
    [.13, pal([.110, .190, .310], [.170, .250, .370], [.50, .60, .68], [.030, .076, .150], [.86, .66, .62])],
    [.34, pal([.40, .40, .56], [.640, .440, .500], [.90, .76, .78], [.090, .140, .260], [1, .66, .44])],
    [.62, pal([.70, .84, .90], [.400, .600, .680], [.96, .94, .92], [.050, .190, .320], [1, .82, .58])],
    [1, pal([.84, .97, 1], [.290, .640, .725], [1, 1, .99], [.040, .200, .340], [1, .88, .68])],
  ],
};
