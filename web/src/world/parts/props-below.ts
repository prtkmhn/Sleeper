// What stands in the ocean between its great places: weed that falls over an edge, grass on the sand, the bones of a whale,
// blocks and splinters of ice, black chimneys, warm lava and the red worms that live on it.
// y is up, the foot stands at 0, about one unit tall. Paint that is almost pure red glows round the fire (ocean/water.ts, `ember`).
import type { V3 } from '../math';
import { type Field, type Form, carve, egg, limb, melt } from './sculpt';

const TAU = Math.PI * 2, { sin, cos, abs, max, min, hypot } = Math;
const dice = (n: number) => { const s = sin(n * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
const all = (k: number, ...f: Field[]): Field => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = melt(d, f[i](x, y, z), k); return d; };
/** A block with sharp worn edges, turned in the side view (`turn`) and leaning to the front (`lean`). */
const block = (cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, turn: number, lean = 0, round = .014): Field => {
  const c = cos(turn), s = sin(turn);
  return (x, y, z) => { const X = x - cx, Y = y - cy, Z = z - cz - lean * Y, a = abs(X * c + Y * s) - hx + round, b = abs(Y * c - X * s) - hy + round, d = abs(Z) - hz + round; return (hypot(max(a, 0), max(b, 0), max(d, 0)) + min(0, max(a, b, d)) - round) * .94; };
};

/** Long weed that has grown over an edge: it stands out a little, and then it hangs, each ribbon as long as it likes. */
const weed = (): Form => ({
  box: [-.12, .12, -.06, .09, .12], field: all(.03, egg(0, 0, 0, .10, .06, .10), egg(.05, .02, .04, .05, .04, .05)), fine: 26, least: 10, blades: [],
  skin: `void paint(Spot s,inout Coat o){float g=grain(s.p*30.),h=grain(s.p*9.+2.);o.c=mix(mix(ink(70.,64.,22.),ink(150.,118.,40.),g),ink(120.,60.,34.),smoothstep(.5,.62,h));o.high=.008*g;o.thin=.35;}`,
  more: (tube, detail) => {
    const n = detail < .3 ? 7 : 17, steps = detail < .3 ? 4 : 8;
    for (let i = 0; i < n; i++) {
      const a = (dice(i) - .5) * 2.5, l = .45 + .6 * dice(i + 20), out = .16 + .20 * dice(i + 40), x = -cos(a), z = sin(a), line: V3[] = [];
      // Out in the direction it leans to (-x), and over.
      for (let k = 0; k <= steps; k++) { const t = k / steps, w = .035 * sin(t * 7 + i * 2.1); line.push([x * out * (1 - (1 - t) ** 2.4) + w * z, .05 + .20 * sin(min(1, t * 2.2) * Math.PI) * (1 - t) - l * t ** 1.35, z * (.05 + out * t) + w * x]); }
      tube(line, (t) => (.0062 + .0145 * sin(Math.PI * min(1, .08 + t * .92)) ** .7) * (.8 + .5 * dice(i + 9)), 0, 3);
    }
  },
});

/** A tuft of sea grass on open sand. */
const grass = (): Form => ({
  box: [-.10, .10, -.05, .05, .10], field: egg(0, -.01, 0, .09, .04, .09), fine: 22, least: 9, blades: [],
  skin: `void paint(Spot s,inout Coat o){float g=grain(s.p*30.);o.c=mix(ink(74.,92.,40.),ink(150.,162.,78.),g);o.high=.006*g;o.thin=.4;}`,
  more: (tube, detail) => {
    const n = detail < .3 ? 9 : 26, steps = detail < .3 ? 2 : 4;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, r = .02 + .26 * Math.sqrt((i + .5) / n), l = (.55 + .45 * dice(i)) * (1 - r * .5), lean = .10 + .34 * dice(i + 9), b = a + (dice(i + 4) - .5) * 1.4, line: V3[] = [];
      for (let k = 0; k <= steps; k++) { const t = k / steps; line.push([cos(a) * r + cos(b) * lean * t * t, l * (t - .16 * lean * t * t), sin(a) * r + sin(b) * lean * t * t]); }
      tube(line, (t) => .0125 * (1 - .8 * t * t), 0, 3);
    }
  },
});

/** A whale that came down here long ago. The ribs stand like the frame of a boat, and small soft things have moved in. x runs from tail to head. */
const bones = (): Form => {
  // The spine sinks into the silt towards the tail.
  const back = (x: number) => .245 - .55 * max(0, -.05 - x) ** 1.5 - .5 * max(0, x - .22) ** 2, list: Field[] = [];
  for (let i = 0; i < 17; i++) { const x = -.47 + i * .044, y = back(x); list.push(egg(x, y, 0, .0185, .024, .021)); if (i > 4) list.push(limb([x, y, 0], [x - .012, y + .052, 0], .009, .005)); }
  const skull = all(.02, egg(.36, .10, 0, .085, .070, .088), egg(.41, .085, .052, .055, .040, .036), limb([.40, .085, .03], [.545, .035, .010], .040, .014), limb([.36, .03, .085], [.545, .012, .055], .015, .009), egg(.30, .14, .035, .05, .035, .045));
  const spine: Field = (x, y, z) => { let d = 9; const at = Math.round((x + .47) / .044); for (let i = max(0, at - 2) * 1; i <= min(16, at + 2); i++) { const j = i <= 4 ? i : 5 + (i - 5) * 2; d = melt(d, list[j](x, y, z), .014); if (i > 4) d = melt(d, list[j + 1](x, y, z), .012); } return d; };
  return {
    box: [-.50, .56, -.03, .33, .12], field: (x, y, z) => x < .24 ? spine(x, y, z) : min(spine(x, y, z), skull(x, y, z)), fine: 86, least: 26, blades: [],
    skin: `void paint(Spot s,inout Coat o){float g=grain(s.p*26.),h=grain(s.p*7.+3.),pore=smoothstep(.42,.30,grain(s.p*70.));vec3 c=mix(ink(150.,146.,134.),ink(222.,214.,196.),g);c*=1.-.45*pore;c=mix(c,ink(84.,96.,104.),smoothstep(.46,.66,h)*.75);c=mix(c,ink(176.,104.,120.),smoothstep(.62,.72,grain(s.p*13.+7.))*.7);
      c=mix(c,ink(120.,134.,150.),smoothstep(.5,.95,s.n.y)*.45);o.c=c;o.high=.004*g-.005*pore;}`,
    more: (tube, detail) => {
      const steps = detail < .3 ? 5 : 10, sides = detail < .3 ? 3 : 6;
      for (let i = 0; i < 11; i++) for (const m of [1, -1]) {
        const x = -.245 + i * .044, y = back(x), u = i / 10, wide = .055 + .125 * sin(.5 + u * 2.3), drop = .20 + .05 * sin(u * 3.1), bent = (dice(i + (m > 0 ? 0 : 30)) - .5) * .05, line: V3[] = [];
        // One or two have broken off and lie where they fell.
        const whole = dice(i * 3 + m) > .16 ? 1 : .45;
        for (let k = 0; k <= steps; k++) { const t = k / steps * whole, a = t * 2.5; line.push([x - .05 * t + bent * t * t, y + .012 * sin(a * 1.4) - drop * (1 - cos(a * .62)) / (1 - cos(2.5 * .62)) * 1.12, m * (.016 + wide * sin(min(1.92, a * .86)))]); }
        tube(line, (t) => .0072 * (1 - .5 * t) + .0018, 0, sides);
      }
    },
  };
};

// Clear ice: blue where it is thick, white where it is worn or lies open to the light, old layers across it, and a few long veins of air.
const ICE = `void paint(Spot s,inout Coat o){float g=grain(s.p*5.),f=grain(s.p*31.),h=grain(s.p*vec3(13.,5.,13.)+4.),r=ridge(s.p*vec3(2.2,3.1,2.2)+2.+.35*g),top=smoothstep(.25,.80,s.n.y),band=.5+.5*sin(s.p.y*21.+s.p.x*5.+5.*g),edge=smoothstep(.80,1.,s.ao);
  vec3 c=mix(ink(64.,140.,186.),ink(168.,218.,234.),smoothstep(.30,.72,.55*g+.45*h));c=mix(c,ink(116.,122.,198.),smoothstep(.54,.72,grain(s.p*3.+5.))*.32);c*=.86+.18*band;c=mix(c,ink(214.,238.,246.),smoothstep(.90,.985,r)*.6);c=mix(c,ink(230.,243.,249.),max(top*(.55+.45*f),edge*.22));
  o.c=c;o.high=.010*h+.004*f+.006*band;o.thin=.55-.35*top;}`;
/** Blocks that broke off the floes above and lie on the ground. */
const blocks = (): Form => {
  const f = [block(-.12, .20, .04, .30, .25, .22, .16, .12), block(.27, .13, .05, .19, .16, .20, -.36, -.1), block(.06, .55, 0, .19, .16, .15, .42, .1), block(-.42, .06, .06, .16, .11, .15, -.22)];
  const field: Field = (x, y, z) => { const wear = .012 * sin(x * 11 + z * 9) * sin(y * 13 + x * 5) + .007 * abs(sin(x * 23 + y * 17 + z * 19)); let d = 9; for (const b of f) d = melt(d, b(x + .3 * z, y, z), .012); return d + wear; };
  return { box: [-.62, .56, -.08, .80, .36], field, fine: 38, least: 10, blades: [], skin: ICE };
};
/** An arch of ice, worn round by the water below and sharp above, wide enough to swim through. */
const archway = (): Form => {
  const f = [block(-.40, .18, 0, .125, .36, .15, .10, .05, .03), block(.41, .16, .02, .14, .34, .16, -.13, -.06, .03), block(-.26, .56, 0, .17, .12, .14, -.62, .04, .03), block(.25, .58, 0, .19, .12, .13, .50, 0, .03), block(.01, .68, -.01, .22, .10, .125, -.06, 0, .03), block(-.50, .02, .08, .13, .11, .16, .3, 0, .03), block(.54, .03, .03, .12, .13, .15, -.4, 0, .03), block(.10, .82, .0, .10, .09, .08, .35, .2, .02)];
  const field: Field = (x, y, z) => { let d = 9; for (const b of f) d = melt(d, b(x, y, z), .13); d = carve(d, -egg(0, .20, 0, .25, .36, .6)(x, y, z), .05);
    // Spooned out by slow water, with a skirt of icicles under the bow.
    return d + .016 * sin(x * 13 + z * 7 + 2 * sin(y * 5)) * sin(y * 11 + z * 9) + .010 * abs(sin(x * 19 + y * 7 + z * 5)); };
  return { box: [-.72, .72, -.1, .98, .30], field, fine: 64, least: 16, blades: [], skin: ICE, more: (tube, detail) => { const n = detail < .3 ? 6 : 15; for (let i = 0; i < n; i++) { const x = -.21 + .42 * (i + .5 * dice(i)) / n, y = .20 + .36 * Math.sqrt(max(0, 1 - (x / .25) ** 2)) + .02, l = .05 + .13 * dice(i + 3) ** 2, z = (dice(i + 8) - .5) * .16; tube([[x, y, z], [x + .004, y - l * .5, z], [x, y - l, z]], (t) => .014 * (1 - .92 * t), 0, detail < .3 ? 3 : 5); } } };
};
/** Splinters of clear ice, all grown from one place. Turned over they hang from the roof. */
const shards = (): Form => {
  const f: Field[] = [];
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + dice(i) * .6, l = i ? .34 + .44 * dice(i + 5) : 1, out = i ? .10 + .26 * dice(i + 11) : .02, r = i ? .062 + .03 * dice(i + 3) : .095; f.push(limb([cos(a) * .10 * +!!i, -.05, abs(sin(a)) * .10 * +!!i], [cos(a) * (.10 + out), l, abs(sin(a)) * (.08 + out)], r, .036)); }
  // Flat faces, like something grown and not like something turned.
  const field: Field = (x, y, z) => { let d = egg(0, 0, 0, .22, .07, .20)(x, y, z); for (const b of f) d = melt(d, b(x, y, z), .018); return d + .003 * sin(y * 26 + x * 20); };
  return { box: [-.48, .48, -.07, 1.02, .42], field, fine: 42, least: 12, blades: [], skin: ICE };
};

/** A black chimney, built up grain by grain by what the hot water carried. It is thickest where it has been broken and healed. */
const chimney = (): Form => {
  const stack = (x: number, z: number, h: number, r: number, lean: number): Field => (px, py, pz) => {
    const t = py / h, cx = x + lean * t * t, a = Math.atan2(pz - z, px - cx), R = r * (1.35 - .85 * min(1.1, max(0, t)) + .30 * sin(t * 15 + x * 40) * (.35 + .4 * t) * .6 + .16 * sin(a * 3 + t * 9) + .09 * sin(a * 7 - t * 17)), d = max((hypot(px - cx, pz - z) - R) * .62, (py - h) * .8);
    // Open at the top.
    return carve(d, -(hypot(px - cx, pz - z, (py - h) * .7) - r * .40), .012);
  };
  const body = all(.05, stack(0, 0, .97, .115, .05), stack(.17, .05, .60, .080, .06), stack(-.16, .04, .72, .085, -.07), stack(.03, .15, .40, .070, .02), egg(0, -.02, .03, .36, .13, .30));
  const field: Field = (x, y, z) => body(x, y, z) + .014 * sin(x * 31 + z * 19) * sin(y * 27 + x * 9) + .010 * abs(sin(y * 21 + x * 13 + z * 17));
  return {
    box: [-.42, .42, -.08, 1, .36], field, fine: 46, least: 12, blades: [],
    skin: `void paint(Spot s,inout Coat o){float a=atan(s.p.z,s.p.x),g=grain(s.p*12.),f=grain(s.p*44.),run=grain(vec3(a*4.,s.p.y*3.5,s.p.x*5.)),r=ridge(s.p*vec3(7.,5.,7.)+1.);
      vec3 c=mix(ink(34.,31.,35.),ink(98.,90.,92.),smoothstep(.25,.75,run*.6+g*.4));c*=.55+.6*f;c=mix(c,ink(150.,112.,66.),smoothstep(.60,.72,g)*.5);c=mix(c,ink(206.,190.,168.),smoothstep(.62,.74,grain(s.p*7.+4.))*.55);
      float vein=smoothstep(.80,.93,r)*smoothstep(.34,.52,grain(s.p*3.+1.))*smoothstep(1.,.35,s.p.y);c=mix(c,vec3(.95,.16,.012),vein);o.c=c;o.high=.014*run+.007*f-.012*vein;}`,
  };
};
/** Pillows of lava with the warmth still between them. */
const pillow = (): Form => {
  const body = all(.030, egg(-.22, .13, .06, .31, .22, .27, .1), egg(.23, .11, .12, .29, .20, .26, -.15), egg(.01, .30, 0, .29, .21, .25, .08), egg(-.05, .08, .34, .26, .17, .2), egg(.17, .46, .04, .18, .14, .16, -.3), egg(-.44, .05, .2, .17, .12, .16));
  return {
    box: [-.62, .56, -.1, .64, .58], field: (x, y, z) => body(x, y, z) + .009 * sin(x * 23 + z * 11) * sin(y * 19 + x * 7), fine: 30, least: 8, blades: [],
    skin: `void paint(Spot s,inout Coat o){float g=grain(s.p*11.),f=grain(s.p*38.);vec3 k=plates(s.p*vec3(5.5,4.5,5.5)+.6*g,.9);float crack=1.-smoothstep(.0,.075,k.x),deep=smoothstep(.93,.62,s.ao),low=smoothstep(.42,.05,s.p.y);
      vec3 c=mix(ink(48.,44.,48.),ink(122.,110.,108.),smoothstep(.28,.72,g*.7+f*.3));c=mix(c,ink(150.,112.,66.),smoothstep(.58,.72,grain(s.p*6.+3.))*.55);c*=1.-.6*crack;
      float hot=crack*smoothstep(.44,.62,grain(s.p*3.2+8.))*(.4+.6*low)+deep*low*.35;c=mix(c,vec3(.95,.15,.010),clamp(hot,0.,1.));o.c=c;o.high=.014*g-.016*crack+.003*f;}`,
  };
};
/** Tube worms: white stalks in a bunch, each with a red plume that it holds into the warm water. */
const worms = (): Form => ({
  // The very top of the foot is painted red, hidden among the stalks: that is the paint the plumes wear.
  box: [-.24, .24, -.06, .13, .22], field: all(.03, egg(0, 0, 0, .21, .075, .19), egg(0, .10, 0, .055, .06, .055)), fine: 34, least: 14, blades: [],
  skin: `void paint(Spot s,inout Coat o){float g=grain(s.p*20.);o.c=s.p.y>.098?vec3(.66,.050,.045):mix(ink(60.,54.,56.),ink(176.,160.,142.),g);o.high=.01*g*step(s.p.y,.098);o.thin=.3;}`,
  more: (tube, detail) => {
    const n = detail < .3 ? 11 : 30, steps = detail < .3 ? 3 : 5, sides = detail < .3 ? 3 : 5;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, r = .19 * Math.sqrt((i + .5) / n), h = (.42 + .5 * dice(i)) * (1.05 - r * 1.6), lean = .16 + .5 * dice(i + 7), b = a + (dice(i + 3) - .5), line: V3[] = [];
      for (let k = 0; k <= steps; k++) { const t = k / steps; line.push([cos(a) * r + cos(b) * lean * r * 2.6 * t * t + .012 * sin(t * 6 + i), .02 + h * t, sin(a) * r + sin(b) * lean * r * 2.6 * t * t + .012 * cos(t * 5 + i)]); }
      tube(line, (t) => .0125 + .003 * t, 21, sides);
      const e = line[steps], d = line[steps - 1], up: V3 = [e[0] - d[0], e[1] - d[1], e[2] - d[2]], l = hypot(...up), long = .085 + .05 * dice(i + 13);
      // The first point lies at the red spot, so that it takes its paint from there, and nobody sees it.
      const plume = [0, 0, .12, .34, .62, .85, 1].map((q) => [e[0] + up[0] / l * q * long, e[1] + up[1] / l * q * long, e[2] + up[2] / l * q * long] as V3);
      tube([[0, .16, 0], ...plume], (t) => t < .2 ? 0 : .0045 + .0185 * sin(Math.PI * min(1, (t - .2) * 1.16 + .05)) ** .8, 0, sides);
    }
  },
});

/** The snowdrops of the deep: tall bowed stems, and from each hangs a sleeping bell with a little light in it. */
const bells = (): Form => ({
  box: [-.17, .17, -.06, .09, .17], field: all(.05, egg(0, 0, 0, .13, .055, .12), egg(.06, .01, .06, .07, .045, .07)), fine: 28, least: 11, blades: [],
  skin: `void paint(Spot s,inout Coat o){float g=grain(s.p*16.);o.c=mix(ink(66.,84.,104.),ink(168.,186.,200.),g);o.high=.010*g;}`,
  more: (tube, detail) => {
    const far = detail < .3, n = far ? 4 : 7, steps = far ? 5 : 10, sides = far ? 5 : 9;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + dice(i) * .5, high = .50 + .46 * dice(i + 3), out = .12 + .20 * dice(i + 7), x = cos(a), z = sin(a), line: V3[] = [], long = .085 + .04 * dice(i + 11), wide = long * (.42 + .10 * dice(i + 15));
      // Up, and over in a bow, and the last of it hangs straight down.
      for (let k = 0; k <= steps; k++) { const t = k / steps, u = max(0, (t - .62) / .38), r = .05 + out * (.30 * t * t + .70 * sin(u * Math.PI * .5)); line.push([x * r, high * (t < .62 ? t / .62 * .86 : .86 + .14 * sin(u * Math.PI * .80) / .951 - .10 * u ** 3), z * r]); }
      tube(line, (t) => .0095 - .0050 * t, 21, far ? 3 : 4);
      const e = line[steps];
      // Its rim turns in again, so that it is closed when you swim below it.
      tube([0, .10, .30, .62, .90, 1, .93, .80].map((q) => [e[0], e[1] - q * long, e[2]] as V3), (t) => wide * [.10, .42, .66, .74, .92, 1.06, .74, 0][Math.round(t * 7)], 4, sides);
    }
  },
});

export const BELOW_PROPS: Record<string, () => Form> = {
  'weed-fall': weed, grass, 'whale-bones': bones, 'ice-blocks': blocks, 'ice-arch': archway, 'ice-shards': shards, 'fire-chimney': chimney, 'fire-pillow': pillow, 'fire-worms': worms, 'deep-bells': bells,
};
