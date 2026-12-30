// The moon garden of Lullaby: a crescent of pale stone that stands on the sea floor and is wide enough to swim through, lantern trees whose branches
// hang down like the mobile over a cradle, a great shell with a light left on in its door, small bells to go to sleep by, and round sleeping stones.
// y is up, the foot stands at 0, about one unit tall. Part 4, and paint that is almost wholly thin, burns in the colour of the lamps (ocean/vista.ts).
import type { V3 } from '../math';
import { type Field, type Form, carve, egg, limb, melt } from './sculpt';

const TAU = Math.PI * 2, { sin, cos, abs, max, min, hypot, atan2 } = Math;
const dice = (n: number) => { const s = sin(n * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
/** Many round things melted into one: only those close by are asked. */
const all = (k: number, list: Field[]): Field => (x, y, z) => { let d = 9; for (const f of list) { const e = f(x, y, z); if (e < d + k) d = melt(d, e, k); } return d; };

/** The crescent: a great round with a smaller one taken out of it, open to the upper left. Its middle is at HOLE, so high and so wide. */
export const MOON = { x: 0, y: .47, r: .47, hole: { x: -.105, y: .555, r: .365 } } as const;
const PALE = `vec3 pale(Spot s,out float high){float g=grain(s.p*8.),f=grain(s.p*27.);vec3 k=plates(s.p*5.5+.7*g,.9);float pit=smoothstep(.34,.10,k.y)*step(.45,k.z),lip=smoothstep(.30,.40,k.y)*smoothstep(.52,.40,k.y)*step(.45,k.z);
  vec3 c=mix(ink(176.,178.,202.),ink(246.,238.,232.),smoothstep(.25,.75,g*.7+f*.3));c*=1.-.26*pit;c+=.05*lip;high=.010*g+.003*f-.016*pit+.008*lip;return c;}`;
const moon = (): Form => {
  const { x: X, y: Y, r: R, hole: H } = MOON;
  const field: Field = (x, y, z) => {
    const d = max(hypot(x - X, y - Y) - R, H.r - hypot(x - H.x, y - H.y)), t = .060, a = max(0, d + t), body = hypot(a, z * .80) - t + min(0, max(d + t, abs(z) - .05));
    return melt(body * .92, egg(.09, -.01, 0, .34, .10, .16)(x, y, z), .06) + .003 * sin(x * 17 + z * 9) * sin(y * 15 + x * 5);
  };
  return {
    box: [-.50, .52, -.10, .97, .20], field, fine: 66, least: 26, blades: [],
    // Moss and small corals have moved in at its foot; the inside of the bow holds a little of the light.
    skin: `${PALE}void paint(Spot s,inout Coat o){float h;vec3 c=pale(s,h);float g=grain(s.p*13.+3.),foot=smoothstep(.34,.02,s.p.y+.22*(g-.5)),up=smoothstep(.1,.7,s.n.y);
      c=mix(c,mix(ink(86.,124.,136.),ink(150.,190.,180.),g),foot*(.35+.5*up));c=mix(c,ink(214.,170.,196.),foot*smoothstep(.52,.80,grain(s.p*31.+6.))*.45);c*=.93+.14*grain(s.p*71.);
      vec2 a=s.p.xy-vec2(${H.x.toFixed(3)},${H.y.toFixed(3)});float in_=smoothstep(.45,.95,-dot(normalize(a+1e-4),s.n.xy))*smoothstep(.055,.0,abs(length(a)-${H.r.toFixed(3)})-.01);o.c=c;o.high=h;o.thin=.74*in_*(1.-foot);}`,
    // From its upper horn hangs one star on a thread.
    more: (tube, detail) => {
      const top: V3 = [.205, .845, 0], n = detail < .3 ? 5 : 9; tube([top, [.206, .78, 0], [.204, .70, 0], [.205, .632, 0]], () => .0016, 21, 3);
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + Math.PI / 2, q = .052; tube([[.205 - cos(a) * .012, .594 - sin(a) * .012, 0], [.205 + cos(a) * q * .35, .594 + sin(a) * q * .35, 0], [.205 + cos(a) * q * .78, .594 + sin(a) * q * .78, 0], [.205 + cos(a) * q, .594 + sin(a) * q, 0]], (t) => .0225 * (1 - t) ** .75 + .0012, 4, n); }
    },
  };
};

/** Where the boughs of a lantern tree end, and how wide its clouds of small blossoms are there. */
const BOUGHS: [V3, number][] = [[[-.30, .70, .06], .145], [[-.13, .84, .12], .165], [[.09, .90, .05], .175], [[.29, .77, .10], .150], [[.40, .62, .03], .110], [[-.42, .57, .02], .095], [[.03, .73, .24], .140]];
const tree = (): Form => {
  const wood: Field[] = [limb([.02, -.04, 0], [-.035, .16, 0], .075, .046), limb([-.035, .16, 0], [.025, .34, .0], .047, .038), limb([.025, .34, 0], [-.005, .47, 0], .038, .031), limb([.05, -.05, .02], [.15, -.02, .09], .05, .012), limb([.0, -.05, .02], [-.13, -.02, .07], .05, .012)];
  BOUGHS.forEach(([[x, y, z]], i) => { const from: V3 = [i % 2 ? .01 : .0, .36 + .02 * i, 0], mid: V3 = [x * .52, .36 + (y - .36) * .40, z * .5]; wood.push(limb(from, mid, .026, .019), limb(mid, [x * .94, y - .05, z], .019, .010)); });
  const trunk = all(.05, wood), clouds = BOUGHS.flatMap(([[x, y, z], r], i) => [egg(x, y, z, r * 1.18, r * .52, r * .95, (dice(i) - .5) * .4), ...[0, 1, 2, 3, 4].map((j) => { const a = j * 1.257 + i, d = r * (.62 + .22 * dice(i * 5 + j)), q = r * (.40 + .16 * dice(i * 7 + j)); return egg(x + cos(a) * d * 1.15, y + r * (.10 + .26 * dice(i * 3 + j)), z + sin(a) * d * .85, q * 1.12, q * .80, q); })]);
  const crown = all(.035, clouds);
  const field: Field = (x, y, z) => { let c = crown(x, y, z); if (c < .05) c += .006 * sin(x * 41 + z * 23) * sin(y * 47 + x * 13) * sin(z * 43 + y * 9); return melt(trunk(x, y, z) + .004 * sin(atan2(z, x) * 6 + y * 40), c * .8, .012); };
  return {
    box: [-.58, .58, -.08, 1.04, .42], field, fine: 44, least: 19, blades: [],
    skin: `void paint(Spot s,inout Coat o){float g=grain(s.p*14.),f=grain(s.p*38.),crown_=smoothstep(.44,.52,s.p.y+.30*length(s.p.xz)-.07*abs(s.n.y));vec3 k=plates(s.p*26.,.9);
      vec3 bark=mix(ink(86.,84.,122.),ink(196.,178.,204.),smoothstep(.3,.75,grain(vec3(s.p.x*9.,s.p.y*3.,s.p.z*9.))*.6+f*.4));bark=mix(bark,ink(112.,160.,160.),smoothstep(.55,.75,g)*smoothstep(.35,.0,s.p.y)*.7);
      vec3 rose=mix(ink(214.,170.,208.),ink(250.,234.,244.),smoothstep(.15,.85,g*.5+.5*smoothstep(.55,.95,s.p.y)));rose=mix(rose,ink(206.,196.,244.),smoothstep(.55,.75,grain(s.p*4.+8.))*.6);rose=mix(rose,ink(255.,240.,240.),smoothstep(.30,.08,k.y)*.55);rose*=.80+.35*f;
      o.c=mix(bark,rose,crown_);o.high=mix(.012*f,.016*g+.012*(1.-k.y),crown_);o.thin=.30*crown_;}`,
    // The threads of the mobile: each has a small lamp at its end, and some a second one half way.
    more: (tube, detail) => {
      const far = detail < .3; let n = 0;
      BOUGHS.forEach(([[x, y, z], r], i) => { for (const m of z > .04 ? [1, -1] : [1]) for (let j = 0; j < (far ? 2 : 4); j++) {
        const a = j * 2.4 + i * 1.3, d = r * (.35 + .75 * dice(n + 2)), X = x + cos(a) * d * 1.1, Z = z * m + sin(a) * d, l = .12 + .22 * dice(n * 3 + 1), top = y - r * .30, end = max(.12, top - l), bead = .0115 + .0075 * dice(n + 31); n++;
        tube([[X, top, Z], [X + .004, (top + end) / 2, Z], [X, end, Z]], () => .0012, 21, 3);
        const lamp = (cy: number, q: number) => tube([1, .80, .35, -.35, -.80, -1].map((v) => [X, cy + v * q * 1.15, Z] as V3), (t) => q * max(.06, sin(Math.PI * t)) ** .75, 4, far ? 4 : 6);
        lamp(end, bead); if (!far && j % 2 === 0) lamp((top + end) / 2, bead * .55);
      } });
    },
  };
};

/** The great shell: it grew one room after the other and has been lying here ever since. Someone left the light on. */
const shell = (): Form => {
  const C: V3 = [-.05, .43, 0], turns = 2.15, n = 54, at = (t: number) => { const a = -1.15 - (1 - t) * turns * TAU, k = Math.exp(-(1 - t) * turns * 1.10); return { x: C[0] + cos(a) * .33 * k, y: C[1] + sin(a) * .33 * k, r: .215 * k, a }; };
  const rooms = Array.from({ length: n }, (_, i) => at(i / (n - 1))), end = at(1), dir: V3 = [-sin(end.a), cos(end.a), 0];
  // The mouth opens where the last room ends, to the right and a little up.
  const mouth = [end.x + dir[0] * .02, end.y + dir[1] * .02, 0], out: V3 = [mouth[0] + dir[0] * .17, mouth[1] + dir[1] * .17, 0];
  const field: Field = (x, y, z) => {
    let d = 9; for (let i = 0; i < n; i++) { const q = rooms[i], X = x - q.x, Y = y - q.y, e = hypot(X, Y, z * (1.05 + .25 * (1 - i / n))) - q.r; if (e < d + .012) d = melt(d, e, .012); }
    d = melt(d, limb([end.x, end.y, 0], out, .213, .262)(x, y, z), .03);
    const hollow = limb([mouth[0] - dir[0] * .05, mouth[1] - dir[1] * .05, 0], [out[0] + dir[0] * .30, out[1] + dir[1] * .30, 0], .165, .270)(x, y, z);
    return carve(d, -hollow, .022);
  };
  return {
    box: [-.52, .68, -.12, .92, .30], field, fine: 40, least: 14, blades: [],
    skin: `void paint(Spot s,inout Coat o){vec2 q=s.p.xy-vec2(${C[0].toFixed(3)},${C[1].toFixed(3)});float l=log(max(.02,length(q))/.33)/${(1.1 / TAU).toFixed(4)},a=atan(q.y,q.x),w=a-l,g=grain(s.p*12.),f=grain(s.p*34.),old=smoothstep(.10,.30,length(q));
      float band=sin(a*13.+3.4*log(max(.02,length(q)))+3.4*(g-.5)),stripe=smoothstep(-.05,.55,band)*smoothstep(.03,.16,s.p.y+.35*length(q)-.05);
      vec3 c=mix(ink(252.,240.,232.),ink(222.,178.,200.),smoothstep(.2,.8,g));c=mix(c,mix(ink(176.,136.,190.),ink(212.,150.,176.),f),stripe*(.42+.38*g)*smoothstep(-.6,.5,s.p.y-.3+.5*(g-.5)));c=mix(c,ink(150.,112.,170.),smoothstep(.12,.0,length(q))*.6);c*=.86+.22*f;
      vec2 m=s.p.xy-vec2(${mouth[0].toFixed(3)},${mouth[1].toFixed(3)});float in_=smoothstep(.0,.05,dot(m,vec2(${dir[0].toFixed(3)},${dir[1].toFixed(3)}))+.06)*smoothstep(.25,-.15,dot(s.n,normalize(vec3(m,s.p.z)+1e-4)));
      c=mix(c,mix(ink(255.,226.,214.),ink(214.,206.,246.),g),in_);c=mix(c,mix(ink(92.,132.,140.),ink(150.,184.,176.),g),smoothstep(.12,.0,s.p.y+.1*(f-.5))*.8);
      o.c=c;o.high=.006*band*(1.-in_)+.004*f;o.thin=.80*in_*in_;}`,
    // The lamp in the door, round as a pearl.
    more: (tube, detail) => { const q = .105, x = mouth[0] + dir[0] * .055, y = mouth[1] + dir[1] * .055 - .03; tube([1, .92, .70, .36, 0, -.36, -.70, -.92, -1].map((v) => [x, y + v * q, 0] as V3), (t) => q * [.02, .39, .71, .93, 1, .93, .71, .39, .02][Math.round(t * 8)], 4, detail < .3 ? 6 : 12); },
  };
};

/** Night bells: a small bow of stalks, and from every one hangs a row of lit cups, the largest first. */
const bells = (): Form => ({
  box: [-.13, .13, -.05, .07, .13], field: all(.05, [egg(0, 0, 0, .10, .045, .10), egg(.05, .01, .05, .06, .04, .06)]), fine: 24, least: 9, blades: [],
  skin: `void paint(Spot s,inout Coat o){float g=grain(s.p*16.);o.c=mix(ink(70.,98.,120.),ink(164.,196.,196.),g);o.high=.010*g;}`,
  more: (tube, detail) => {
    const far = detail < .3, n = far ? 3 : 5, sides = far ? 4 : 7;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + dice(i) * .5, high = .55 + .42 * dice(i + 3), out = .22 + .20 * dice(i + 7), x = cos(a), z = sin(a), on = (t: number): V3 => [x * (.04 + out * t ** 1.7), high * sin(min(1, t * 1.12) * Math.PI * .58) / .97, z * (.04 + out * t ** 1.7)], line: V3[] = [];
      for (let k = 0; k <= (far ? 4 : 7); k++) line.push(on(k / (far ? 4 : 7)));
      tube(line, (t) => .0085 - .0055 * t, 33, 3);
      for (let j = 0; j < (far ? 2 : 4); j++) { const e = on(.58 + j * (far ? .3 : .135)), long = (.085 - .012 * j) * (.85 + .3 * dice(i + j)); tube([0, .12, .34, .62, .86, 1, .90].map((q) => [e[0], e[1] - .008 - q * long, e[2]] as V3), (t) => long * .50 * [.10, .56, .84, .90, .96, 1.22, .0][Math.round(t * 6)], 4, sides); }
    }
    // Two long leaves that lie open on the ground.
    for (let i = 0; i < (far ? 2 : 4); i++) { const a = i * 1.9 + .7, x = cos(a), z = sin(a); tube([[0, 0, 0], [x * .10, .16, z * .10], [x * .24, .24, z * .24], [x * .40, .20, z * .40]], (t) => .004 + .042 * sin(Math.PI * min(1, t * .95 + .05)), 33, 3); }
  },
});

/** Sleeping stones: round and close together, with a cap of soft moss. */
const stones = (): Form => {
  const f = all(.05, [egg(-.16, .19, 0, .36, .27, .30, .08), egg(.24, .12, .10, .24, .19, .22, -.1), egg(.05, .36, .03, .22, .17, .19, .15), egg(-.36, .05, .12, .16, .11, .15)]), field: Field = (x, y, z) => f(x, y, z) + .008 * sin(x * 13 + z * 9) * sin(y * 11 + x * 5);
  return {
    box: [-.58, .52, -.08, .58, .38], field, fine: 26, least: 8, blades: [],
    skin: `${PALE}void paint(Spot s,inout Coat o){float h;vec3 c=pale(s,h)*.86;float g=grain(s.p*10.+1.),f=grain(s.p*44.),up=smoothstep(.35,.85,s.n.y+.5*(g-.5));c=mix(c,mix(ink(66.,112.,128.),ink(160.,204.,190.),f*.6+g*.4),up*.86);c=mix(c,ink(236.,170.,190.),up*smoothstep(.62,.70,grain(s.p*23.+6.))*.9);o.c=c;o.high=mix(h,.016*f+.010*g,up);}`,
  };
};

/** Sea grass by night: long, fine, silver at the tips, all of it bowing the same way. */
const reeds = (): Form => ({
  box: [-.10, .10, -.05, .04, .10], field: egg(0, -.01, 0, .09, .035, .09), fine: 22, least: 9, blades: [],
  skin: `void paint(Spot s,inout Coat o){float g=grain(s.p*30.);o.c=mix(ink(70.,116.,136.),ink(172.,214.,204.),g);o.high=.006*g;o.thin=.38;}`,
  more: (tube, detail) => {
    const far = detail < .3, n = far ? 10 : 24, steps = far ? 2 : 4;
    for (let i = 0; i < n; i++) {
      const a = i * 2.4, r = .02 + .30 * Math.sqrt((i + .5) / n), l = (.50 + .50 * dice(i)) * (1 - r * .4), lean = .12 + .30 * dice(i + 9), b = a + (dice(i + 4) - .5) * 1.4, line: V3[] = [];
      for (let k = 0; k <= steps; k++) { const t = k / steps; line.push([cos(a) * r + cos(b) * lean * t * t, l * (t - .16 * lean * t * t), sin(a) * r + sin(b) * lean * t * t]); }
      tube(line, (t) => .0165 * (1 - .85 * t * t), 33, 3);
    }
  },
});

export const MOON_PROPS: Record<string, () => Form> = { 'moon-gate': moon, 'lantern-tree': tree, 'great-shell': shell, 'night-bells': bells, 'sleep-stones': stones, 'moon-reeds': reeds };
