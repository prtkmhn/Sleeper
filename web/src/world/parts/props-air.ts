// What stands in the open sea under the four skies: an arch the waves have cut, a lone stack, round stones to step on, a slender rock with a few
// bushes on its head, and an island with old round trees. y is up, the water stands at about 0, about one unit tall. Pale stone and soft edges:
// they are seen from the air, against the light.
import { type Field, type Form, egg, limb, melt } from './sculpt';

const { abs, floor, sin, cos } = Math;
const hash = (x: number, y: number, z: number) => { const s = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - floor(s); };
const dice = (n: number) => hash(n, 3.7, 0);
/** Soft noise, 0..1. */
const soft: Field = (x, y, z) => {
  const i = floor(x), j = floor(y), k = floor(z), s = (t: number) => t * t * (3 - 2 * t), a = s(x - i), b = s(y - j), c = s(z - k), l = (p: number, q: number, t: number) => p + (q - p) * t;
  const row = (m: number, n: number) => l(hash(i, j + m, k + n), hash(i + 1, j + m, k + n), a);
  return l(l(row(0, 0), row(1, 0), b), l(row(0, 1), row(1, 1), b), c);
};
const crease: Field = (x, y, z) => 1 - abs(2 * soft(x, y, z) - 1);
/** Many round things melted into one: only those close by are asked. */
const all = (k: number, list: Field[]): Field => (x, y, z) => { let d = 9; for (const f of list) { const e = f(x, y, z); if (e < d + k) d = melt(d, e, k); } return d; };
/** Weather has worked on it: lying beds of stone, and long clefts down its sides. */
const worn = (f: Field, beds: number, clefts: number): Field => (x, y, z) => {
  const d = f(x, y, z); if (d > .16) return d * .8;
  return (d + beds * (soft(x * 2.2, y * 17 + 1.2 * soft(x * 3, y * 2, z * 3), z * 2.2) - .5) + clefts * (crease(x * 8, y * 1.7, z * 8) - .55) + .03 * (soft(x * 5, y * 4, z * 5) - .5)) * .74;
};
/** Warm pale rock in beds, dark and wet at its foot, and green where it is level. */
const ROCK = `vec3 rock(Spot s,out float high,float green){vec3 p=s.p;float g=grain(p*5.),f=grain(p*24.),r=ridge(p*vec3(9.,2.,9.)),b=grain(vec3(p.x*2.,p.y*19.+g*1.5,p.z*2.));
 vec3 c=mix(ink(170.,136.,116.),ink(246.,220.,188.),smoothstep(.22,.78,b*.62+g*.38));c=mix(c,ink(196.,150.,128.),smoothstep(.58,.78,grain(p*vec3(3.,9.,3.)+5.))*.45);c*=.70+.30*r+.10*(f-.5);
 float up=smoothstep(.40,.80,s.n.y+.40*(f-.5)+.20*(g-.5));vec3 grass=mix(ink(70.,98.,58.),ink(158.,170.,96.),f);c=mix(c,grass,up*green);high=.014*r+.004*b+.004*f;return c;}`;

const arch = (): Form => {
  const legs = all(.09, [limb([-.43, -.12, 0], [-.37, .60, 0], .160, .115), limb([.43, -.12, 0], [.38, .56, 0], .130, .098), limb([-.38, .75, 0], [.06, .84, 0], .115, .095), limb([.02, .84, 0], [.40, .63, 0], .094, .098), egg(-.43, .66, 0, .165, .24, .15, .1), limb([-.56, -.12, .04], [-.54, .16, .03], .09, .05)]);
  return {
    tall: true, box: [-.70, .62, -.12, 1.03, .24], field: worn(legs, .034, .046), fine: 46, least: 15, blades: [],
    skin: `${ROCK}void paint(Spot s,inout Coat o){float h;o.c=rock(s,h,smoothstep(.55,.80,s.p.y));o.high=h;}`,
  };
};
const stack = (): Form => {
  const body = all(.07, [limb([0, -.12, 0], [.02, .60, 0], .185, .125), limb([.02, .56, 0], [.05, .86, 0], .125, .088), limb([-.19, -.12, .02], [-.15, .30, .02], .12, .070), limb([.17, -.12, .05], [.15, .16, .04], .10, .06)]);
  return {
    tall: true, box: [-.36, .32, -.12, 1.0, .26], field: worn(body, .036, .050), fine: 42, least: 13, blades: [],
    skin: `${ROCK}void paint(Spot s,inout Coat o){float h;o.c=rock(s,h,smoothstep(.62,.86,s.p.y));o.high=h;}`,
  };
};

/** Rounded by a very long time of small waves: wide, low, and level enough to stand on. */
const stone = (): Form => {
  const a = egg(0, .02, 0, .50, .165, .42, .03), b = egg(.05, .115, 0, .37, .095, .31, -.03);
  const field: Field = (x, y, z) => (melt(a(x, y, z), b(x, y, z), .09) + .020 * (soft(x * 4, y * 4, z * 4) - .5)) * .9;
  return {
    box: [-.56, .56, -.17, .26, .48], field, fine: 30, least: 14, blades: [],
    skin: `void paint(Spot s,inout Coat o){vec3 p=s.p;float g=grain(p*4.),f=grain(p*21.),k=grain(p*62.);vec3 c=mix(ink(196.,190.,176.),ink(250.,243.,226.),smoothstep(.2,.8,g*.65+f*.35));
      float vein=smoothstep(.035,.0,abs(grain(p*vec3(2.6,5.,2.6)+3.)-.5));c=mix(c,ink(255.,252.,244.),vein*.7);c*=.93+.14*(k-.5);
      float moss=smoothstep(.56,.72,grain(p*5.+9.)+.25*(f-.5))*smoothstep(.4,.85,s.n.y);c=mix(c,mix(ink(126.,160.,128.),ink(186.,206.,160.),f),moss*.62);c=mix(c,ink(150.,166.,156.),smoothstep(.075,.02,p.y));o.c=c;o.high=.004*f+.004*vein+.006*moss;}`,
  };
};
/** A tuft of bushes: small round crowns that lean on one another. */
const tuft = (x: number, y: number, z: number, r: number, n: number, salt: number) => Array.from({ length: n }, (_, i) => { const a = i * 2.4 + salt, d = i ? r * (.55 + .4 * dice(salt + i)) : 0, q = r * (i ? .48 + .24 * dice(salt * 3 + i) : .72); return egg(x + cos(a) * d, y + r * .22 * dice(salt + i * 5), z + sin(a) * d * .8, q, q * .78, q); });
const LEAF = `vec3 leaf(Spot s,out float high){float g=grain(s.p*17.),f=grain(s.p*46.);vec3 k=plates(s.p*30.,.9);vec3 c=mix(ink(58.,92.,74.),ink(150.,182.,122.),smoothstep(.2,.85,g*.5+f*.3+.3*s.n.y));high=.018*g+.012*(1.-k.y);return c*(.78+.3*f);}`;
const slim = (): Form => {
  const body = all(.06, [limb([0, -.12, 0], [-.012, .30, 0], .105, .072), limb([-.012, .30, 0], [.02, .62, 0], .072, .088), limb([.02, .62, 0], [.012, .84, 0], .088, .066), limb([.09, -.12, .03], [.085, .14, .03], .065, .036)]), rock = worn(body, .022, .024), green = all(.03, tuft(.012, .915, 0, .080, 6, 2.1));
  return {
    tall: true, box: [-.20, .22, -.12, 1.03, .20], field: (x, y, z) => y > .78 ? melt(rock(x, y, z), green(x, y, z) * .8, .012) : rock(x, y, z), fine: 52, least: 17, blades: [],
    skin: `${ROCK}${LEAF}void paint(Spot s,inout Coat o){float h,l;vec3 a=rock(s,h,.8*smoothstep(.70,.84,s.p.y)),b=leaf(s,l);float k=smoothstep(.862,.884,s.p.y+.02*(grain(s.p*20.)-.5));a=mix(a,ink(238.,228.,206.),.34);o.c=mix(a,b,k);o.high=mix(h*.6,l,k);}`,
  };
};

/** Trunks that part once, and wide round crowns, as a child draws them. */
const TREES: [x: number, z: number, high: number, wide: number][] = [[-.13, .02, .56, .165], [.13, .05, .40, .130], [.33, .02, .245, .092], [-.36, .03, .27, .100], [-.02, .15, .30, .088]];
const isle = (): Form => {
  const land = all(.10, [egg(0, -.02, 0, .56, .115, .30), egg(-.14, .035, 0, .30, .105, .21, .05), egg(.20, .015, .02, .24, .075, .17, -.06), egg(-.46, .0, .03, .13, .055, .10)]);
  const wood = all(.02, TREES.flatMap(([x, z, h, w]): Field[] => [limb([x, .02, z], [x + .016, h * .62, z], .017 + w * .05, .012), limb([x + .012, h * .52, z], [x + w * .5, h * .82, z + .01], .012, .007), limb([x + .012, h * .50, z], [x - w * .5, h * .80, z], .012, .007)]));
  const crown = all(.028, TREES.flatMap(([x, z, h, w], i) => tuft(x, h, z, w, 8, i * 1.7 + .6)));
  return {
    tall: true, box: [-.62, .60, -.12, .76, .36], field: (x, y, z) => { let g = land(x, y, z); if (g < .12) g += .022 * (soft(x * 9, y * 9, z * 9) - .5); let c = crown(x, y, z); if (c < .06) c += .012 * (soft(x * 34, y * 34, z * 34) - .5); return melt(melt(g, wood(x, y, z), .03), c * .8, .010); },
    fine: 50, least: 20, blades: [],
    skin: `${ROCK}${LEAF}void paint(Spot s,inout Coat o){float h,l,g=grain(s.p*20.);vec3 a=rock(s,h,1.),b=leaf(s,l);float crown_=smoothstep(.165,.195,s.p.y+.02*(g-.5)),stem=step(.115,s.p.y)*(1.-crown_);o.c=mix(mix(a,ink(92.,74.,70.),stem),b,crown_);o.high=mix(h*.6,l,crown_);o.thin=.20*crown_;}`,
  };
};
export const AIR_PROPS: Record<string, () => Form> = { 'sea-arch': arch, 'sea-stack': stack, 'step-stone': stone, 'slim-rock': slim, 'tree-isle': isle };
export type AirProp = 'sea-arch' | 'sea-stack' | 'step-stone' | 'slim-rock' | 'tree-isle';
/** Where the two legs of the arch stand, how thick they are and how high the hollow is, of its size. */
export const ARCH = { legs: [[-.42, .19], [.42, .155]], top: .62 } as const;
