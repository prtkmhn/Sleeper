// What stands on the floor of the kelp forest: boulders grown over with life, the roots of the kelp, urchins, anemones.
import { type V3 } from '../math';
import { type Field, type Form, carve, egg, limb, melt } from './sculpt';

const { sin, cos, PI, hypot, abs, max } = Math;
const lot = (seed: number) => { let n = seed; return () => { n = sin(n * 127.1 + 3.7) * 43758.5453; n -= Math.floor(n); return n; }; };
/** A cut through a stone: everything beyond a plane is gone. That gives it faces and edges. */
const cut = (nx: number, ny: number, nz: number, d: number): Field => { const l = hypot(nx, ny, nz); return (x, y, z) => (x * nx + y * ny + z * nz) / l - d; };
const lumps = (x: number, y: number, z: number, f: number) => sin(x * f + 1.3 * sin(z * f * .7)) * sin(y * f * 1.13 + 2 * sin(x * f * .5)) * cos(z * f * .9 + y * f * .4);

/** Stone, grown over: pink crusts below, brown and olive turf on top, sponges in between. */
const STONE = `void paint(Spot s,inout Coat o){
  vec3 p=s.p; float g=grain(p*11.),r=ridge(p*4.2),w=grain(p*2.6+7.),v=grain(p*5.1+21.),up=s.n.y;
  vec3 c=mix(ink(58.,54.,48.),ink(128.,118.,98.),g*.9+r*.25); float high=.022*g+.012*r;
  // Pink crusts of chalk, with a paler rim.
  vec3 q=plates(p*4.6+grain(p*7.)*1.2,.95); float crust=smoothstep(.40,.52,w+.12*(q.z-.5)-.10*max(0.,up)); vec3 pink=mix(ink(150.,82.,104.),ink(206.,142.,150.),q.z*.6+g*.4);
  pink=mix(pink,ink(226.,186.,184.),smoothstep(.10,.02,q.x)*.6); c=mix(c,pink,crust*.9); high+=.010*crust*smoothstep(0.,.12,q.x);
  // Turf where the light falls.
  float turf=smoothstep(.12,.62,up+.9*(v-.5)); vec3 moss=mix(ink(70.,62.,24.),ink(142.,122.,48.),grain(p*32.)); moss=mix(moss,ink(128.,52.,40.),smoothstep(.52,.64,grain(p*6.+40.)));
  c=mix(c,moss*(.55+.7*grain(p*60.)),turf*.92); high+=turf*.030*grain(p*46.);
  // Sponges: orange and yellow cushions with small holes.
  vec3 k=plates(p*3.1+13.,.8); float pad=smoothstep(.10,.26,k.x-.30*grain(p*9.))*step(.70,k.z)*(1.-turf*.8),hole=smoothstep(.05,.018,length(fract(p.xy*26.+p.z*9.)-.5)*.1);
  c=mix(c,mix(k.z>.86?ink(238.,170.,40.):ink(230.,96.,34.),ink(255.,190.,120.),g*.35)*(1.-.6*hole),pad); high+=pad*(.03-.014*hole);
  // White barnacles.
  vec3 b=plates(p*17.,.7); float shell=step(.90,b.z)*smoothstep(.30,.18,b.y)*(1.-turf); c=mix(c,ink(214.,206.,190.)*(b.y<.08?.3:1.),shell*.85); high+=shell*.014*smoothstep(.02,.14,b.y);
  o.c=c*(.55+.6*r)*(.72+.28*s.ao); o.high=high;
}`;

const boulder = (): Form => {
  const a = egg(0, .34, 0, .50, .46, .44, .15), b = egg(-.24, .16, .12, .30, .28, .30), c = egg(.24, .20, -.05, .28, .28, .30, .3);
  const faces = [cut(.7, .55, .3, .53), cut(-.55, .75, .35, .56), cut(.1, .9, -.5, .62), cut(-.8, .1, .6, .46), cut(.5, .15, .85, .44), cut(.95, -.1, .2, .47)];
  const field: Field = (x, y, z) => { let d = melt(melt(a(x, y, z), b(x, y, z), .10), c(x, y, z), .10); for (const f of faces) d = carve(d, f(x, y, z), .05); return d + .022 * lumps(x, y, z, 11) + .010 * lumps(z + 2, x, y, 23); };
  return { box: [-.60, .60, -.15, .86, .52], field, fine: 41, least: 8, blades: [], skin: STONE };
};
/** Broken blocks, leaning on one another, with dark gaps where things hide. */
const ledge = (): Form => {
  const block = (x: number, y: number, z: number, rx: number, ry: number, rz: number, turn: number): Field => {
    const c = cos(turn), s = sin(turn);
    return (X, Y, Z) => { const u = (X - x) * c + (Y - y) * s, v = (Y - y) * c - (X - x) * s, a = abs(u) - rx, b = abs(v) - ry, d = abs(Z - z) - rz; return hypot(max(a, 0), max(b, 0), max(d, 0)) + Math.min(0, max(a, b, d)) - .06; };
  };
  const all = [block(-.22, .10, .06, .22, .13, .20, .22), block(.24, .08, .10, .17, .11, .18, -.30), block(.02, .33, 0, .27, .075, .22, -.13), block(-.13, .50, 0, .13, .05, .13, .28)];
  const field: Field = (x, y, z) => { let d = 9; for (const f of all) d = melt(d, f(x, y, z), .045); return d + .020 * lumps(x, y, z, 13) + .009 * lumps(z, x, y + 1, 27); };
  return { box: [-.60, .60, -.15, .70, .40], field, fine: 42, least: 9, blades: [], skin: STONE };
};

/** Loose stones, worn round. */
const stones = (): Form => {
  const all = [egg(-.05, .05, 0, .17, .10, .15, .1), egg(.27, .04, .12, .12, .08, .10, -.2), egg(-.33, .03, .14, .11, .07, .12), egg(.10, .03, .31, .09, .06, .08), egg(-.14, .02, .33, .07, .05, .07), egg(.44, .02, .02, .06, .05, .07)];
  const field: Field = (x, y, z) => { let d = 9; for (const f of all) d = Math.min(d, f(x, y, z)); return d + .010 * lumps(x, y, z, 17) + .005 * lumps(z, x, y, 34); };
  return { box: [-.50, .54, -.04, .20, .46], field, fine: 42, least: 13, blades: [], skin: STONE };
};

/** The roots of the kelp: a cone of ropes gripping the rock, and the first piece of the stems that rise from it. */
const holdfast = (): Form => {
  const cone = limb([0, -.02, 0], [.02, .44, 0], .36, .09);
  const field: Field = (x, y, z) => { const a = Math.atan2(z, x), h = y * 13, w = Math.min(1, hypot(x, z) * 5); return cone(x, y, z) + .030 * w * sin(a * 7 + h) * sin(a * 7 - h) + .012 * lumps(x, y, z, 24); };
  return {
    box: [-.46, .46, -.15, .56, .44], field, fine: 40, least: 9, blades: [],
    more: (tube, detail) => {
      const r = lot(.37), close = detail > .15, many = close ? 17 : 6;
      for (let i = 0; i < many; i++) {
        const a = i / many * 2 * PI + r() * .4, b = a + (r() - .5) * 1.1, c = b + (r() - .5) * .9, top = .16 + .22 * r(), out = .13 + (.44 - top) * .62, to = .46 + .16 * r();
        tube([[cos(a) * out, top, sin(a) * out], [cos(b) * (out + .13), top * .55, sin(b) * (out + .13)], [cos(c) * to, -.05, sin(c) * to]], (t) => .034 - .014 * t, 0, close ? 4 : 3);
      }
      for (const [x, z, lx, lz] of [[.02, .07, .02, .02], [.09, -.03, .10, -.05], [-.06, -.04, -.08, -.03]]) tube([[x, .44, z], [x + lx * .4, .62, z + lz * .4], [x + lx, .95, z + lz]], () => .022, 0, close ? 5 : 3);
    },
    skin: `void paint(Spot s,inout Coat o){
  vec3 p=s.p; float a=atan(p.z,p.x),h=p.y*13.,g=grain(p*15.),w=2.2*(grain(p*6.)-.5),rope=.5-.5*sin(a*7.+h+w)*sin(a*7.-h+w),up=smoothstep(.30,.46,p.y);
  vec3 c=mix(ink(82.,52.,26.),ink(190.,138.,66.),rope*.75+g*.3); c=mix(c,ink(150.,118.,44.),up*.6); c=mix(c,ink(168.,92.,110.),smoothstep(.54,.64,grain(p*5.+3.))*.6*(1.-up));
  o.c=c*(.40+.70*rope)*(.6+.4*s.ao); o.high=.030*rope+.008*g;
}`,
  };
};

/** Purple urchins sitting close together: x, height, z (the flesh is mirrored, so all but the first come in pairs), size. */
const URCHINS: [number, number, number, number][] = [[.02, .10, 0, .125], [-.27, .08, .17, .105], [.26, .09, .20, .115]];
const urchins = (): Form => {
  const balls = URCHINS.map(([x, y, z, r]) => egg(x, y, z, r, r * .74, r)), field: Field = (x, y, z) => { let d = 9; for (const b of balls) d = Math.min(d, b(x, y, z)); return d; };
  return {
    box: [-.40, .40, -.02, .22, .34], field, fine: 44, least: 11, blades: [],
    more: (tube, detail) => {
      const r = lot(.71), close = detail > .15, many = close ? 40 : 14;
      URCHINS.forEach(([x0, y0, z0, R], n) => {
        for (const side of z0 ? [1, -1] : [1]) for (let i = 0; i < many; i++) {
          const y = 1 - (i + .5) / many * 1.25, a = i * 2.39996 + n + side, q = Math.sqrt(max(0, 1 - y * y)), d: V3 = [cos(a) * q + (r() - .5) * .2, y + (r() - .5) * .2, sin(a) * q + (r() - .5) * .2], long = R * (1.7 + .45 * r()), at = (k: number): V3 => [x0 + d[0] * k, y0 + d[1] * k * .85, z0 * side + d[2] * k];
          tube([at(R * .72), at(long)], (t) => (close ? .0095 : .016) * (1 - .8 * t), 0, 3);
        }
      });
    },
    skin: `void paint(Spot s,inout Coat o){ float g=grain(s.p*30.),h=grain(s.p*7.); vec3 c=mix(ink(58.,24.,74.),ink(150.,84.,168.),g*.6+h*.4); c=mix(c,ink(128.,36.,70.),smoothstep(.45,.6,h)*.6); o.c=c; o.high=.02*g; }`,
  };
};

/** White and orange anemones with a crown of fine feathers, among cushions of sponge. */
const ANEMONES: [number, number, number, number, number][] = [[-.05, .62, 0, .13, .05], [-.30, .42, .10, .11, -.10], [.24, .48, .09, .12, .10], [.10, .30, .22, .085, .04]];
const anemones = (): Form => {
  const parts = ANEMONES.map(([x, h, z, r, lean]) => { const stalk = limb([x, -.05, z], [x + lean, h - r * .3, z], r * .80, r * .56), crown = egg(x + lean, h, z, r * 1.25, r * .62, r * 1.25), dip = egg(x + lean, h + r * .55, z, r * .55, r * .35, r * .55); return { stalk, crown, dip, x: x + lean, z, h, r }; });
  const pads = [egg(-.16, .02, .16, .20, .11, .17), egg(.30, .02, -.02, .18, .13, .20), egg(.02, .02, .05, .32, .09, .28)];
  const field: Field = (x, y, z) => {
    let d = 9;
    for (const p of parts) { const a = Math.atan2(z - p.z, x - p.x); d = melt(d, melt(p.stalk(x, y, z), carve(p.crown(x, y, z) + .16 * p.r * sin(a * 7 + p.x * 30), -p.dip(x, y, z), .03), .05), .03); }
    let q = 9; for (const p of pads) q = melt(q, p(x, y, z), .06);
    return melt(d, q + .012 * lumps(x, y, z, 30), .03);
  };
  return {
    box: [-.50, .52, -.12, .76, .42], field, fine: 32, least: 12, blades: [],
    more: (tube, detail) => {
      if (detail < .15) return;
      const r = lot(.13);
      for (const p of parts) for (const side of p.z ? [1, -1] : [1]) for (let i = 0; i < 20; i++) {
        const a = i / 20 * 2 * PI + r() * .2, k = p.r * (i & 1 ? 1.12 : .85), out = k + p.r * (.28 + .25 * r()), up = p.r * (.35 + .45 * r());
        tube([[p.x + cos(a) * k, p.h, (p.z + sin(a) * k) * side], [p.x + cos(a) * out, p.h + up, (p.z + sin(a) * out) * side]], (t) => p.r * .13 * (1 - .55 * t), 0, 3);
      }
    },
    skin: `void paint(Spot s,inout Coat o){
  vec3 p=s.p; float g=grain(p*16.),low=smoothstep(.20,.10,p.y+.06*(g-.5)),who=step(.02,p.x),fine=grain(p*52.);
  vec3 c=mix(mix(ink(238.,228.,208.),ink(255.,250.,238.),g),mix(ink(214.,112.,48.),ink(244.,176.,104.),g),who); c*=.70+.45*smoothstep(.2,.7,p.y); c=mix(c,c*1.15+.03,fine);
  vec3 pad=mix(ink(206.,66.,40.),ink(240.,150.,60.),smoothstep(.4,.6,grain(p*5.)))*(.55+.7*fine); c=mix(c,pad,low);
  o.c=c*(.6+.4*s.ao); o.high=.012*fine; o.thin=.3;
}`,
  };
};

export const KELP_PROPS: Record<string, () => Form> = { 'kelp-boulder': boulder, 'kelp-ledge': ledge, 'kelp-stones': stones, 'kelp-holdfast': holdfast, 'kelp-urchins': urchins, 'kelp-anemones': anemones };
