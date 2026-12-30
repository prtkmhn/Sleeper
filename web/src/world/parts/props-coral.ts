// What stands on the shores: the gardens of Uplift, Focus, Recovery and Deeper Focus, and the great columns of the forests. They are sculpted pale and
// clean, and take their colours from the shore they stand on (vistas/kind.ts, Shore), so that one shape can be rose in one world and white in the next.
// y is up, the foot stands at 0, about one unit tall. Part 33 is a leaf, 34 a finger of coral that is pale at its tip.
import type { V3 } from '../math';
import { grow, type Patch, turned } from './grow';
import { type Field, type Form, egg, limb, melt } from './sculpt';

const TAU = Math.PI * 2, { sin, cos, abs, max, min, hypot, atan2, sqrt } = Math;
const dice = (n: number) => { const s = sin(n * 127.1 + 9.3) * 43758.5453; return s - Math.floor(s); };
const all = (k: number, list: Field[]): Field => (x, y, z) => { let d = 9; for (const f of list) { const e = f(x, y, z); if (e < d + k) d = melt(d, e, k); } return d; };
/** A round end, not a sharp one. */
const blunt = (r: number, thin = .3) => (t: number) => r * (1 - thin * t) * sqrt(max(.002, 1 - max(0, (t - .72) / .28) ** 2));

/** Clean stone and coral: large soft areas, a fine even grain, lighter above. */
const CLEAN = `vec3 clean(Spot s,float size,out float high){float g=grain(s.p*size),f=grain(s.p*size*4.3+3.);vec3 k=plates(s.p*size*4.6+.5*g,.8);float cup=smoothstep(.36,.12,k.y),a=smoothstep(.30,.70,g);
  vec3 c=mix(ink(150.,146.,150.),ink(226.,222.,218.),a*.62+f*.30+.16*s.n.y);c*=1.-.20*cup;c+=.05*smoothstep(.04,.0,k.x);high=.005*g-.006*cup;return c;}`;

type Tube = Parameters<NonNullable<Form['more']>>[0];
/** A small bush of fingers that grows out of `at`, towards `up`. */
const fingers = (tube: Tube, at: V3, up: V3, long: number, thick: number, n: number, seed: number, sides: number) => {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + seed, o = i ? .55 + .35 * dice(seed + i) : .1, l = long * (.65 + .45 * dice(seed * 3 + i)), d: V3 = [up[0] + cos(a) * o, up[1] + .25, up[2] + sin(a) * o], k = l / hypot(...d);
    tube([at, [at[0] + d[0] * k * .5, at[1] + d[1] * k * .45, at[2] + d[2] * k * .5], [at[0] + d[0] * k * .92, at[1] + d[1] * k * 1.0, at[2] + d[2] * k * .92]], blunt(thick, .15), 34, sides);
  }
};

/** An arch to swim through. Its legs and its lintel stand where those of the great stone arch stand, so the way leads through both alike. */
const arch = (): Form => {
  const bow = (t: number): V3 => { const a = Math.PI * t; return [-.465 * cos(a) * (1 + .04 * sin(t * 13)), .03 + .575 * sin(a) ** .72, .012 * sin(t * 17)]; };
  const parts: Field[] = []; for (let i = 0; i < 12; i++) { const a = bow(i / 12), b = bow((i + 1) / 12), r = (t: number) => .098 + .060 * abs(2 * t - 1) ** 2; parts.push(limb(a, b, r(i / 12), r((i + 1) / 12))); }
  parts.push(egg(-.47, .0, 0, .20, .11, .19), egg(.47, .0, 0, .21, .13, .20));
  // Heads of coral have settled all over it, the largest on its shoulders.
  for (let i = 0; i < 17; i++) { const t = .06 + .055 * i, [x, y] = bow(t), a = Math.PI * t, r = .045 + .055 * dice(i), o = .085 + .03 * dice(i + 9); parts.push(egg(x - cos(a) * o * (i % 3 ? 1 : -.4), y + sin(a) * o, .05 + .07 * dice(i + 4), r * 1.15, r * .85, r)); }
  const body = all(.045, parts), field: Field = (x, y, z) => body(x, y, z) + .006 * sin(x * 31 + z * 17) * sin(y * 29 + x * 11);
  return {
    box: [-.72, .74, -.10, .84, .28], field, fine: 38, least: 17, blades: [],
    skin: `${CLEAN}void paint(Spot s,inout Coat o){float h;vec3 c=clean(s,7.,h);float patch_=smoothstep(.50,.58,grain(s.p*4.+5.));c=mix(c,c*vec3(1.12,1.10,1.06),patch_);c*=.80+.24*smoothstep(-.4,.8,s.n.y);c*=mix(.72,1.,smoothstep(.0,.22,s.p.y));o.c=c;o.high=h;}`,
    more: (tube, detail) => {
      const far = detail < .5, n = far ? 9 : 19;
      for (let i = 0; i < n; i++) { const t = .10 + .80 * i / (n - 1), [x, y] = bow(t), a = Math.PI * t, m = i % 3 - 1, u: V3 = [-cos(a) * .55, .8 * sin(a) + .25, m * .7]; fingers(tube, [x - cos(a) * .10, y + sin(a) * .10, m * .08], u, .085 + .06 * dice(i + 40), .0125, far ? 3 : 5, i, far ? 3 : 5); }
    },
  };
};

/** Thin things are laid out patch by patch, so that a shelf is a shelf and costs next to nothing. */
const laid = (patches: () => Patch[], skin: string): Form => { let list: Patch[] | undefined; return { box: [-1, 1, -.2, 1.2, 1], field: () => 1, blades: [], fine: 0, skin, build: (detail) => grow(list ??= patches(), detail) }; };
const soft = (a: number, b: number, v: number) => { const t = max(0, min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** A foot or a stalk, turned: `r` its thickness at 0..1 of the way up to `high`. */
const stalk = (at: V3, to: V3, r: (t: number) => number, near: readonly [number, number], far: readonly [number, number]): Patch => {
  const wide = r(.4), high = hypot(to[0] - at[0], to[1] - at[1], to[2] - at[2]);
  return { w: TAU * wide, h: high, near, far, part: 1, ao: (p) => .45 + .55 * soft(-.02, .35, p[1]), at: (u, v) => { const a = u * TAU, q = r(v) * (1 + .10 * sin(a * 3 + v * 5)); return [at[0] + (to[0] - at[0]) * v + cos(a) * q, at[1] + (to[1] - at[1]) * v, at[2] + (to[2] - at[2]) * v - sin(a) * q]; } };
};
/** A shelf of coral, thin at its scalloped rim: v runs from the middle below, round the rim, to the middle above. */
const shelf = (c: V3, r: number, tip: readonly [number, number], bowl: number, p: number, near: readonly [number, number], far: readonly [number, number], fold: (a: number, k: number) => number = () => 0): Patch => turned((v, a) => {
  const k = v < .46 ? v / .46 : v < .56 ? 1 : (1 - v) / .44, rim = r * (1 + .055 * sin(a * 9 + p) + .08 * sin(a * 3 + p * 2) + .05 * sin(a * 2 + p)), q = rim * k * (v < .56 && v > .46 ? 1 + .012 * sin((v - .46) * 31.4) : 1), under = (v < .5 ? 1 : 0) * r * (.10 * (1 - k * k) + .040);
  return [q, bowl * r * k * k + q * (cos(a) * tip[0] + sin(a) * tip[1]) + r * fold(a, k) - under];
}, near, far, TAU * r * .62, 2.05 * r, { tip: true, part: 0, ao: (_q, _n, _u, v) => v < .46 ? .46 + .30 * soft(.2, .46, v) : .86 + .14 * soft(1, .7, v) }, c);

/** Terraces: broad scalloped shelves, one above the other, each tipped a little to the light. */
const terrace = (): Form => laid(() => {
  const out: Patch[] = [stalk([0, -.12, 0], [.02, .84, 0], (t) => .25 * (1 - t) ** 1.15 + .045 + .03 * sin(t * 19), [16, 12], [8, 5])];
  // They wind up round the old stem like steps, wide ones and small ones, and lean outwards, each in its own way.
  for (const [a, y, o, r, lean] of [[.3, .13, .30, .40, .16], [2.2, .22, .34, .33, .20], [4.3, .17, .32, .36, .12], [1.2, .40, .27, .31, .22], [3.4, .47, .27, .35, .17], [5.4, .41, .29, .26, .24], [.4, .64, .20, .27, .20], [2.6, .72, .19, .24, .24], [4.6, .66, .20, .28, .18], [1.5, .88, .10, .21, .16], [3.9, .93, .08, .17, .10]] as const)
    out.push(shelf([cos(a) * o, y, -sin(a) * o], r, [lean * cos(a), lean * sin(a)], .20, a * 3 + y * 9, r > .3 ? [30, 9] : [22, 8], r > .3 ? [15, 5] : [11, 4]));
  return out;
  // Fine ribs run out to a pale rim; from below it is smooth and in the shade.
}, `${CLEAN}void paint(Spot s,inout Coat o){float h;vec3 c=clean(s,6.,h);if(s.part>.5){o.c=c*.62*mix(.6,1.,s.ao);o.high=h;return;}float up=smoothstep(.47,.55,s.t),k=s.t<.5?s.t/.46:(1.-s.t)/.44,rib=.5+.5*sin(s.c*6.28318*46.+2.*grain(s.p*6.)),edge=smoothstep(.80,1.,k),ring=.5+.5*sin(k*24.+2.5*grain(s.p*4.));
  c*=mix(.80,1.,up);c*=1.+.16*(rib-.5)*k+.10*(ring-.5)*up;vec3 q=plates(s.p*40.,.7);c=mix(c,ink(248.,244.,236.),smoothstep(.22,.05,q.y)*up*.40);c=mix(c,ink(252.,249.,244.),edge*.72);o.c=c;o.high=.003*rib*k+h*.4;}`);

/** Finger coral: a round bush, every finger with a pale round end. */
const bush = (): Form => ({
  box: [-.34, .34, -.08, .24, .34], field: all(.06, [egg(0, .02, 0, .27, .13, .25), egg(.12, .09, .08, .14, .10, .12), egg(-.13, .08, .05, .13, .09, .13)]), fine: 44, least: 9, blades: [],
  skin: `${CLEAN}void paint(Spot s,inout Coat o){float h;vec3 c=clean(s,9.,h)*.72;o.c=c;o.high=h;}`,
  more: (tube, detail) => {
    const far = detail < .3, n = far ? 9 : 17;
    for (let i = 0; i < n; i++) {
      const q = sqrt((i + .4) / n), a = i * 2.4, x = cos(a) * q, z = sin(a) * q, l = (.52 + .34 * dice(i)) * (1 - .34 * q), at: V3 = [x * .20, .06, z * .20], end: V3 = [x * (.24 + .30 * l), .10 + l * .72, z * (.24 + .30 * l)], r = far ? .044 : .036;
      tube([at, [(at[0] + end[0]) / 2 + .02, .06 + l * .42, (at[2] + end[2]) / 2], end], blunt(r), 34, far ? 4 : 6);
      if (!far) for (let j = 0; j < 3; j++) { const t = .42 + .19 * j, b = a + 1.9 * j + dice(i + j), e = .11 + .07 * dice(i * 3 + j), p: V3 = [at[0] + (end[0] - at[0]) * t, at[1] + (end[1] - at[1]) * t, at[2] + (end[2] - at[2]) * t]; tube([p, [p[0] + cos(b) * e * .55, p[1] + e * .35, p[2] + sin(b) * e * .55], [p[0] + cos(b) * e * .72, p[1] + e * 1.05, p[2] + sin(b) * e * .72]], blunt(.027), 34, 5); }
    }
  },
});

/** A great fan: leaves of fine ribs that stand across the stream, scalloped at the edge, one before the other. */
const fan = (): Form => laid(() => {
  const leaf = (at: V3, R: number, lean: number, yaw: number, bowl: number, p: number, near: readonly [number, number], far: readonly [number, number]): Patch => ({
    w: 2.1 * R, h: R, near, far, both: true, ao: (_q, _n, _u, v) => .5 + .5 * soft(.02, .35, v),
    at: (u, v) => { const a = (u - .5) * 2.75, rim = R * (1 - .26 * abs(u * 2 - 1) ** 3) * (1 + .030 * sin(a * 13 + p) + .055 * sin(a * 5 + p * 2)), r = rim * (.03 + .97 * v), x = sin(a + lean) * r, y = cos(a + lean) * r, z = bowl * r * r / R + .022 * R * sin(a * 9 + p) * v * v; return [at[0] + x * cos(yaw) + z * sin(yaw), at[1] + y, at[2] - x * sin(yaw) + z * cos(yaw)]; },
  });
  return [stalk([0, -.10, 0], [0, .12, 0], (t) => .13 * (1 - t) ** 2 + .022, [9, 4], [5, 2]),
    leaf([0, .02, 0], .97, .06, .0, .10, 0, [26, 9], [13, 4]), leaf([-.10, .0, .10], .70, -.42, .42, .14, 2.1, [22, 8], [11, 4]), leaf([.12, .0, .13], .60, .46, -.36, .16, 4.4, [20, 7], [10, 3]), leaf([.02, .0, -.13], .52, -.12, .15, -.16, 5.2, [18, 6], [9, 3])];
}, `${CLEAN}void paint(Spot s,inout Coat o){if(s.part>.5){float h;o.c=clean(s,8.,h)*.55;o.high=h;return;}float g=grain(s.p*6.),f=grain(s.p*30.),r=s.t,n=r<.30?12.:r<.58?24.:48.,rib=abs(fract(s.c*n+.10*(g-.5))-.5)*2.,line=smoothstep(.42,.86,rib),ring=.5+.5*sin(r*46.+4.*g);
  vec3 c=mix(ink(150.,146.,150.),ink(236.,232.,228.),line*.62+ring*.12+f*.26);c=mix(c,ink(253.,249.,243.),smoothstep(.72,1.,r)*.60);c*=mix(.58,1.,smoothstep(.0,.35,r));o.c=c;o.high=.005*line;o.thin=.26*smoothstep(.10,.4,r);}`);

/** Soft leather coral: smooth stalks and wide caps, laid in folds like a cloth that has been let fall. */
const leather = (): Form => laid(() => {
  const fold = (n: number, p: number) => (a: number, k: number) => .20 * k ** 3 * sin(a * n + p + .7 * sin(a * 2 + p)) - .30 * k * k * k, cap = (x: number, y: number, z: number, r: number, n: number, p: number, near: readonly [number, number], far: readonly [number, number]) => shelf([x, y, z], r, [.05 * sin(p), .06 * cos(p)], .12, p, near, far, fold(n, p));
  return [stalk([0, -.12, 0], [0, .80, 0], (t) => .16 * (1 - t) ** 2 + .095 + .05 * t ** 4, [16, 8], [8, 3]), stalk([-.06, -.10, -.04], [-.36, .46, -.16], (t) => .085 - .020 * t + .03 * t ** 4, [11, 5], [6, 2]), stalk([.07, -.10, .02], [.37, .36, .15], (t) => .080 - .020 * t + .03 * t ** 4, [11, 5], [6, 2]),
    cap(0, .84, 0, .50, 7, 0, [56, 12], [36, 7]), cap(-.36, .49, -.16, .28, 5, 2, [36, 9], [22, 5]), cap(.37, .39, .15, .25, 5, 4, [36, 9], [22, 5])];
}, `${CLEAN}void paint(Spot s,inout Coat o){float h;vec3 c=clean(s,5.,h);if(s.part>.5){o.c=c*.92*mix(.62,1.,s.ao);o.high=.5*h;return;}float up=smoothstep(.47,.56,s.t),k=s.t<.5?s.t/.46:(1.-s.t)/.44;c*=mix(.72,1.03,up);vec3 q=plates(s.p*46.,.7);c=mix(c,ink(253.,249.,242.),smoothstep(.26,.06,q.y)*up*.60);c=mix(c,ink(252.,247.,240.),smoothstep(.86,1.,k)*.5);o.c=c;o.high=.4*h+.004*up*(1.-q.y);o.thin=.16;}`);

/** A slender tower of the drop-off, with small shelves on its sheltered side. */
const needle = (): Form => {
  const line: V3[] = [[.03, -.06, 0], [-.015, .18, 0], [.02, .40, 0], [-.01, .62, 0], [.022, .82, 0], [.012, .985, 0]], R = [.155, .110, .088, .070, .050, .018], parts: Field[] = [];
  for (let i = 0; i < 5; i++) parts.push(limb(line[i], line[i + 1], R[i], R[i + 1]));
  parts.push(limb([-.16, -.06, .05], [-.10, .30, .03], .080, .030), limb([.17, -.06, .02], [.115, .46, .02], .070, .022));
  for (let i = 0; i < 9; i++) { const y = .16 + .085 * i, a = i * 2.2, r = .105 - .06 * y; parts.push(egg(cos(a) * r, y, abs(sin(a)) * r, .066 - .028 * y, .012, .062 - .026 * y, .12 * cos(a))); }
  const body = all(.022, parts), field: Field = (x, y, z) => body(x, y, z) + .006 * sin(y * 46 + 3 * sin(x * 21)) * (1 - y * .6) + .004 * sin(atan2(z, x) * 7 + y * 9);
  return {
    box: [-.30, .30, -.10, 1.02, .24], field, fine: 58, least: 28, blades: [],
    skin: `${CLEAN}void paint(Spot s,inout Coat o){float h;vec3 c=clean(s,9.,h);float layer=.5+.5*sin(s.p.y*88.+5.*grain(s.p*6.)),up=smoothstep(.2,.8,s.n.y);c*=.60+.16*layer;c=mix(c,ink(236.,236.,236.),up*.7);c*=mix(.62,1.12,smoothstep(.0,1.,s.p.y));o.c=c;o.high=h+.004*layer;}`,
    more: (tube, detail) => { const far = detail < .5; for (let i = 0; i < (far ? 4 : 11); i++) { const y = .20 + .07 * i, a = i * 2.2, r = .10 - .05 * y; fingers(tube, [cos(a) * r, y + .01, sin(a) * r], [cos(a) * .7, .6, sin(a) * .7], .040, .0042, far ? 3 : 5, i, far ? 3 : 4); } },
  };
};

/** One bay of the great wall: buttresses side by side, ledges between them, and its head lost in the light. */
const wall = (): Form => {
  const parts: Field[] = []; for (let i = 0; i < 8; i++) { const x = -.56 + .16 * i, h = .54 + .17 * dice(i + 2), r = .10 + .045 * dice(i + 5), z = .03 + .05 * dice(i + 11); parts.push(limb([x, -.08, z], [x + .03 * (dice(i) - .5), h, z * .5], r * 1.25, r * .62)); }
  for (let i = 0; i < 12; i++) parts.push(egg(-.55 + 1.1 * dice(i + 30), .08 + .046 * i, .12 + .02 * dice(i), .12 + .07 * dice(i + 50), .014, .070 + .03 * dice(i + 60), .10 * (dice(i + 70) - .5)));
  const body = all(.035, parts), field: Field = (x, y, z) => body(x, y, z) + .007 * sin(y * 40 + 4 * sin(x * 9)) + .006 * sin(x * 47 + y * 6) * sin(z * 30);
  return {
    box: [-.74, .76, -.10, .80, .27], field, fine: 36, least: 18, blades: [],
    skin: `${CLEAN}void paint(Spot s,inout Coat o){float h;vec3 c=clean(s,8.,h);float layer=.5+.5*sin(s.p.y*74.+6.*grain(s.p*5.)),up=smoothstep(.2,.8,s.n.y),run=grain(vec3(s.p.x*16.,s.p.y*3.,s.p.z*16.));c*=.52+.12*layer+.22*run;c=mix(c,ink(236.,236.,236.),up*.62);c*=mix(.60,1.15,smoothstep(.0,.75,s.p.y));o.c=c;o.high=h+.004*layer;}`,
    more: (tube, detail) => { const far = detail < .5; for (let i = 0; i < 12; i++) for (const m of [1, -1]) { const x = -.55 + 1.1 * dice(i + 30), y = .08 + .046 * i; fingers(tube, [x, y + .008, m * (.15 + .03 * dice(i + 3))], [.1, .7, m * .6], .034, .0034, far ? 2 : 5, i, far ? 3 : 4); } },
  };
};

/** A column of the kelp cathedral: old stems that have wound round each other, a wide foot, and a crown that opens like a vault, all its leaves hanging. */
const pillar = (): Form => {
  const wood: Field[] = [], ropes = 4, on = (i: number, t: number): V3 => { const a = i * TAU / ropes + t * 4.2 + .4, r = .030 + .020 * (1 - t) ** 2 + .035 * max(0, t - .62) / .38; return [cos(a) * r, t * .80, sin(a) * r]; };
  for (let i = 0; i < ropes; i++) for (let k = 0; k < 8; k++) { const r = (t: number) => .030 - .010 * t; wood.push(limb(on(i, k / 8), on(i, (k + 1) / 8), r(k / 8), r((k + 1) / 8))); }
  // Its roots hold the rock like a hand.
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + .2; wood.push(limb([cos(a) * .02, .085, abs(sin(a)) * .02], [cos(a) * .135, -.02, abs(sin(a)) * .135], .026, .009)); }
  const BOUGHS = Array.from({ length: 5 }, (_, i): V3 => { const a = i * Math.PI / 4; return [cos(a) * .27, .90 + .02 * dice(i), sin(a) * .27]; });
  for (const [x, y, z] of BOUGHS) wood.push(limb([x * .15, .74, z * .15], [x * .50, .865, z * .50], .022, .015), limb([x * .50, .865, z * .50], [x, y, z], .015, .008));
  const body = all(.018, wood), field: Field = (x, y, z) => body(x, y, z) + .002 * sin(y * 90 + x * 40);
  return {
    box: [-.34, .34, -.05, .98, .32], field, fine: 66, least: 28, blades: [],
    skin: `void paint(Spot s,inout Coat o){float g=grain(vec3(s.p.x*20.,s.p.y*7.,s.p.z*20.)),f=grain(s.p*40.);vec3 c=mix(ink(112.,106.,106.),ink(222.,214.,206.),smoothstep(.25,.75,g*.65+f*.35));c*=mix(.70,1.08,smoothstep(.0,.8,s.p.y));o.c=c;o.high=.005*g;}`,
    more: (tube, detail) => {
      const far = detail < .5, leaf = (p: V3, a: number, l: number, w: number, drop: number) => tube([p, [p[0] + cos(a) * l * .38, p[1] + l * .06, p[2] + sin(a) * l * .38], [p[0] + cos(a) * l * .66, p[1] - l * drop * .35, p[2] + sin(a) * l * .66], [p[0] + cos(a) * l * .80, p[1] - l * drop, p[2] + sin(a) * l * .80]], (t) => w * (.25 + 1.5 * sin(Math.PI * min(1, .12 + .86 * t))) * (t > .98 ? .05 : 1), 33, 3);
      // Garlands along the boughs, and a few up the column.
      const n = far ? 5 : 11; for (let b = 0; b < 8; b++) { const a = b * Math.PI / 4, x = cos(a), z = sin(a); for (let i = 0; i < n; i++) { const t = (i + .5) / n, r = .04 + .27 * t, y = .78 + .13 * sqrt(t) - .02 * t; leaf([x * r, y, z * r], a + (i % 2 ? 1.25 : -1.25) + .3 * dice(i + b), .11 + .07 * dice(i * 3 + b), far ? .0125 : .0095, .75 + .6 * dice(i + b * 5)); } }
      for (let i = 0; i < (far ? 6 : 18); i++) { const t = .16 + .62 * dice(i + 90), a = i * 2.4; leaf([cos(a) * .045, t, sin(a) * .045], a, .10 + .06 * dice(i), far ? .012 : .009, .35 + .5 * dice(i + 8)); }
    },
  };
};

export const CORAL_PROPS: Record<string, () => Form> = { 'coral-arch': arch, 'coral-terrace': terrace, 'coral-bush': bush, 'coral-fan': fan, 'coral-leather': leather, 'coral-needle': needle, 'coral-wall': wall, 'coral-pillar': pillar };
