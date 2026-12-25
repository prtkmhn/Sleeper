// You: somebody who sits on the back of an animal, hair in the wind, with a lantern on a stick. One unit is one metre: this is how tall people sit.
// Dressed piece by piece (coat, sleeves, legs, head, hair, scarf), looking along +x like every animal.
import type { V3 } from '../math';
import { type Field, type Form, type Piece, egg, limb, melt, pieces } from './sculpt';

const S = Math.sin, C = Math.cos, bell = (v: number, w: number) => Math.exp(-((v / w) ** 2)), smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const chain = (points: V3[], from: number, to: number, soft = .03, flat = 1): Field => { const n = points.length - 1, l = points.slice(1).map((p, i) => limb(points[i], p, from + (to - from) * i / n, from + (to - from) * (i + 1) / n, flat)); return (x, y, z) => { let d = l[0](x, y, z); for (let i = 1; i < l.length; i++) d = melt(d, l[i](x, y, z), soft); return d; }; };

const coat = (): Field => {
  const seat = egg(-.015, .105, 0, .125, .105, .162), waist = egg(-.012, .28, 0, .086, .155, .116), chest = egg(-.022, .455, 0, .096, .150, .146, -.08), yoke = limb([-.034, .568, -.132], [-.034, .568, .132], .050, .050), neck = limb([-.028, .545, 0], [-.008, .680, 0], .080, .047);
  const skirt = egg(-.075, .070, 0, .185, .082, .212, .10), tail = egg(-.205, .030, .01, .125, .036, .150, .22);
  return (x, y, z) => {
    let d = melt(melt(seat(x, y, z), waist(x, y, z), .10), chest(x, y, z), .11); d = melt(melt(d, yoke(x, y, z), .07), neck(x, y, z), .06); d = melt(d, melt(skirt(x, y, z), tail(x, y, z), .07), .075);
    // It hangs from the shoulders, is gathered by the belt, and opens again over the seat. The folds run where the cloth is pulled.
    const a = Math.atan2(z, -x - .02), low = smooth(.24, .10, y), high = smooth(.58, .30, y) * (1 - low), belt = bell(y - .235, .030);
    d += low * (.0095 * S(a * 9 + 1.2 * S(y * 14)) + .0050 * S(a * 19 + y * 9 + 1)) + high * (.0055 * S(a * 6 + y * 16 + 1.5 * S(y * 11 + a)) + .0032 * S(a * 13 - y * 27));
    d += .0110 * belt - .0050 * bell(y - .275, .018) * (.6 + .4 * S(a * 17)) - .0045 * bell(y - .195, .018) * (.6 + .4 * S(a * 15 + 2));
    // The hollow of the back, and the pull between the shoulder blades.
    return d + (x < 0 ? .0075 * bell(z, .022) * bell(y - .42, .13) - .0060 * (bell(z - .066, .034) + bell(z + .066, .034)) * bell(y - .49, .060) : 0);
  };
};
const sleeve = (a: V3, b: V3, c: V3): Field => { const up = limb(a, b, .058, .046), low = limb(b, c, .046, .034); return (x, y, z) => { const d = melt(up(x, y, z), low(x, y, z), .035), near = Math.exp(-(((x - b[0]) ** 2 + (y - b[1]) ** 2 + (z - b[2]) ** 2) / .0075)), t = (x - b[0]) * 1.1 + (y - b[1]) + (z - b[2]) * .4; return d + near * .0070 * S(t * 86) + (1 - near) * .0034 * S(t * 47 + 2 * S(z * 30)); }; };
const leg = (s: number): Field => { const thigh = limb([.01, .100, .090 * s], [.285, .095, .238 * s], .082, .058), shin = limb([.285, .095, .238 * s], [.105, -.070, .322 * s], .054, .040), boot = egg(.050, -.088, .336 * s, .092, .036, .038, -.1); return (x, y, z) => { const d = melt(thigh(x, y, z), shin(x, y, z), .035); return melt(d + .0050 * S(x * 62 + y * 48) * bell(x - .24, .07) + .0024 * S(x * 38 - z * 44), boot(x, y, z), .018); }; };
const head = (): Field => { const skull = egg(.018, .815, 0, .094, .098, .074), jaw = egg(.058, .757, 0, .048, .054, .047), nose = egg(.112, .782, 0, .016, .018, .011, -.4), neck = limb([-.012, .655, 0], [.012, .765, 0], .044, .040), ears = [1, -1].map((s) => egg(.012, .790, .073 * s, .016, .026, .008)); return (x, y, z) => Math.min(melt(melt(melt(skull(x, y, z), jaw(x, y, z), .04), nose(x, y, z), .014), neck(x, y, z), .03), ears[0](x, y, z), ears[1](x, y, z)); };
const hair = (): Field => {
  const cap = egg(-.002, .826, 0, .099, .102, .087, -.12), locks: Field[] = [], loose: Field[] = [], rnd = (i: number) => { const k = S(i * 12.9 + 1) * 43758.5; return k - Math.floor(k); };
  // Broad soft locks fall from the crown over the back; the wind takes their ends, one more than the other. A few thin ones fly free.
  for (let i = 0; i < 17; i++) {
    const free = i > 10, u = free ? (i - 13.5) / 3 : i / 10 * 2 - 1, a = u * (free ? 1.3 : 1.85), r = rnd(i), x = -C(a), z = S(a), long = (.25 + .10 * r) * (1 - .30 * u * u), blow = (free ? .13 : .055) + .09 * r, w = .014 * S(i * 2.3), k = free ? 1.05 : .86;
    (free ? loose : locks).push(chain([[x * .050, .880, z * .044], [x * .090 * k, .815, z * .078 * k], [x * .092 * k - .012, .740, z * .078 * k + w], [x * .080 - blow * .45, .740 - long * .42, z * .074 - w], [x * .070 - blow * 1.05, .740 - long * .78, z * .070 + w * 1.3], [x * .064 - blow * 1.75, .740 - long, z * .062 - w]], free ? .011 : .034, free ? .0030 : .0070, .020));
  }
  return (x, y, z) => { let d = cap(x, y, z); for (const l of locks) d = melt(d, l(x, y, z), .030); for (const l of loose) d = melt(d, l(x, y, z), .008); const a = Math.atan2(z, -x - .01); d += .0011 * S(a * 27 + y * 19 + 2 * S(y * 13)) * smooth(.92, .84, y); return x > .046 && y < .870 ? Math.max(d, .004 + (x - .046) * .5) : d; };
};
const scarf = (): Field => { const ring = egg(-.010, .664, 0, .086, .040, .084, .16); return (x, y, z) => { const a = Math.atan2(z, -x); return ring(x, y, z) + .0066 * S(y * 135 + a * 1.6 + 1.8 * S(a * 2.5)); }; };
const hands = (): Field => { const palm = egg(.270, .428, .116, .026, .036, .024), knuckle = [0, 1, 2, 3].map((i) => egg(.288, .408 + i * .014, .110, .013, .0078, .020)), rest = egg(.188, .206, -.170, .042, .017, .027, -.45), finger = [0, 1, 2, 3].map((i) => limb([.205, .200, -.186 + i * .012], [.246, .176, -.190 + i * .014], .0078, .0062)); return (x, y, z) => { let a = palm(x, y, z), b = rest(x, y, z); for (const k of knuckle) a = melt(a, k(x, y, z), .005); for (const k of finger) b = melt(b, k(x, y, z), .006); return Math.min(a, b); }; };

export function rider(): Form {
  const list = (): Piece[] => [
    { id: 0, box: [-.345, .155, -.03, .715, -.235, .235], field: coat(), fine: 118 },
    { id: 0, box: [-.10, .30, .30, .64, .085, .295], field: sleeve([-.036, .556, .150], [.055, .375, .232], [.238, .418, .136]), fine: 128 },
    { id: 0, box: [-.10, .22, .18, .64, -.290, -.085], field: sleeve([-.036, .556, -.150], [-.006, .345, -.222], [.158, .226, -.176]), fine: 128 },
    { id: 1, box: [-.08, .355, -.135, .195, 0, .385], field: leg(1), fine: 96 }, { id: 1, box: [-.08, .355, -.135, .195, -.385, 0], field: leg(-1), fine: 96 },
    { id: 2, box: [-.08, .135, .64, .920, -.090, .090], field: head(), fine: 150 }, { id: 2, box: [.13, .31, .16, .475, -.21, .15], field: hands(), fine: 190 },
    { id: 3, box: [-.420, .105, .36, .945, -.125, .125], field: hair(), fine: 170 }, { id: 4, box: [-.110, .085, .60, .725, -.100, .100], field: scarf(), fine: 165 },
  ];
  return {
    box: [-.45, .36, -.14, .95, .39], field: (x, y, z) => { let d = 9; for (const p of list()) d = Math.min(d, p.field(x, y, z)); return d; }, fine: 100, blades: [],
    build: (detail) => {
      const you = pieces(list(), detail);
      you.tube([[.20, .10, .10], [.27, .42, .11], [.33, .72, .12], [.38, 1.0, .13], [.425, 1.16, .135], [.475, 1.20, .137], [.505, 1.165, .138]], () => .0085, 27, 8);
      you.tube([[.505, 1.165, .138], [.505, 1.13, .138]], () => .004, 28, 5);
      you.tube([[.505, 1.135, .138], [.505, 1.125, .138], [.505, 1.10, .138], [.505, 1.04, .138], [.505, 1.015, .138], [.505, 1.005, .138]], (t) => .012 + .034 * S(Math.PI * Math.min(1, .08 + t * .84)) ** .6, 21, 14);
      return you.done();
    },
    skin: `void paint(Spot s,inout Coat o){
  vec3 p=s.p,c; float a=atan(p.z,-p.x-.02), wool=grain(p*42.), wear=grain(p*7.+4.), big=grain(p*vec3(14.,6.,14.)+9.), high=0., thin=0.;
  if(s.c<.5){ // Heavy linen, warm grey, a little darker where hands and salt have been.
    float weave=(.5+.5*sin(p.y*760.))*(.5+.5*sin((p.x+p.z)*760.)); c=mix(ink(118.,104.,86.),ink(160.,144.,120.),.5*big+.5*wear)*(.86+.16*wool+.05*weave); c=mix(c,c*vec3(.58,.60,.64),smoothstep(.15,-.02,p.y+.10*(wear-.5)));
    float body_=step(abs(p.z),.150)*step(p.x,.11), belt=line(p.y-.235-.006*sin(a*2.),.017)*body_; c=mix(c,ink(70.,44.,28.)*(.75+.5*wool),smoothstep(.2,.6,belt)); c*=1.-.35*line(p.z,.0024)*step(p.x,-.02)*step(.27,p.y)*step(p.y,.60)*step(abs(p.z),.03); high=.0004*weave+.0010*wool+.0030*belt; thin=.06; }
  else if(s.c<1.5){ c=mix(ink(58.,58.,62.),ink(92.,90.,92.),.5*big+.5*wear)*(.85+.2*wool); float boot=smoothstep(-.035,-.055,p.y+.02*sin(p.x*20.)); c=mix(c,ink(66.,42.,28.)*(.7+.6*wear),boot); high=.0011*wool; }
  else if(s.c<2.5){ c=mix(ink(176.,122.,94.),ink(206.,154.,122.),wear)*(.94+.10*wool); high=.0004*wool; thin=.12; }
  else if(s.c<3.5){ float w_=a+.10*sin(p.y*22.)+.06*sin(p.y*51.+a*3.), strand=vnoise(vec3(w_*24.,p.y*4.+p.x*5.,2.)), fine_=vnoise(vec3(w_*95.,p.y*6.+p.x*7.,7.))*.6+vnoise(vec3(w_*210.,p.y*9.,3.))*.4; c=mix(ink(20.,14.,11.),ink(74.,50.,34.),smoothstep(.15,.95,.55*strand+.45*fine_)); c*=.80+.40*smoothstep(.80,.48,p.y)+.35*exp(-pow((p.y-.885)/.022,2.))*fine_; high=.0022*fine_+.0030*strand; thin=.12+.25*smoothstep(-.10,-.22,p.x); }
  else { float rib=.5+.5*sin(p.z*620.+p.y*300.); c=mix(ink(66.,33.,34.),ink(96.,52.,48.),.5*big+.5*wear)*(.80+.16*wool+.10*rib); high=.0014*rib+.0012*wool; thin=.10+.25*smoothstep(-.12,-.20,p.x); }
  o.c=c; o.high=high; o.thin=thin;
}`,
  };
}
/** Where the flame of the lantern is. */
export const FLAME = [.505, 1.06, .138] as const;
