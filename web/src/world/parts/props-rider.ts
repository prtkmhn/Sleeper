// You: somebody who sits on the back of an animal, hair in the wind, with a lantern on a stick. One unit is one metre: this is how tall people sit.
// Dressed piece by piece (coat, sleeves, legs, head, hair, scarf), looking along +x like every animal.
// On the glass you are as tall as a thumbnail, so the cloth is cut from few triangles: its large folds are modelled, the light on
// every fold is painted (`folds` below). `plain`: the same piece without its folds.
import type { V3 } from '../math';
import { type Field, type Form, type Piece, egg, limb, melt, pieces } from './sculpt';

const S = Math.sin, C = Math.cos, bell = (v: number, w: number) => Math.exp(-((v / w) ** 2)), smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const chain = (points: V3[], from: number, to: number, soft = .03, flat = 1): Field => { const n = points.length - 1, l = points.slice(1).map((p, i) => limb(points[i], p, from + (to - from) * i / n, from + (to - from) * (i + 1) / n, flat)), r = Math.max(from, to), lo = [0, 1, 2].map((k) => Math.min(...points.map((p) => p[k])) - r), hi = [0, 1, 2].map((k) => Math.max(...points.map((p) => p[k])) + r); return (x, y, z) => {
  // Far from the box round it, the way to the box is good enough.
  const a = Math.max(0, lo[0] - x, x - hi[0]), b = Math.max(0, lo[1] - y, y - hi[1]), c = Math.max(0, lo[2] - z, z - hi[2]); if (a * a + b * b + c * c > .0064) return Math.sqrt(a * a + b * b + c * c);
  let d = l[0](x, y, z); for (let i = 1; i < l.length; i++) d = melt(d, l[i](x, y, z), soft); return d; }; };

const coat = (folds: boolean): Field => {
  const seat = egg(-.015, .105, 0, .125, .105, .162), waist = egg(-.012, .28, 0, .086, .155, .116), chest = egg(-.022, .455, 0, .096, .150, .146, -.08), yoke = limb([-.034, .568, -.132], [-.034, .568, .132], .050, .050), neck = limb([-.028, .545, 0], [-.008, .680, 0], .080, .047);
  const skirt = egg(-.075, .070, 0, .185, .082, .212, .10), tail = egg(-.205, .030, .01, .125, .036, .150, .22);
  return (x, y, z) => {
    let d = melt(melt(seat(x, y, z), waist(x, y, z), .10), chest(x, y, z), .11); d = melt(melt(d, yoke(x, y, z), .07), neck(x, y, z), .06); d = melt(d, melt(skirt(x, y, z), tail(x, y, z), .07), .075);
    // It hangs from the shoulders, is gathered by the belt, and opens again over the seat. The folds run where the cloth is pulled.
    const belt = bell(y - .235, .030);
    if (folds) { const a = Math.atan2(z, -x - .02), low = smooth(.24, .10, y), high = smooth(.58, .30, y) * (1 - low); d += low * .0095 * S(a * 9 + 1.2 * S(y * 14)) + high * .0055 * S(a * 6 + y * 16 + 1.5 * S(y * 11 + a)); }
    d += .0110 * belt - .0030 * bell(y - .275, .018) - .0027 * bell(y - .195, .018);
    // The hollow of the back, and the pull between the shoulder blades.
    return d + (x < 0 ? .0075 * bell(z, .022) * bell(y - .42, .13) - .0060 * (bell(z - .066, .034) + bell(z + .066, .034)) * bell(y - .49, .060) : 0);
  };
};
const sleeve = (a: V3, b: V3, c: V3): Field => { const up = limb(a, b, .058, .046), low = limb(b, c, .046, .034); return (x, y, z) => melt(up(x, y, z), low(x, y, z), .035); };
const leg = (s: number): Field => { const thigh = limb([.01, .100, .090 * s], [.285, .095, .238 * s], .082, .058), shin = limb([.285, .095, .238 * s], [.105, -.070, .322 * s], .054, .040), boot = egg(.050, -.088, .336 * s, .092, .036, .038, -.1); return (x, y, z) => { const d = melt(thigh(x, y, z), shin(x, y, z), .035); return melt(d, boot(x, y, z), .018); }; };
const head = (): Field => { const skull = egg(.018, .815, 0, .094, .098, .074), jaw = egg(.058, .757, 0, .048, .054, .047), nose = egg(.112, .782, 0, .016, .018, .011, -.4), neck = limb([-.012, .655, 0], [.012, .765, 0], .044, .040), ears = [1, -1].map((s) => egg(.012, .790, .073 * s, .016, .026, .008)); return (x, y, z) => Math.min(melt(melt(melt(skull(x, y, z), jaw(x, y, z), .04), nose(x, y, z), .014), neck(x, y, z), .03), ears[0](x, y, z), ears[1](x, y, z)); };
const hair = (): { mass: Field; loose: V3[][] } => {
  const cap = egg(-.002, .826, 0, .099, .102, .087, -.12), locks: Field[] = [], loose: V3[][] = [], rnd = (i: number) => { const k = S(i * 12.9 + 1) * 43758.5; return k - Math.floor(k); };
  // Broad soft locks fall from the crown over the back; the wind takes their ends, one more than the other. A few thin ones fly free.
  for (let i = 0; i < 17; i++) {
    const free = i > 10, u = free ? (i - 13.5) / 3 : i / 10 * 2 - 1, a = u * (free ? 1.3 : 1.85), r = rnd(i), x = -C(a), z = S(a), long = (.25 + .10 * r) * (1 - .30 * u * u), blow = (free ? .13 : .055) + .09 * r, w = .014 * S(i * 2.3), k = free ? 1.05 : .86;
    const line: V3[] = [[x * .050, .880, z * .044], [x * .090 * k, .815, z * .078 * k], [x * .092 * k - .012, .740, z * .078 * k + w], [x * .080 - blow * .45, .740 - long * .42, z * .074 - w], [x * .070 - blow * 1.05, .740 - long * .78, z * .070 + w * 1.3], [x * .064 - blow * 1.75, .740 - long, z * .062 - w]];
    if (free) loose.push(line.slice(1)); else locks.push(chain(line, .034, .0085, .020));
  }
  return { loose, mass: (x, y, z) => { let d = cap(x, y, z); for (const l of locks) d = melt(d, l(x, y, z), .030); return x > .046 && y < .870 ? Math.max(d, .004 + (x - .046) * .5) : d; } };
};
const scarf = (folds: boolean): Field => { const ring = egg(-.010, .664, 0, .086, .040, .084, .16); return (x, y, z) => { const a = Math.atan2(z, -x); return ring(x, y, z) + (folds ? .0066 * S(y * 135 + a * 1.6 + 1.8 * S(a * 2.5)) : 0); }; };
const hands = (): Field => { const palm = egg(.270, .428, .116, .026, .036, .024), knuckle = [0, 1, 2, 3].map((i) => egg(.288, .408 + i * .014, .110, .013, .0078, .020)), rest = egg(.188, .206, -.170, .042, .017, .027, -.45), finger = [0, 1, 2, 3].map((i) => limb([.205, .200, -.186 + i * .012], [.246, .176, -.190 + i * .014], .0078, .0062)); return (x, y, z) => { let a = palm(x, y, z), b = rest(x, y, z); for (const k of knuckle) a = melt(a, k(x, y, z), .005); for (const k of finger) b = melt(b, k(x, y, z), .006); return Math.min(a, b); }; };

export function rider(): Form {
  let cut: { list: Piece[]; loose: V3[][] } | undefined;
  const tailor = () => {
    if (cut) return cut;
    const { mass, loose } = hair();
    return cut = { loose, list: [
      { id: 0, box: [-.345, .155, -.03, .715, -.235, .235], field: coat(true), plain: coat(false), fine: 41 },
      { id: .25, box: [-.10, .30, .30, .64, .085, .295], field: sleeve([-.036, .556, .150], [.055, .375, .232], [.238, .418, .136]), fine: 46 },
      { id: .25, box: [-.10, .22, .18, .64, -.290, -.085], field: sleeve([-.036, .556, -.150], [-.006, .345, -.222], [.158, .226, -.176]), fine: 46 },
      { id: 1, box: [-.08, .355, -.135, .195, 0, .385], field: leg(1), fine: 36 }, { id: 1, box: [-.08, .355, -.135, .195, -.385, 0], field: leg(-1), fine: 36 },
      { id: 2, box: [-.08, .135, .64, .920, -.090, .090], field: head(), fine: 54 }, { id: 2, box: [.13, .31, .16, .475, -.21, .15], field: hands(), fine: 80 },
      { id: 3, box: [-.420, .105, .36, .945, -.125, .125], field: mass, fine: 50 }, { id: 4, box: [-.110, .085, .60, .725, -.100, .100], field: scarf(true), plain: scarf(false), fine: 60 },
    ] };
  };
  return {
    box: [-.45, .36, -.14, .95, .39], field: (x, y, z) => { let d = 9; for (const p of tailor().list) d = Math.min(d, p.field(x, y, z)); return d; }, fine: 100, blades: [],
    build: (detail) => {
      const { list, loose } = tailor(), you = pieces(list, detail);
      you.tube([[.20, .10, .10], [.27, .42, .11], [.33, .72, .12], [.38, 1.0, .13], [.425, 1.16, .135], [.475, 1.20, .137], [.505, 1.165, .138]], () => .0085, 27, 6);
      you.tube([[.505, 1.165, .138], [.505, 1.13, .138]], () => .004, 28, 4);
      you.tube([[.505, 1.135, .138], [.505, 1.125, .138], [.505, 1.10, .138], [.505, 1.04, .138], [.505, 1.015, .138], [.505, 1.005, .138]], (t) => .012 + .034 * S(Math.PI * Math.min(1, .08 + t * .84)) ** .6, 21, 12);
      // A few thin locks fly free.
      for (const l of loose) you.tube(l, (t) => .0095 - .0065 * t, 0, 4, 3);
      return you.done();
    },
    skin: `
float bell(float v,float w){ return exp(-v*v/(w*w)); }
// How far the cloth falls in at a point: every fold and crease of it, at its true depth. x: the depth, y: how much of a valley it is.
vec2 folds(vec3 p,float id){
  float a=atan(p.z,-p.x-.02),y=p.y;
  if(id<.1){ float low=1.-smoothstep(.10,.24,y),high=(1.-smoothstep(.30,.58,y))*(1.-low),l=sin(a*9.+1.2*sin(y*14.)),h=sin(a*6.+y*16.+1.5*sin(y*11.+a));
    return vec2(low*(.0095*l+.0050*sin(a*19.+y*9.+1.))+high*(.0055*h+.0032*sin(a*13.-y*27.))-.0020*bell(y-.275,.018)*sin(a*17.)-.0018*bell(y-.195,.018)*sin(a*15.+2.),low*l+.45*high*h); }
  if(id<.5){ vec3 b=p-(p.z>0.?vec3(.055,.375,.232):vec3(-.006,.345,-.222)); float n=exp(-dot(b,b)/.0075),t=b.x*1.1+b.y+b.z*.4,k=sin(t*86.); return vec2(n*.0070*k+(1.-n)*.0034*sin(t*47.+2.*sin(p.z*30.)),n*k); }
  if(id<1.5){ float k=sin(p.x*62.+y*48.),n=bell(p.x-.24,.07); return vec2((.0050*k*n+.0024*sin(p.x*38.-p.z*44.))*smoothstep(-.075,-.045,y),k*n*.6); }
  if(id<2.5) return vec2(0.);
  if(id<3.5) return vec2(.0011*sin(atan(p.z,-p.x-.01)*27.+y*19.+2.*sin(y*13.))*(1.-smoothstep(.84,.92,y)),0.);
  float k=sin(y*135.+atan(p.z,-p.x)*1.6+1.8*sin(atan(p.z,-p.x)*2.5)); return vec2(.0066*k,k);
}
void paint(Spot s,inout Coat o){
  vec3 p=s.p,c; float a=atan(p.z,-p.x-.02), wool=grain(p*42.), wear=grain(p*7.+4.), big=grain(p*vec3(14.,6.,14.)+9.), high=0., thin=0.;
  if(s.c<.5){ // Heavy linen, warm grey, a little darker where hands and salt have been.
    float weave=(.5+.5*sin(p.y*760.))*(.5+.5*sin((p.x+p.z)*760.)); c=mix(ink(118.,104.,86.),ink(160.,144.,120.),.5*big+.5*wear)*(.86+.16*wool+.05*weave); c=mix(c,c*vec3(.58,.60,.64),smoothstep(.15,-.02,p.y+.10*(wear-.5)));
    float body_=step(abs(p.z),.150)*step(p.x,.11), belt=line(p.y-.235-.006*sin(a*2.),.017)*body_; c=mix(c,ink(70.,44.,28.)*(.75+.5*wool),smoothstep(.2,.6,belt)); c*=1.-.35*line(p.z,.0024)*step(p.x,-.02)*step(.27,p.y)*step(p.y,.60)*step(abs(p.z),.03); high=.0004*weave+.0010*wool+.0030*belt; thin=.06; }
  else if(s.c<1.5){ c=mix(ink(58.,58.,62.),ink(92.,90.,92.),.5*big+.5*wear)*(.85+.2*wool); float boot=smoothstep(-.035,-.055,p.y+.02*sin(p.x*20.)); c=mix(c,ink(66.,42.,28.)*(.7+.6*wear),boot); high=.0011*wool; }
  else if(s.c<2.5){ c=mix(ink(176.,122.,94.),ink(206.,154.,122.),wear)*(.94+.10*wool); high=.0004*wool; thin=.12; }
  else if(s.c<3.5){ float w_=a+.10*sin(p.y*22.)+.06*sin(p.y*51.+a*3.), strand=vnoise(vec3(w_*24.,p.y*4.+p.x*5.,2.)), fine_=vnoise(vec3(w_*95.,p.y*6.+p.x*7.,7.))*.6+vnoise(vec3(w_*210.,p.y*9.,3.))*.4; c=mix(ink(20.,14.,11.),ink(74.,50.,34.),smoothstep(.15,.95,.55*strand+.45*fine_)); c*=(.70+.42*smoothstep(.12,.75,strand))*(.84+.40*smoothstep(.80,.48,p.y))+.35*exp(-pow((p.y-.885)/.022,2.))*fine_; high=.0022*fine_+.0030*strand; thin=.12+.25*smoothstep(-.10,-.22,p.x); }
  else { float rib=.5+.5*sin(p.z*620.+p.y*300.); c=mix(ink(66.,33.,34.),ink(96.,52.,48.),.5*big+.5*wear)*(.80+.16*wool+.10*rib); high=.0014*rib+.0012*wool; thin=.10+.25*smoothstep(-.12,-.20,p.x); }
  vec2 f=folds(p,s.c); o.c=c*(1.-.20*max(0.,f.y)); o.high=high-1.28*f.x; o.thin=thin;
}`,
  };
}
/** Where the flame of the lantern is. */
export const FLAME = [.505, 1.06, .138] as const;
