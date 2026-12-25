import { type Field, type Form, egg, melt } from './sculpt';
const rock = (): Form => {
  const a = egg(0, .3, 0, .42, .42, .34, .2), b = egg(-.2, .12, .1, .3, .25, .26), c = egg(.12, .62, .02, .22, .3, .2, -.2);
  const field: Field = (x, y, z) => melt(melt(a(x, y, z), b(x, y, z), .1), c(x, y, z), .1) + .02 * Math.sin(x * 21 + z * 9) * Math.sin(y * 17) + .012 * Math.sin(x * 44) * Math.sin(z * 39 + y * 31);
  return { box: [-.55, .5, -.15, .98, .42], field, fine: 40, least: 9, blades: [], skin: 'void paint(Spot s,inout Coat o){ float g=grain(s.p*9.),r=ridge(s.p*5.); vec3 c=mix(ink(92.,84.,70.),ink(150.,128.,96.),g); c=mix(c,ink(150.,92.,104.),smoothstep(.5,.7,grain(s.p*4.+3.))*.7); o.c=c*(.6+.6*r); o.high=.02*g+.01*r; }' };
};
export const REEF_PROPS: Record<string, () => Form> = { 'reef-rock': rock };
