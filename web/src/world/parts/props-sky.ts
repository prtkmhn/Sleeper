// What rises out of the clouds and the sea below them: a snow peak, a granite spire with its pines, a stack in the surf. And the gulls.
import { type Field, type Form, carve, egg, limb, melt } from './sculpt';

const { abs, atan2, cos, exp, floor, hypot, max, sin } = Math;
const hash = (x: number, y: number, z: number) => { const s = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - floor(s); };
/** Soft noise, 0..1. */
const soft: Field = (x, y, z) => {
  const i = floor(x), j = floor(y), k = floor(z), s = (t: number) => t * t * (3 - 2 * t), a = s(x - i), b = s(y - j), c = s(z - k), l = (p: number, q: number, t: number) => p + (q - p) * t;
  const row = (m: number, n: number) => l(hash(i, j + m, k + n), hash(i + 1, j + m, k + n), a);
  return l(l(row(0, 0), row(1, 0), b), l(row(0, 1), row(1, 1), b), c);
};
/** Sharp edges and round valleys. */
const edge: Field = (x, y, z) => 1 - abs(2 * soft(x, y, z) - 1);

const peak = (): Form => {
  // Ridges run down from every top, steep above, wide below.
  const top = (x: number, z: number, px: number, pz: number, h: number, wide: number, n: number, turn: number) => {
    const dx = x - px, dz = z - pz, r = hypot(dx, dz), a = atan2(dz, dx) + .5 * soft(r * 5, turn, 1);
    return h * exp(-r / wide * (1 + .34 * cos(a * n + turn) * r / (r + .05)));
  };
  const field: Field = (x, y, z) => {
    const h = max(top(x, z, .04, 0, 1.02, .27, 5, .6), top(x, z, -.20, .10, .70, .22, 4, 2), top(x, z, .27, .06, .48, .20, 5, 1.2)) - .10;
    return (y - h - .07 * (edge(x * 6, y * 4, z * 6) - .6) - .03 * (edge(x * 14 + 3, y * 9, z * 14) - .5)) * .46;
  };
  return {
    box: [-.62, .62, -.12, 1.0, .56], field, fine: 38, least: 7, blades: [],
    skin: `void paint(Spot s,inout Coat o){ vec3 p=s.p; float g=grain(p*7.),f=grain(p*26.),r=ridge(p*vec3(9.,5.,9.)),l=.5+.5*sin(p.y*70.+g*9.);
 vec3 rock=mix(ink(58.,60.,72.),ink(128.,118.,112.),smoothstep(.3,.75,g*.6+f*.4)); rock*=.62+.45*r+.12*l; rock=mix(rock,ink(60.,72.,52.),smoothstep(.34,.10,p.y)*smoothstep(.35,.7,s.n.y+.3*(f-.5))*.8);
 float snow=smoothstep(.30,.52,s.n.y+.55*(g-.5)+.30*(f-.5)+.34*(p.y-.45)); snow*=smoothstep(.20,.42,p.y+.22*(g-.5)); vec3 white=mix(ink(206.,216.,232.),ink(250.,250.,250.),f);
 o.c=mix(rock,white,snow); o.high=(1.-snow)*(.016*r+.008*f)+snow*.010; }`,
  };
};

/** A pine: how high, how wide there. */
const TIERS = [[0, .05], [.16, .04], [.17, .27], [.42, .10], [.43, .21], [.70, .07], [.71, .14], [1, .004]];
/** Three pillars of split granite, grass on their heads, and old pines. */
const spire = (): Form => {
  const a = limb([.02, -.12, 0], [.0, .92, 0], .17, .085), b = limb([-.17, -.12, .06], [-.14, .60, .05], .13, .070), c = limb([.17, -.12, .04], [.155, .40, .05], .11, .065), d = limb([-.02, -.12, .20], [-.01, .30, .17], .09, .05);
  const field: Field = (x, y, z) => {
    const split = edge(x * 11, y * 1.6, z * 11), shelf = edge(x * 3, y * 9, z * 3), n = soft(x * 7, y * 5, z * 7);
    return (melt(melt(a(x, y, z), b(x, y, z), .035), melt(c(x, y, z), d(x, y, z), .03), .035) + .034 * (split - .5) - .028 * (shelf - .5) + .03 * (n - .5)) * .8;
  };
  const pines: [number, number, number, number][] = [[.015, .93, .02, .17], [-.055, .90, -.03, .12], [.07, .88, .0, .10], [-.15, .60, .07, .13], [.165, .41, .06, .11], [.10, .66, .04, .08], [-.02, .31, .20, .10]];
  return {
    box: [-.36, .34, -.12, 1.06, .32], field, fine: 40, least: 11, blades: [],
    more: tube => { for (const [x, y, z, h] of pines) tube(TIERS.map(([t]) => [x + .012 * t, y - .03 + h * t, z]), t => h * TIERS[Math.round(t * 7)][1], 29, 5); },
    skin: `void paint(Spot s,inout Coat o){ vec3 p=s.p; float g=grain(p*vec3(9.,4.,9.)),f=grain(p*34.),r=ridge(p*vec3(15.,2.4,15.)),b=ridge(p*vec3(5.,15.,5.));
 vec3 rock=mix(ink(96.,88.,84.),ink(176.,158.,138.),smoothstep(.3,.7,g)); rock=mix(rock,ink(84.,84.,92.),smoothstep(.55,.75,grain(p*vec3(14.,1.6,14.)+4.))*.7); rock*=.50+.55*r; rock*=.8+.25*b;
 float up=smoothstep(.42,.78,s.n.y+.5*(f-.5)+.25*(g-.5)); vec3 grass=mix(ink(44.,58.,30.),ink(104.,112.,52.),f); o.c=mix(rock,grass,up*smoothstep(.02,.16,p.y)); o.high=.018*r+.010*b+.008*f; }`,
  };
};

/** Dark rock in the surf, with an arch the sea has worn through it. */
const stack = (): Form => {
  const a = egg(-.14, .20, 0, .22, .62, .22, .10), b = egg(.27, .12, 0, .15, .42, .17, -.12), c = egg(.08, .50, 0, .26, .13, .14, -.30), hole = egg(.10, .10, 0, .115, .30, .6, .05);
  const field: Field = (x, y, z) => {
    const d = carve(melt(melt(a(x, y, z), c(x, y, z), .10), b(x, y, z), .06), -hole(x, y, z), .05);
    return (d + .040 * (edge(x * 8, y * 3, z * 8) - .5) - .030 * (edge(x * 3, y * 11, z * 3) - .5) + .03 * (soft(x * 9, y * 9, z * 9) - .5)) * .8;
  };
  return {
    box: [-.44, .48, -.14, .92, .32], field, fine: 40, least: 9, blades: [],
    skin: `void paint(Spot s,inout Coat o){ vec3 p=s.p; float g=grain(p*6.),f=grain(p*30.),r=ridge(p*vec3(10.,3.,10.)),b=ridge(p*vec3(3.,14.,3.));
 vec3 rock=mix(ink(52.,50.,54.),ink(120.,108.,98.),smoothstep(.3,.75,g)); rock*=.55+.5*r; rock*=.78+.3*b; rock=mix(rock,ink(32.,38.,36.),smoothstep(.14,.02,p.y+.08*(g-.5)));
 float up=smoothstep(.45,.80,s.n.y+.4*(f-.5)); rock=mix(rock,mix(ink(58.,74.,36.),ink(120.,124.,62.),f),up*smoothstep(.30,.50,p.y)); rock=mix(rock,ink(214.,210.,200.),smoothstep(.62,.80,grain(p*vec3(12.,3.,12.)+7.))*smoothstep(.35,.6,p.y)*(1.-up)*.6); o.c=rock; o.high=.016*r+.010*b+.008*f; }`,
  };
};

/** A gull, small and white, with long bent wings. Half as long as other bodies, so its wings beat as one piece. */
const gull = (): Form => {
  const body = egg(-.01, 0, 0, .150, .040, .040, -.04), chest = egg(.06, -.006, 0, .085, .044, .042), head = egg(.150, .016, 0, .040, .030, .028), beak = limb([.180, .013, 0], [.222, .004, 0], .009, .003);
  const field: Field = (x, y, z) => melt(melt(melt(body(x, y, z), chest(x, y, z), .03), head(x, y, z), .035), beak(x, y, z), .008);
  return {
    box: [-.18, .24, -.06, .06, .06], field, fine: 110, least: 38,
    blades: [
      { part: 2, flow: true, root: [.085, .014, .016], span: [.02, .05, 1], long: .62, thick: .075, curl: -.05, root2: .2, ribs: 22, edge: [[0, 0, .130], [.16, -.022, .128], [.34, -.046, .098], [.48, -.040, .086], [.64, .004, .108], [.80, .062, .142], [.92, .112, .164], [1, .150, .172]] },
      { part: 2, flow: true, root: [-.125, .004, 0], span: [-1, 0, .16], chord: [0, 0, 1], long: .100, thick: .05, ribs: 6, edge: [[0, -.002, .020], [.6, -.002, .040], [1, -.002, .046]] },
    ],
    skin: `void paint(Spot s,inout Coat o){ float f=grain(s.p*60.); vec3 white=ink(240.,240.,238.),c=white*(.92+.10*f); bool top=s.n.y>.0;
 if(s.part>1.5&&s.p.x>-.12){ if(top) c=mix(ink(168.,176.,188.),white,smoothstep(.70,1.,s.c)); c=mix(c,ink(34.,34.,38.),smoothstep(.86,.94,s.t)); c*=.93+.09*sin(s.t*150.)*s.c; } else if(s.part<.5){ c=mix(c,ink(168.,176.,188.),smoothstep(.45,.9,s.n.y)*smoothstep(.09,.03,s.p.x)*smoothstep(-.15,-.08,s.p.x)); c=mix(c,ink(226.,150.,48.),smoothstep(.184,.192,s.p.x)); c=mix(c,ink(16.,16.,18.),smoothstep(.0085,.006,length(s.p-vec3(.163,.024,.026*sign(s.p.z))))); }
 o.c=c; o.high=.0006*f; }`,
  };
};

export const SKY_PROPS: Record<string, () => Form> = { 'sky-peak': peak, 'sky-spire': spire, 'sky-stack': stack, gull };
