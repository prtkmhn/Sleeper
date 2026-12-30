// The great things of five worlds: columns and hanging crowns of clear ice, a gate of black lava with the warmth still in it, somebody very large
// who is asleep, a bower of bamboo hung with lights, and rings and croziers of stars. y is up, the foot stands at 0, about one unit tall.
// Part 4, and paint that is almost wholly thin, burns in the colour of the lamps; paint that is almost pure red glows by the fire (ocean/vista.ts, beds.ts).
import type { V3 } from '../math';
import { type Field, type Form, carve, egg, limb, melt } from './sculpt';

const TAU = Math.PI * 2, { sin, cos, abs, max, min, hypot, atan2, sqrt } = Math;
const dice = (n: number) => { const s = sin(n * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
/** Many round things melted into one: only those close by are asked. */
const all = (k: number, list: Field[]): Field => (x, y, z) => { let d = 9; for (const f of list) { const e = f(x, y, z); if (e < d + k) d = melt(d, e, k); } return d; };
type Tube = Parameters<NonNullable<Form['more']>>[0];
/** A small round lamp. */
const lamp = (tube: Tube, [x, y, z]: V3, r: number, sides: number, tall = 1.1) => tube([1, .80, .35, -.35, -.80, -1].map((v) => [x, y + v * r * tall, z] as V3), (t) => r * max(.06, sin(Math.PI * t)) ** .75, 4, sides);

// Clear old ice with the day inside it: deep turquoise in the hollows, white on every rib, a breath of rose where the sun comes in from above.
const CLEAR = `void paint(Spot s,inout Coat o){float g=grain(s.p*vec3(9.,3.,9.)),f=grain(s.p*34.),h=grain(s.p*vec3(21.,2.2,21.)+4.),r=ridge(s.p*vec3(3.2,2.1,3.2)+2.+.35*g),rib=smoothstep(.34,.66,.5*g+.5*h),edge=smoothstep(.78,1.,s.ao),band=.5+.5*sin(s.p.y*46.+7.*g+s.p.x*9.);
  vec3 c=mix(ink(36.,132.,168.),ink(150.,222.,228.),rib);c=mix(c,ink(118.,140.,212.),smoothstep(.54,.74,grain(s.p*4.+5.))*.30);c*=.84+.20*band;c=mix(c,ink(236.,250.,250.),max(smoothstep(.88,.98,r)*.7,edge*rib*.55));
  c=mix(c,ink(255.,206.,190.),smoothstep(.62,1.,s.p.y)*smoothstep(.40,.70,grain(s.p*5.+9.))*.55);o.c=c;o.high=.012*h+.004*f+.004*band;o.thin=.50+.24*(1.-rib)*smoothstep(-.02,.35,s.p.y);}`;
/** A column of the cathedral: it grew down from the vault and up from the floor until the two met, and the water has fluted it ever since. */
const column = (): Form => {
  const beside: Field[] = [limb([.15, -.06, .05], [.12, .30, .03], .055, .008), limb([-.16, -.06, .03], [-.13, .19, .05], .050, .007), limb([-.06, -.05, .17], [-.05, .24, .12], .050, .006), limb([-.15, 1.06, .04], [-.11, .64, .02], .060, .007), limb([.14, 1.06, .06], [.10, .72, .06], .055, .007), limb([.03, 1.06, .16], [.03, .78, .10], .050, .006)];
  const near = all(.03, beside);
  return {
    box: [-.27, .27, -.06, 1.05, .27], fine: 74, least: 26, blades: [], skin: CLEAR,
    field: (x, y, z) => {
      const X = x - .012 * sin(y * 7), Z = z - .010 * sin(y * 5 + 1), a = atan2(Z, X), t = abs(2 * (y - .02) - .94), r = hypot(X, Z), knots = .010 * sin(y * 31 + 2 * sin(y * 11)) ** 2;
      const R = .046 + .115 * t ** 3.1 + knots + (.007 + .02 * t ** 2) * (.6 * cos(a * 8 + 2 * sin(y * 6)) + .5 * cos(a * 13 - y * 5) + .4 * cos(a * 3 + y * 4)) * min(1, r / .04);
      return melt((r - R) * .80, near(x, y, z), .05);
    },
    // Icicles, fine as organ pipes, all round where it opens into the vault.
    more: (tube, detail) => { const n = detail < .5 ? 14 : 34; for (let i = 0; i < n; i++) { const a = i * 2.4, r = .10 + .19 * sqrt((i + .5) / n), x = cos(a) * r, z = sin(a) * r, l = (.08 + .26 * dice(i) ** 2) * (1.25 - r * 2), top = 1.03; tube([[x, top, z], [x + .002, top - l * .5, z], [x, top - l - .05, z]], (t) => .0125 * (1 - .93 * t), 0, detail < .5 ? 3 : 5); } },
  };
};
/** What hangs from the vault between the columns: a crown of long clear icicles, the longest in the middle. Turned over, so its foot is above. */
const crown = (): Form => ({
  box: [-.30, .30, -.06, .30, .30], fine: 34, least: 11, blades: [], skin: CLEAR,
  field: all(.03, [egg(0, -.01, 0, .27, .075, .25), limb([0, 0, 0], [0, .26, 0], .075, .02), limb([.13, 0, .06], [.13, .16, .06], .05, .012), limb([-.13, 0, .05], [-.14, .19, .05], .05, .012), limb([0, 0, .15], [.01, .14, .15], .045, .01)]),
  more: (tube, detail) => { const far = detail < .2, n = far ? 11 : 30; for (let i = 0; i < n; i++) { const a = i * 2.4, r = .25 * sqrt(i / n), x = cos(a) * r, z = sin(a) * r, l = i ? (.26 + .62 * dice(i + 3) ** 1.6) * (1.15 - r * 2.1) : 1; tube([[x, .01, z], [x * 1.02, l * .35, z * 1.02], [x * 1.03, l * .75, z * 1.03], [x * 1.03, l, z * 1.03]], (t) => (.030 - .3 * r * .05) * (1 - .95 * t) * (1 + .10 * sin(t * 30 + i)), 0, far ? 3 : 6); } },
});

/** The gate of the fire: pillow upon pillow of black glass, grown over the way in a bow, and in the seams the embers have never gone out. */
const gate = (): Form => {
  const list: Field[] = [];
  for (let i = 0; i <= 22; i++) { const a = i / 22 * Math.PI, side = abs(cos(a)), r = .080 + .085 * side ** 1.6 + .028 * (dice(i) - .3), x = -Math.sign(cos(a)) * .47 * side ** .70, y = -.02 + .625 * sin(a) ** .85; list.push(egg(x + .03 * (dice(i + 9) - .5), y, .05 * (dice(i + 5) - .35), r * 1.14, r * .96, r * 1.08, (dice(i + 2) - .5) * .8)); }
  for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1, r = .055 + .06 * dice(i + 40); list.push(egg(s * (.47 + (dice(i + 50) - .42) * .30), r * .3 + .16 * dice(i + 60) ** 2, .05 + .15 * dice(i + 70), r * 1.2, r * .85, r)); }
  const body = all(.022, list), hollow = egg(0, .16, 0, .285, .375, .7);
  return {
    box: [-.74, .74, -.08, .84, .34], field: (x, y, z) => carve(body(x, y, z) + .005 * sin(x * 37 + z * 21) * sin(y * 33 + x * 9), -hollow(x, y, z), .05), fine: 62, least: 24, blades: [],
    skin: `void paint(Spot s,inout Coat o){float g=grain(s.p*11.),f=grain(s.p*38.),fold=1.-smoothstep(.62,.90,s.ao),in_=smoothstep(.40,.15,length(s.p.xy-vec2(0.,.17))-.25)*smoothstep(.1,.8,-dot(normalize(s.p.xy-vec2(0.,.14)+1e-4),s.n.xy));vec3 k=plates(s.p*vec3(7.,6.,7.)+.6*g,.9);float crack=1.-smoothstep(.0,.070,k.x);
      vec3 c=mix(ink(30.,30.,44.),ink(92.,88.,108.),smoothstep(.28,.72,g*.7+f*.3));c=mix(c,ink(62.,96.,110.),smoothstep(.2,.9,s.n.y)*smoothstep(.45,.62,grain(s.p*6.+3.))*.7);c*=1.-.5*crack;
      float hot=max(fold*smoothstep(.40,.56,grain(s.p*4.+2.)+.25*in_),crack*smoothstep(.46,.62,grain(s.p*3.2+8.)+.22*in_));c=mix(c,vec3(.95,.15,.010),clamp(hot,0.,1.));o.c=c;o.high=.012*g-.014*crack+.003*f;}`,
  };
};

/** Somebody very large who sleeps on her side in the soft sand, and has done so for longer than anybody remembers. x runs from the tail to the head.
 *  Freckles of light run along her flank, and they come and go as slowly as she breathes. */
const giant = (): Form => {
  const body = all(.09, [egg(.20, .080, 0, .29, .112, .125), egg(-.02, .074, 0, .30, .098, .108), egg(-.22, .052, 0, .20, .062, .066), limb([-.30, .045, 0], [-.50, .034, .0], .042, .018), egg(.375, .062, 0, .135, .074, .092)]);
  const fluke = all(.02, [egg(-.535, .034, .060, .052, .010, .085, 0), egg(-.505, .034, .02, .05, .014, .05, 0)]), arm = all(.03, [limb([.20, .045, .11], [.10, .020, .20], .034, .024, .55), limb([.10, .020, .20], [.00, .012, .245], .024, .008, .5)]);
  return {
    box: [-.62, .56, -.03, .22, .30], fine: 92, least: 40, blades: [],
    field: (x, y, z) => {
      let d = melt(body(x, y, z), fluke(x, y, z), .03); d = melt(d, arm(x, y, z), .03);
      // The line of her mouth and the closed eye above its corner.
      const mouth = abs(y - (.046 + .13 * max(0, .36 - x) ** 1.4)) - .0022; if (x > .27) d = -melt(-d, max(mouth, abs(d) - .006), .004);
      // The sand has drifted up against her.
      return melt(d, egg(.02, -.026, .02, .50, .042, .20)(x, y, z), .045);
    },
    skin: `void paint(Spot s,inout Coat o){float g=grain(s.p*9.),f=grain(s.p*40.),low=smoothstep(.075,.035,s.p.y+.03*(g-.5)),sand=smoothstep(.030,.008,s.p.y+.02*(g-.5));
      vec3 c=mix(ink(104.,130.,176.),ink(160.,184.,220.),smoothstep(.2,.8,g*.7+f*.3));float pleat=low*smoothstep(.02,.10,s.p.x)*smoothstep(.02,.03,s.p.y);c=mix(c,ink(206.,220.,240.)*(.80+.20*sin(s.p.y*560.)),pleat*.75);
      c=mix(c,ink(120.,150.,180.),smoothstep(.62,.80,grain(s.p*22.+4.))*.45);c=mix(c,ink(112.,128.,166.),sand);
      vec2 e=s.p.xy-vec2(.325,.062+.03*0.);float lid=smoothstep(.0035,.0012,abs(length(e*vec2(1.,1.25)-vec2(0.,.004))-.0125))*step(e.y,.002);c*=1.-.65*lid;
      // Stars along her side, thick on the back and scattered below.
      vec3 k=plates(s.p*vec3(58.,58.,58.),.95);float line=exp(-pow((s.p.y-.118+.10*s.p.x*s.p.x)*26.,2.)),dot_=smoothstep(.36,.14,k.y)*step(.52-.36*line,k.z*.9)*smoothstep(.02,.05,s.p.y)*smoothstep(-.46,-.30,s.p.x);
      o.c=mix(c,ink(214.,234.,255.),dot_);o.high=.004*g+.002*f-.003*pleat*sin(s.p.y*560.);o.thin=.86*dot_*(.55+.45*line);}`,
  };
};
/** A pearl as tall as a house, half sunk in the sand: a second moon that has lain down. */
const pearl = (): Form => ({
  box: [-.56, .56, -.10, .98, .56], fine: 24, least: 14, blades: [], field: (x, y, z) => melt(egg(0, .46, 0, .46, .46, .46)(x, y, z), egg(0, -.02, 0, .52, .10, .52)(x, y, z), .06),
  skin: `void paint(Spot s,inout Coat o){float g=grain(s.p*5.),f=grain(s.p*2.3+4.),foot=smoothstep(.16,.04,s.p.y+.10*(g-.5));vec3 c=mix(ink(190.,204.,232.),ink(236.,240.,250.),g);c=mix(c,ink(150.,170.,214.),smoothstep(.46,.64,f)*.6);o.c=mix(c,ink(110.,126.,164.),foot);o.thin=(.70-.16*smoothstep(.46,.64,f))*(1.-foot);o.high=.004*g;}`,
});

/** One stem of bamboo coral: long clear joints, and a lit ring where two of them meet. */
const cane = (tube: Tube, from: V3, on: (t: number) => V3, joints: number, r: number, far: boolean, lit: number) => {
  const line: V3[] = [from]; for (let k = 1; k <= joints; k++) line.push(on(k / joints));
  tube(line, (t) => r * (1 - .55 * t) * (1 + .10 * abs(sin(t * joints * Math.PI))), 33, far ? 3 : 6);
  for (let k = 1; k < joints; k++) if (dice(k * 3 + from[0] * 90) < lit) { const [x, y, z] = line[k], q = r * (1 - .55 * k / joints); tube([[x, y - q * .62, z], [x, y - q * .3, z], [x, y + q * .3, z], [x, y + q * .62, z]], (t) => q * (t < .1 || t > .9 ? .9 : 1.42), 4, far ? 4 : 7); }
};
/** A garland from one point to another: it hangs in a bow, small lamps along it like beads, and here and there one lower on a thread. */
const garland = (tube: Tube, a: V3, b: V3, sag: number, n: number, r: number, far: boolean, seed: number) => {
  const at = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t], line = Array.from({ length: far ? 6 : 13 }, (_, i) => at(i / (far ? 5 : 12)));
  tube(line, () => .0013, 33, 3);
  for (let i = 1; i < n; i++) { const p = at(i / n), k = dice(seed + i), low = i % 4 === 2 ? .02 + .05 * k : 0; if (low) tube([p, [p[0], p[1] - low, p[2]]], () => .0008, 33, 3); lamp(tube, [p[0], p[1] - low, p[2]], r * (low ? 1.5 : .7 + .5 * k), far ? 4 : 6); }
};
/** Long narrow leaves in a spray. */
const spray = (tube: Tube, [x, y, z]: V3, long: number, n: number, seed: number) => { for (let i = 0; i < n; i++) { const a = dice(seed + i) * TAU, l = long * (.6 + .6 * dice(seed + i + 7)), c = cos(a), s = sin(a), up = .5 * dice(seed + i + 3); tube([[x, y, z], [x + c * l * .4, y + l * (.10 + .3 * up), z + s * l * .4], [x + c * l * .8, y - l * .10, z + s * l * .8], [x + c * l, y - l * .42, z + s * l]], (t) => .0005 + .0040 * sin(Math.PI * min(1, .06 + t * .94)) * long * 9, 33, 3); } };
const MOSS = `void paint(Spot s,inout Coat o){float g=grain(s.p*16.),f=grain(s.p*44.);o.c=mix(ink(44.,86.,104.),ink(132.,176.,176.),g*.6+f*.4);o.c=mix(o.c,ink(140.,104.,176.),smoothstep(.55,.72,grain(s.p*9.+4.))*.6);o.high=.010*g;}`;
/** The bower: bamboo leans over the way from both sides until the tips touch, and somebody has hung garlands between them. */
const bower = (): Form => ({
  box: [-.66, .66, -.06, .07, .24], fine: 34, least: 14, blades: [], skin: MOSS,
  field: all(.05, [egg(.47, -.005, .02, .15, .045, .17), egg(-.47, -.005, .02, .15, .045, .17)]),
  more: (tube, detail) => {
    const far = detail < .5, n = far ? 7 : 11, tips: V3[] = [];
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
      const z = (i / (n - 1) - .5) * .32, x = s * (.44 + .13 * dice(i + (s > 0 ? 20 : 0))), high = .80 + .16 * dice(i * 2 + s), over = i % 4 === 3 ? .10 : .46 + .06 * dice(i + 4);
      const on = (t: number): V3 => [x - s * over * t ** 2.6, high * sin(min(1, t * 1.03) * Math.PI * .5) ** .82 - .02 * t, z + .03 * sin(t * 4 + i)]; cane(tube, [x, -.03, z], on, far ? 6 : 9, .0135 - .003 * dice(i), far, .72);
      tips.push(on(.80), on(.62)); if (!far || i % 2) { spray(tube, on(.96), .10, far ? 3 : 6, i * 9 + s); spray(tube, on(.7), .085, far ? 2 : 4, i * 5 + s + 40); }
    }
    // From side to side, all above your head.
    const half = tips.length / 2; for (let i = 0; i < half; i += far ? 4 : 2) garland(tube, tips[i], tips[half + ((i + 4) % half)], .05 + .04 * dice(i), far ? 11 : 19, .0056, far, i * 3);
    // And down the outer sides, like curtains.
    for (const s of [-1, 1]) for (let i = 0; i < (far ? 3 : 7); i++) { const z = (i / 6 - .5) * .36, x = s * (.54 + .08 * dice(i + 60)), top = .50 + .16 * dice(i + 63), l = .18 + .24 * dice(i + 66); tube([[x, top, z], [x, top - l, z]], () => .0008, 33, 3); for (let j = 1; j <= (far ? 3 : 6); j++) lamp(tube, [x, top - l * j / (far ? 3 : 6), z], .0036 + .0034 * dice(i * 7 + j), far ? 4 : 5); }
  },
});
/** A clump of the same bamboo, tall and slender, with one long garland let down from its tips. */
const bamboo = (): Form => ({
  box: [-.13, .13, -.05, .06, .13], fine: 22, least: 9, blades: [], skin: MOSS, field: all(.05, [egg(0, -.01, 0, .10, .042, .10), egg(.05, 0, .04, .05, .035, .05)]),
  more: (tube, detail) => {
    const far = detail < .5, n = far ? 4 : 6, tips: V3[] = [];
    for (let i = 0; i < n; i++) { const a = i * 2.4 + 1, r = .022 + .045 * dice(i), high = .62 + .38 * dice(i + 5), lean = .06 + .20 * dice(i + 11), x = cos(a), z = sin(a), on = (t: number): V3 => [x * (r + lean * t ** 2.2), high * (t - .10 * t ** 4), z * (r + lean * t ** 2.2)]; cane(tube, [x * r, -.03, z * r], on, far ? 6 : 9, .0105, far, .66); tips.push(on(.97)); spray(tube, on(.98), .085, far ? 4 : 9, i * 9); if (!far) { spray(tube, on(.72), .07, 5, i * 9 + 5); spray(tube, on(.5), .055, 4, i * 9 + 7); } }
    for (let i = 0; i < n - 1; i++) { garland(tube, tips[i], tips[i + 1], .10 + .10 * dice(i + 30), far ? 9 : 15, .0052, far, i * 7); if (!far) { const [x, y, z] = tips[i], l = .20 + .30 * dice(i + 33); tube([[x, y, z], [x, y - l, z]], () => .0008, 33, 3); for (let j = 1; j < 7; j++) lamp(tube, [x, y - l * j / 6, z], .0022 + .0030 * dice(i * 5 + j), 5); } }
  },
});

/** Where the hollow of a ring of stars is: the same as in the crescent of the moon garden, so the way leads through it. */
const RING = { x: -.105, y: .555, r: .415 } as const;
const NIGHTSTONE = `void paint(Spot s,inout Coat o){float g=grain(s.p*9.),f=grain(s.p*33.),r=ridge(s.p*vec3(6.,4.,6.)+1.);vec3 c=mix(ink(54.,48.,104.),ink(142.,126.,190.),smoothstep(.25,.75,g*.6+f*.4));c=mix(c,ink(236.,190.,120.),smoothstep(.90,.985,r)*.8);o.c=c;o.high=.012*g+.004*f;o.thin=.72*smoothstep(.93,.99,r)*smoothstep(.45,.6,g);}`;
/** Rings of light, one within the other like the rings of an old globe, standing in a cradle of dark stone: you swim through the middle. */
const ring = (): Form => {
  const { x: X, y: Y, r: R } = RING;
  return {
    box: [-.46, .26, -.08, .24, .22], fine: 40, least: 14, blades: [], skin: NIGHTSTONE,
    field: all(.06, [egg(X, -.01, 0, .26, .085, .15), egg(X, .07, 0, .14, .085, .08), limb([X - .10, .05, 0], [X - .25, .185, 0], .05, .012), limb([X + .10, .05, 0], [X + .25, .185, 0], .05, .012), egg(X + .16, .0, .10, .09, .06, .08), egg(X - .18, .0, .08, .10, .05, .08)]),
    more: (tube, detail) => {
      const far = detail < .5, n = far ? 26 : 64, sides = far ? 4 : 6;
      // turned: about the upright, and about the line that lies across.
      const circle = (r: number, yaw: number, tip: number) => (t: number): V3 => { const a = t * TAU - Math.PI / 2, x = cos(a) * r, y = sin(a) * r, z = y * sin(tip), Y1 = y * cos(tip); return [X + x * cos(yaw) + z * sin(yaw), Y + Y1, z * cos(yaw) - x * sin(yaw)]; };
      const hoop = (on: (t: number) => V3, r: number, part: number) => tube(Array.from({ length: n + 1 }, (_, i) => on(i / n)), () => r, part, sides);
      const main = circle(R, 0, 0), wide = circle(R * 1.10, .50, .16), slant = circle(R * 1.04, -.42, -.34), outer = circle(R * 1.20, .06, .60);
      hoop(main, .0105, 4); hoop(circle(R + .024, 0, 0), .0045, 21); hoop(wide, .0046, 4); hoop(slant, .0046, 4); hoop(outer, .0032, 4);
      // Stars sit on them, large ones and small ones.
      for (let i = 0; i < (far ? 12 : 30); i++) { const t = dice(i), on = [main, wide, slant, outer][i % 4], p = on(t); if (p[1] > .02) lamp(tube, p, (.0085 + .016 * dice(i + 40) ** 3) * (i % 4 ? 1 : 1.15), far ? 5 : 8, 1); }
      // Two arms of star dust leave it and trail away.
      for (const s of [0, 1]) for (let i = 0; i < (far ? 14 : 34); i++) { const u = i / 34 * (far ? 2.3 : 1), a = s * Math.PI + .6 + u * 1.9, r = R * (1.06 + .42 * u), p: V3 = [X + cos(a) * r, Y + sin(a) * r * .96, .16 * sin(u * 5 + s * 2) + .03 * (dice(i + s * 50) - .5)]; if (p[1] > .02) lamp(tube, p, (.0070 - .0048 * u) * (.6 + .9 * dice(i * 3 + s)), far ? 4 : 5, 1); }
    },
  };
};
/** Croziers, rolled up like young ferns, and every turn of them set with stars: a small galaxy on a stem. */
const spiral = (): Form => ({
  box: [-.18, .18, -.06, .10, .16], fine: 28, least: 11, blades: [], skin: NIGHTSTONE, field: all(.05, [egg(0, -.01, 0, .13, .06, .12), egg(.07, .01, .05, .07, .05, .06), limb([0, 0, 0], [.012, .09, 0], .045, .018)]),
  more: (tube, detail) => {
    const far = detail < .5;
    for (const [k, high, R, lean, yaw] of [[0, .70, .190, .02, 0], [1, .43, .115, .16, 2.3], [2, .30, .080, -.15, 4.4]] as const) {
      const c = cos(yaw), s = sin(yaw), n = far ? 44 : 64, turns = 2.35, put = (x: number, y: number, z: number): V3 => [x * c + z * s, y, z * c - x * s];
      // Up the stem, and then round and round, ever closer.
      const on = (t: number): [number, number, number] => { if (t < .34) { const u = t / .34; return [lean * u * u + .012 * sin(u * 5), high * u, 0]; } const u = (t - .34) / .66, a = u * turns * TAU, r = R * Math.exp(-u * 2.25); return [lean + R - cos(a) * r - (1 - Math.exp(-u * 2.25)) * R * .0, high + sin(a) * r, .035 * sin(u * 4)]; };
      const line = Array.from({ length: n + 1 }, (_, i) => put(...on(i / n)));
      const up = Math.round(n * .36), k_ = .55 + .45 * high / .7;
      tube(line.slice(0, up + 1), (t) => (.020 - .009 * t) * k_, 21, far ? 4 : 7);
      // Where it begins to roll up it is light through and through.
      tube(line.slice(up - 1), (t) => (.0125 - .0095 * t) * k_, 4, far ? 4 : 6);
      for (let i = 0; i < (far ? 12 : 30); i++) { const t = .36 + .62 * (i / 30 * (far ? 2.4 : 1)); if (t > .98) break; const [x, y, z] = on(t), cx = lean + R, a = atan2(y - high, x - cx), u = (t - .34) / .66, out = .012 + .034 * (1 - u) * (.6 + .6 * dice(i + k)); lamp(tube, put(x + cos(a) * out, y + sin(a) * out, z), (.0100 - .0068 * u) * (.6 + .8 * dice(i * 3 + k)) * (R / .19) ** .5, far ? 4 : 6, 1); }
      lamp(tube, put(lean + R, high, .03), R * .085, far ? 5 : 9, 1);
    }
  },
});

export const DREAM_PROPS: Record<string, () => Form> = { 'ice-column': column, 'ice-crown': crown, 'fire-gate': gate, 'sleep-giant': giant, 'sleep-pearl': pearl, 'night-bower': bower, 'night-bamboo': bamboo, 'great-ring': ring, 'great-spiral': spiral };
