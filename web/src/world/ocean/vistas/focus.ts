// Focus: clear, ordered, quiet. Pale sand combed fine, terraces of white and turquoise coral, long views and few things.
import { type Add, pal, type Vista } from './kind';
import { days } from './shore';

function garden(id: string, index: number, add: Add) {
  const k = index % 3, side = index % 2 ? -1 : 1;
  // A stair of terraces that leads up into the light, then an avenue of fans, then two that stand opposite each other.
  if (id === 'coral-terrace') {
    if (k === 0) for (let i = 0; i < 4; i++) add(side * (5.6 + 2.6 * i), 8 - i * 4.4, 4 + 1.4 * i, .5 * i);
    if (k === 2) for (const s of [-1, 1]) add(s * 7.6, 0, 8, s > 0 ? 0 : Math.PI);
  } else if (id === 'coral-fan') { if (k === 1) for (const s of [-1, 1]) for (let i = 0; i < 4; i++) add(s * 5.6, i * 5 - 8, 4.6, s * -.35); else for (let i = 0; i < 3; i++) add(-side * (6 + 1.8 * i), i * 3 - 3, 4.8 - .9 * i, side * .35); }
}
function wayside(id: string, index: number, long: number, add: Add) {
  const side = index % 2 ? 1 : -1;
  if (id === 'coral-terrace') { add(side * 8.2, long * .34, 6.6, index); add(side * 12.6, long * .34 + 3.4, 8.4, index + 1); add(-side * 9.6, long * .72, 7.4, index + 2); }
  else if (id === 'coral-fan') for (let i = 0; i < 3; i++) { add(-side * (5.4 + i * 1.5), long * .30 + i * 2.6, 4.6 - .7 * i, side * .3); add(side * (5.4 + i * 1.5), long * .70 + i * 2.6, 4.2 - .6 * i, side * -.3); }
}
export const focus: Vista = {
  garden, wayside, planted: ['coral-terrace', 'coral-fan'], grows: ['coral-terrace', 'coral-fan'],
  hills: 5, beams: .8, mist: .18, disc: 1.5, pearl: [.80, .95, 1], burn: [.05, .35],
  stops: days(pal([.16, .56, .72], [.62, .82, .86], [.97, 1, 1], [.24, .50, .60], [1, .97, .88]),
    pal([.24, .42, .58], [.72, .54, .50], [.90, .82, .80], [.16, .26, .38], [1, .74, .54]), pal([.018, .070, .130], [.050, .130, .200], [.38, .50, .58], [.014, .046, .086], [.50, .56, .58])),
  shore: {
    sand: [.97, .95, .89, 1], hollow: [.76, .84, .84, 0], carpet: [.42, .74, .74, .10], crust: [.86, .92, .90, .12], skin: [.80, 0, 1.15, 0],
    leaf: [.16, .50, .52], tip: [.66, .92, .88], stain: [.20, .70, .74], second: [.93, .96, .95], third: [.46, .84, .84], firm: .88, shoal: [.86, .95, .97], air: [.06, .25],
  },
};
