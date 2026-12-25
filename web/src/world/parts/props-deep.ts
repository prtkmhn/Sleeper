// What stands on the floor of the dark deep: old lava under silt, pale chimneys, glass sponges, corals, sea pens, sea lilies.
// y is up, the foot stands at 0, about one unit tall. Blue paint burns softly (see `lamps`): the living lights of the deep.
import type { V3 } from '../math';
import { type Blade, type Field, type Form, egg, limb, melt } from './sculpt';

const TAU = Math.PI * 2;
/** Always the same number for the same seed. */
const dice = (n: number) => { const s = Math.sin(n * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
const all = (k: number, ...f: Field[]): Field => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = melt(d, f[i](x, y, z), k); return d; };

/** A block with worn edges, turned in the side view. */
const slab = (cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, turn: number, round = .04): Field => {
  const c = Math.cos(turn), s = Math.sin(turn);
  return (x, y, z) => { const X = x - cx, Y = y - cy, a = Math.abs(X * c + Y * s) - hx + round, b = Math.abs(Y * c - X * s) - hy + round, d = Math.abs(z - cz) - hz + round; return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(d, 0)) + Math.min(0, Math.max(a, b, d)) - round; };
};

/** Silt lies like snow on everything that faces up. */
const SILT = `float silt(Spot s,float from){return smoothstep(from,from+.34,s.n.y+.42*(grain(s.p*7.)-.5)+.12*(grain(s.p*31.)-.5));}
const vec3 SNOW=vec3(.300,.390,.500);`;

const ROCK = `${SILT}void paint(Spot s,inout Coat o){float g=grain(s.p*9.),r=ridge(s.p*vec3(4.,10.,4.)),layer=.5+.5*sin(s.p.y*46.+s.p.x*9.+6.*g),t=silt(s,.30);vec3 c=mix(ink(46.,56.,76.),ink(126.,140.,164.),smoothstep(.28,.72,g));c*=(.50+.72*r)*(.86+.2*layer);
  c=mix(c,ink(150.,96.,128.),smoothstep(.58,.70,grain(s.p*6.+2.))*.6);c=mix(c,SNOW*(.75+.5*g),t);o.c=c;o.high=.022*r+.010*g+.003*layer;}`;

/** Pillows of lava: each one swelled out of the last, cracked as it cooled. */
const pillow = (): Form => {
  const field0 = all(.035, egg(-.24, .13, .06, .32, .22, .27, .1), egg(.22, .10, .12, .30, .19, .26, -.15), egg(.02, .30, 0, .30, .21, .25, .08), egg(-.05, .08, .34, .26, .16, .2), egg(.16, .44, .05, .19, .14, .17, -.3), egg(-.42, .04, .2, .17, .11, .16));
  const field: Field = (x, y, z) => field0(x, y, z) + .008 * Math.sin(x * 23 + z * 11) * Math.sin(y * 19 + x * 7);
  return {
    box: [-.62, .56, -.1, .62, .58], field, fine: 28, least: 7, blades: [],
    skin: `${SILT}void paint(Spot s,inout Coat o){float g=grain(s.p*11.),t=silt(s,.42);vec3 k=plates(s.p*vec3(7.,5.,7.)+.5*g,.9);float crack=1.-smoothstep(.0,.09,k.x);
      vec3 c=mix(ink(44.,54.,72.),ink(112.,126.,150.),smoothstep(.3,.7,g)*.8+.2*k.z);c*=1.-.72*crack;c=mix(c,SNOW*(.72+.5*g),t);o.c=c;o.high=.014*g-.014*crack*(1.-t)+.006*t;}`,
  };
};

/** A chimney of pale lime, grown for thousands of years: flutes, ledges, smaller ones leaning on it. */
const spire = (): Form => {
  const body = all(.05, limb([0, -.05, 0], [.015, .97, 0], .135, .022), limb([.10, -.05, .02], [.135, .62, .02], .085, .016), limb([-.11, -.05, .03], [-.15, .47, .04], .08, .014), limb([.02, -.05, .12], [.05, .36, .15], .07, .013), limb([-.03, .3, 0], [-.09, .74, .01], .05, .010));
  const ledge = (y: number, x: number, r: number) => egg(x, y, .01, r, .016, r * .82, .12);
  const shelves = all(.03, ledge(.31, .06, .16), ledge(.52, -.03, .125), ledge(.70, .03, .085), ledge(.40, -.12, .10));
  const field: Field = (x, y, z) => { const a = Math.atan2(z, x); return melt(body(x, y, z), shelves(x, y, z), .045) + .008 * Math.sin(a * 7 + y * 9) * Math.sin(y * 13 + a) + .004 * Math.sin(y * 31 + a * 2); };
  return {
    box: [-.29, .27, -.06, 1.02, .25], field, fine: 44, least: 11, blades: [],
    skin: `${SILT}void paint(Spot s,inout Coat o){float a=atan(s.p.z,s.p.x),g=grain(s.p*13.),run=grain(vec3(a*5.,s.p.y*3.,s.p.x*4.)),t=silt(s,.55);
      vec3 c=mix(ink(96.,116.,140.),ink(206.,220.,228.),smoothstep(.25,.75,run*.65+g*.35));c*=.55+.6*smoothstep(.0,.5,g);c=mix(c,ink(96.,86.,104.),smoothstep(.58,.74,grain(s.p*5.+4.))*.5);
      c*=mix(.62,1.,smoothstep(.0,.35,s.p.y));c=mix(c,SNOW*1.25,t*.7);o.c=c;o.high=.012*run+.008*g;}`,
  };
};

/** A gate of rock, worn through by a very slow current. */
const arch = (): Form => {
  const field0 = all(.05, slab(-.50, .16, .02, .17, .26, .17, .16), slab(-.40, .43, 0, .14, .15, .13, -.35), slab(-.12, .60, .01, .25, .085, .13, .16), slab(.21, .58, 0, .20, .10, .12, -.22), slab(.42, .36, .01, .12, .20, .13, .22), slab(.53, .10, .03, .19, .17, .19, -.12), egg(-.55, .0, 0, .30, .13, .27), egg(.55, -.01, .02, .30, .12, .27));
  const field: Field = (x, y, z) => field0(x, y, z) + .016 * Math.sin(x * 13 + z * 9 + 1) * Math.sin(y * 17 + x * 4) + .010 * Math.abs(Math.sin(y * 21 + x * 5 + z * 3));
  return {
    box: [-.86, .86, -.08, .76, .30], field, fine: 30, least: 9, blades: [],
    skin: ROCK,
  };
};

/** Broken rock in tilted layers, silt on every step. */
const crag = (): Form => {
  const field0 = all(.03, slab(-.10, .16, .02, .36, .17, .27, .14), slab(.20, .30, 0, .24, .22, .20, -.22), slab(-.16, .46, .03, .20, .13, .17, .30), slab(.14, .60, 0, .13, .17, .12, .12), slab(.42, .10, .04, .18, .13, .18, .35), slab(-.42, .08, .05, .17, .11, .17, -.2), slab(.10, .80, .0, .065, .12, .065, .25));
  const field: Field = (x, y, z) => field0(x + .42 * z, y - .16 * z + .10 * x, z) * .88 + .034 * Math.sin(x * 8 + z * 7 + 2) * Math.sin(y * 7 + x * 3) + .016 * Math.sin(x * 17 + z * 12) * Math.sin(y * 15 + x * 5) + .010 * Math.abs(Math.sin(y * 24 + x * 7 + z * 4));
  return { box: [-.64, .64, -.08, .95, .34], field, fine: 32, least: 9, blades: [], skin: ROCK };
};

/** A glass sponge: a vase woven from threads of glass. Light gathers at the bottom of it. */
const vase = (): Form => {
  const wide = (y: number) => y < .16 ? .046 : .046 + .215 * Math.sin(Math.min(1, (y - .16) / .62) * 1.45) + .075 * Math.max(0, (y - .74) / .26) ** 2;
  const field: Field = (x, y, z) => {
    const r = Math.hypot(x, z), a = Math.atan2(z, x), k = Math.min(1, Math.max(0, (y - .2) / .3)), R = wide(y) * (1 + k * (.05 * Math.sin(a * 3 + 1) + .02 * Math.sin(a * 5))), top = y - (.985 + .022 * Math.sin(a * 5));
    const body = Math.max(r - R, top) * .9, hole = r - R + .074 + .30 * Math.max(0, .66 - y);
    return melt(y > .34 ? Math.max(body, -hole * .9) : body, egg(0, 0, 0, .13, .06, .12)(x, y, z), .03);
  };
  return {
    box: [-.36, .36, -.06, 1.02, .36], field, fine: 34, least: 12, blades: [],
    skin: `void paint(Spot s,inout Coat o){vec3 p=s.p;float a=atan(p.z,p.x),g=grain(p*16.),u=a*3.82,v=p.y*17.,x=abs(fract(u+v*.5)-.5),y=abs(fract(u-v*.5)-.5),z=abs(fract(v)-.5),net=max(max(smoothstep(.19,.06,x),smoothstep(.19,.06,y)),smoothstep(.15,.04,z)*.8);
      vec3 c=mix(ink(74.,104.,130.),ink(214.,230.,234.),net*(.75+.4*g));c*=.75+.35*g;c=mix(c,ink(236.,242.,240.),smoothstep(.93,.99,p.y)*.6);
      float deep=smoothstep(.72,.30,p.y)*smoothstep(.10,.24,p.y);c=mix(c,ink(28.,120.,176.),(1.-net)*deep*.9);c=mix(c,ink(84.,98.,112.),smoothstep(.14,.02,p.y));
      o.c=c;o.high=.006*net+.002*g;}`,
  };
};

/** Bubblegum coral: thick soft branches with round ends, all in one fan across the current. */
const gum = (): Form => {
  const limbs: Field[] = [];
  const grow = (x: number, y: number, z: number, a: number, l: number, r: number, depth: number, seed: number) => {
    const X = x + Math.sin(a) * l, Y = y + Math.cos(a) * l, Z = z + (dice(seed + 5) - .5) * .05 * depth;
    limbs.push(limb([x, y, Math.abs(z)], [X, Y, Math.abs(Z)], r, r * .84));
    if (depth > 2) { limbs.push(egg(X, Y, Math.abs(Z), r * 1.35, r * 1.4, r * 1.3)); return; }
    const n = depth < 2 ? 3 : 2;
    for (let i = 0; i < n; i++) grow(X, Y, Z, a * .7 + (i - (n - 1) / 2) * (.78 - .1 * depth) + (dice(seed + i) - .5) * .35, l * (.70 + .2 * dice(seed + i + 9)), r * .82, depth + 1, seed * 3 + i + 1);
  };
  grow(0, -.03, 0, .06, .27, .060, 0, 2);
  const field: Field = (x, y, z) => { let d = egg(0, -.01, 0, .12, .05, .11)(x, y, z); for (const f of limbs) { const e = f(x, y, z); if (e < d + .03) d = melt(d, e, .03); } return d; };
  return {
    box: [-.62, .62, -.06, .98, .16], field, fine: 42, least: 13, blades: [],
    skin: `void paint(Spot s,inout Coat o){float g=grain(s.p*18.);vec3 k=plates(s.p*46.,.9);float dot_=smoothstep(.42,.12,k.y),tip=smoothstep(.45,.95,s.p.y+.25*abs(s.p.x));
      vec3 c=mix(ink(158.,92.,132.),ink(244.,176.,206.),g*.6+.4*tip);c=mix(c,ink(255.,226.,238.),dot_*(.40+.4*tip));c=mix(ink(54.,60.,74.),c,smoothstep(.0,.10,s.p.y));o.c=c;o.high=.006*dot_+.003*g;}`,
  };
};

/** Bamboo coral: a white candelabrum, thin as glass. Its tips light up when something touches it. */
const bamboo = (): Form => ({
  box: [-.12, .12, -.05, .08, .12], field: egg(0, 0, 0, .10, .05, .09), fine: 30, least: 14, blades: [],
  skin: 'void paint(Spot s,inout Coat o){float g=grain(s.p*20.);o.c=mix(ink(50.,58.,72.),ink(150.,160.,168.),g);o.high=.01*g;}',
  more: (tube, detail) => {
    const far = detail < .3, sides = far ? 3 : 4;
    const grow = (p: V3, a: number, tilt: number, l: number, r: number, depth: number, seed: number) => {
      const pts: V3[] = [p], n = far ? 2 : 3; let q = p, w = a;
      for (let i = 0; i < n; i++) { w = w * .72 + (dice(seed + i * 3) - .5) * .16; q = [q[0] + Math.sin(w) * l / n, q[1] + Math.cos(w) * l / n, q[2] + Math.sin(tilt) * l / n * .4]; pts.push(q); }
      const last = depth >= (far ? 2 : 3);
      tube(pts, (t) => r * (1 - .35 * t), last ? 4 : 21, sides);
      if (last) return;
      const kids = depth ? 2 : 4;
      for (let i = 0; i < kids; i++) grow(q, w + (i - (kids - 1) / 2) * (depth ? .74 : .58) + (dice(seed + i + 40) - .5) * .3, tilt + (dice(seed + i + 60) - .5) * 1.6, l * (.72 + .22 * dice(seed + i + 80)), r * .66, depth + 1, seed * 2 + i * 7 + 3);
    };
    grow([0, .02, 0], .05, 0, .30, .017, 0, 4);
  },
});

/** A sea pen: a feather that stands in the silt and bows to the current. Each leaf carries a row of small lights. */
const pen = (): Form => {
  const leaf = (chord: V3, wide: number): Blade => ({ part: 2, root: [0, .26, .006], span: [-.06, 1, 0], chord, long: .72, edge: [[0, 0, .015], [.10, 0, wide * .62], [.32, 0, wide], [.62, 0, wide * .84], [.86, 0, wide * .46], [1, 0, .008]], thick: .05, curl: -.16, notch: .018, ribs: 34, root2: .1 });
  return {
    box: [-.14, .08, -.06, .99, .07], field: all(.05, limb([0, -.05, 0], [0, .24, 0], .050, .040), egg(0, .0, 0, .085, .05, .08)), fine: 26, least: 16, blades: [leaf([-.30, .26, 1], .27)],
    more: (tube, detail) => tube([[0, .20, 0], [-.002, .34, 0], [-.024, .54, 0], [-.062, .76, 0], [-.115, 1, 0]], (t) => .021 - .015 * t, 21, detail < .3 ? 3 : 5),
    skin: `void paint(Spot s,inout Coat o){float g=grain(s.p*24.);if(s.part<1.5){o.c=mix(ink(180.,140.,140.),ink(244.,216.,206.),g);o.high=.004*g;return;}
      float w=(s.t*1.25-s.c*.34)*17.,f=abs(fract(w)-.5)*2.,vein=smoothstep(.25,.0,f),gap=smoothstep(.72,1.,f);vec3 c=mix(ink(170.,112.,140.),ink(250.,206.,204.),.35+.5*g);c=mix(c,ink(246.,214.,192.),vein*.5);c*=1.-.62*gap*smoothstep(.1,.5,s.c);
      float spot=smoothstep(.42,.12,length(vec2((fract(w)-.5)*.9,(s.c-.84)*4.)))+.6*smoothstep(.32,.08,length(vec2((fract(w)-.5)*.9,(s.c-.56)*4.)));c=mix(c,ink(24.,150.,204.),clamp(spot,0.,1.)*.92);o.c=c;o.high=.005*vein-.006*gap;}`,
  };
};

/** Sea whips: a handful of long thin stems, each with a soft light at its end. */
const whips = (): Form => ({
  box: [-.2, .2, -.06, .09, .2], field: all(.04, egg(-.03, 0, .02, .15, .055, .13), egg(.09, .01, .05, .08, .05, .08)), fine: 26, least: 10, blades: [],
  skin: `${SILT}void paint(Spot s,inout Coat o){float g=grain(s.p*14.);o.c=mix(mix(ink(34.,42.,56.),ink(74.,86.,102.),g),SNOW,silt(s,.4));o.high=.012*g;}`,
  more: (tube, detail) => {
    const far = detail < .3, n = far ? 5 : 8, steps = far ? 4 : 8;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + dice(i), high = .62 + .38 * dice(i + 3), out = .10 + .16 * dice(i + 7), x = Math.cos(a) * .07, z = Math.sin(a) * .07, line: V3[] = [];
      for (let k = 0; k <= steps; k++) { const t = k / steps; line.push([x + Math.cos(a) * out * t ** 1.8 - .07 * Math.sin(t * 3), t * high, z + Math.sin(a) * out * t ** 1.8]); }
      tube(line, (t) => .0085 - .0035 * t, 21, far ? 3 : 4);
      const e = line[steps], d = line[steps - 1], up: V3 = [e[0] - d[0], e[1] - d[1], e[2] - d[2]], l = Math.hypot(...up);
      tube([0, .007, .018, .030, .036].map((h) => [e[0] + up[0] / l * h, e[1] + up[1] / l * h, e[2] + up[2] / l * h] as V3), (t) => .002 + .0088 * Math.sin(Math.PI * Math.min(1, .12 + t * .86)), 4, far ? 3 : 6);
    }
  },
});

/** A sea lily: older than the fishes. A stem, and a crown of feathers opened against the current. */
const lily = (): Form => {
  const arms: Blade[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i + .5) / 6 * Math.PI, c = Math.cos(a), s = Math.sin(a);
    arms.push({ part: 2, root: [.03 + c * .016, .60, s * .016 + .002], span: [c * .74 - .16, .72, s * .74], chord: [-s, 0, c], long: .40, edge: [[0, -.008, .008], [.18, -.036, .036], [.5, -.050, .050], [.8, -.034, .034], [1, -.004, .004]], thick: .06, curl: .30, ribs: 9, root2: .05, small: i % 2 === 1 });
  }
  return {
    box: [-.08, .10, -.05, .66, .08], field: all(.03, egg(0, 0, 0, .09, .05, .08), limb([0, -.03, 0], [.003, .10, 0], .045, .034)), fine: 22, least: 13, blades: arms,
    more: (tube, detail) => { tube([[0, .02, 0], [.004, .18, 0], [.014, .38, 0], [.026, .54, 0], [.03, .585, 0], [.03, .625, 0], [.03, .65, 0]], (t) => t < .62 ? .0105 : .0105 + .024 * Math.sin((t - .62) / .38 * Math.PI), 21, detail < .3 ? 3 : 6); },
    skin: `void paint(Spot s,inout Coat o){float g=grain(s.p*26.);if(s.part<1.5){float ring=smoothstep(.3,.5,abs(fract(s.p.y*34.)-.5));o.c=mix(ink(150.,140.,130.),ink(236.,226.,204.),g)*(1.-.45*ring);o.high=.004*g-.004*ring;return;}
      float x=abs(s.c-.5)*2.,w=(s.t*1.1+x*.12)*30.,f=abs(fract(w)-.5)*2.,pin=smoothstep(.75,.25,f),stem=smoothstep(.20,.08,x);vec3 c=mix(ink(96.,84.,96.),ink(252.,230.,184.),pin*(.65+.5*g));c=mix(c,ink(248.,226.,170.),stem*.8);
      c=mix(c,ink(250.,176.,160.),smoothstep(.55,1.,s.t)*.45*pin);o.c=c;o.high=.005*pin+.006*stem;}`,
  };
};

export const DEEP_PROPS: Record<string, () => Form> = {
  'deep-pillow': pillow, 'deep-spire': spire, 'deep-arch': arch, 'deep-crag': crag, 'deep-vase': vase, 'deep-gum': gum, 'deep-bamboo': bamboo, 'deep-pen': pen, 'deep-whips': whips, 'deep-lily': lily,
};
