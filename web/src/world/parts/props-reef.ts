// What grows on a reef of the Indo-Pacific. Each thing stands on its foot at height 0 and reaches a little into the sand;
// it is about 1 high or 1 wide. How big it really is, and where it stands, is up to the place (ride/realms/reef.ts).
import { type V3, add, clamp, norm, scale, smooth } from '../math';
import { dice, grow, lump, type Patch, rough, stem, turned } from './grow';
import { type Field, type Form, egg, melt } from './sculpt';

const { sin, cos, PI, max, min, hypot, sqrt, abs } = Math;
/** `skin` has the painter: GLSL with void paint(Spot s, inout Coat o). */
const grown = (patches: () => Patch[], skin: string): Form => {
  let list: Patch[] | undefined;
  return { box: [-1, 1, -.2, 1.2, 1], field: () => 1, blades: [], fine: 0, skin, build: (detail) => grow(list ??= patches(), detail) };
};
/** Light comes from above, and little of it reaches the foot. */
const standing = (foot = .22) => (p: V3, n: V3) => (.42 + .58 * smooth(-.75, .35, n[1])) * (.35 + .65 * smooth(-.08, foot, p[1]));

// ---- paint

/** Polyps, crusts and the thin green film that covers everything on a reef that is not alive itself. `p` in metres. */
const CRUST = `
float blotch(vec3 p,float n){ return vnoise(p+n)*.60+vnoise(p*2.3+n*1.7)*.28+vnoise(p*6.3+n*.3)*.12; }
// A living crust: soft towards its middle, a pale growing edge, a small step down to the rock.
void crust(inout Coat o,vec3 p,float n,float size,float much,vec3 col,vec3 rim,float dots){
  float f=grain(p*24.+n), m=blotch(p*size,n)+.050*(f-.5)+.040*(vnoise(p*13.+n)-.5), a=smoothstep(much,much+.022,m); if(a<=0.) return;
  float e=1.-smoothstep(much+.012,much+.07,m); a*=.50+.42*smoothstep(.3,.7,vnoise(p*5.+n*2.));
  vec3 c=col*(.70+.62*f);
  if(dots>0.){ vec3 q=plates(p*dots,.8); float d=1.-smoothstep(.10,.26,q.y); c=mix(c,c*.42,d*.8); c=mix(c,rim,(1.-smoothstep(.0,.10,q.x))*.28); o.high-=.0011*d*a; }
  c=mix(c,rim*(.8+.4*f),e*.40);
  o.c=mix(o.c,c,a); o.high+=a*(.0034+.0016*e+.0012*f);
}
void stone(vec3 p,vec3 n,float ao,inout Coat o){
  float g=grain(p*2.6), f=grain(p*13.+4.), r=ridge(p*1.9+7.);
  vec3 c=mix(ink(100.,90.,72.),ink(188.,172.,140.),smoothstep(.25,.75,g*.6+f*.4));
  float turf=smoothstep(.40,.60,grain(p*1.15+9.)+.13*n.y);
  c=mix(c,mix(ink(84.,82.,46.),ink(152.,138.,82.),f),turf*.66);
  float hole=smoothstep(.60,.72,vnoise(p*9.+2.))*smoothstep(.45,.6,vnoise(p*2.1+5.));
  c*=1.-.62*hole; o.c=c; o.high=.0075*g+.0042*f+.0055*r-.0085*hole;
}
/** All the colours of an old rock. \`warm\` shifts which crusts there are. */
void grownOver(vec3 p,vec3 n,float ao,float warm,inout Coat o){
  stone(p,n,ao,o);
  // Crusts are small and many, their edges frayed, and a brown film ties them together.
  vec3 q=p*1.55+.10*vec3(vnoise(p*9.),vnoise(p*9.+5.),vnoise(p*9.+11.));
  crust(o,q,11.,1.0,.560,ink(150.,108.,108.),ink(196.,164.,156.),0.);
  crust(o,q,23.,.85,.585,ink(140.,112.,66.),ink(200.,178.,126.),12.);
  crust(o,q,37.,1.3,.605,ink(116.,100.,118.),ink(168.,154.,170.),14.);
  crust(o,q,51.,.75,.595,mix(ink(92.,104.,70.),ink(142.,94.,70.),warm),mix(ink(154.,164.,118.),ink(198.,154.,122.),warm),9.);
  crust(o,q,67.,2.1,.670,ink(132.,68.,52.),ink(170.,104.,78.),0.);
  crust(o,q,83.,1.7,.665,ink(86.,102.,112.),ink(146.,160.,162.),16.);
  float film=smoothstep(.42,.62,grain(p*3.7+21.)); o.c=mix(o.c,mix(ink(80.,72.,44.),ink(142.,124.,84.),grain(p*17.)),film*.50);
  o.c*=mix(vec3(.42,.46,.52),vec3(1.),ao);
}
`;
const rock = (metres: number, warm: number) => `${CRUST}
void paint(Spot s,inout Coat o){ grownOver(s.p*${metres.toFixed(2)},s.n,s.ao,${warm.toFixed(2)},o); }`;

// ---- rocks

function boulder(): Form {
  const eggs = [egg(-.06, .20, .02, .36, .30, .32), egg(.24, .16, -.10, .24, .24, .26), egg(-.27, .12, -.12, .22, .22, .24), egg(.05, .42, -.03, .22, .15, .21), egg(-.02, .13, .24, .28, .18, .19)];
  const field: Field = (x, y, z) => {
    let d = eggs[0](x, y, z); for (let i = 1; i < 5; i++) d = melt(d, eggs[i](x, y, z), .09);
    // Weathered: ledges where it broke, hollows where the sea has worked, thin at the foot.
    const l = y * 7 + 1.4 * rough(x * 1.6, 3, z * 1.6, 2), k = l - Math.floor(l);
    d += .115 * rough(x * 3.4, y * 4.6, z * 3.4) + .026 * abs(rough(x * 9, y * 13, z * 9, 2)) - .040 * smooth(0, .7, k) * (1 - smooth(.8, 1, k)) + .02 + .05 * Math.exp(-((y - .03) ** 2) / .004);
    return max(d, -.12 - y);
  };
  return grown(() => lump(field, [0, .2, 0], .75, 16, 6, .62, -.86), rock(2.8, .2));
}

/** A round head of living coral that sits on something bigger. */
const head = (at: V3, up: V3, r: number, part: number, seed: number, near: readonly [number, number] = [9, 4], far: readonly [number, number] = [0, 0]): Patch => turned((v, a) => {
  const k = v * PI / 2, w = 1 + .22 * rough(cos(a) * 1.5 + seed, v * 2, sin(a) * 1.5);
  return [r * cos(k) * w, r * .72 * sin(k) * w - r * .18];
}, near, far, r * 5, r * 1.5, { part, tip: true, ao: (_p, _n, _u, v) => .45 + .55 * smooth(0, .5, v) }, at, up);
/** A thin plate that grows out of a wall towards the light. */
const shelf = (at: V3, out: V3, r: number, part: number, seed: number, near: readonly [number, number] = [14, 5], far: readonly [number, number] = [7, 3]): Patch => {
  const o = norm([out[0], .0, out[2]]);
  return turned((v, a) => {
    const w = r * (1 + .30 * rough(cos(a) * 1.4 + seed, seed, sin(a) * 1.4)), t = v < .45 ? v / .45 : v < .55 ? 1 : (1 - v) / .45;
    return [w * t, (v < .5 ? -.10 : 0) * r * (1 - t) - (v < .5 ? .045 : 0) * r + .10 * r * t * t];
  }, near, far, r * 4.4, r * 2.1, { part, tip: true, ao: (_p, n, _u, v) => v < .5 ? .34 : .75 + .25 * n[1] }, add(at, scale(o, r * .18)), [o[0] * .34, 1, o[2] * .34]);
};

const ROCKS = (metres: number, warm: number) => `${CRUST}
void paint(Spot s,inout Coat o){ vec3 p=s.p*${metres.toFixed(2)};
  if(s.part<.5){ grownOver(p,s.n,s.ao,${warm.toFixed(2)},o); return; }
  float f=grain(p*18.); vec3 q=plates(p*(s.part<1.5?15.:11.),.8);
  if(s.part<1.5){ // plates: brown with a pale edge
    float e=smoothstep(.36,.47,s.t)*(1.-smoothstep(.53,.68,s.t)); vec3 c=mix(ink(104.,82.,54.),ink(150.,122.,82.),f); c=mix(c*.55,c,smoothstep(.0,.16,q.x)); c=mix(c,ink(208.,192.,158.),e*.75);
    o.c=c*mix(vec3(.40,.46,.56),vec3(1.),s.ao); o.high=.004*smoothstep(0.,.2,q.x)+.001*f; return; }
  bool two=s.part>2.5; vec3 c=two?mix(ink(112.,92.,128.),ink(150.,132.,162.),f):mix(ink(112.,112.,58.),ink(164.,154.,88.),f);
  float d=1.-smoothstep(.08,.30,q.y); c=mix(c,c*.40,d*.75); o.c=c*mix(vec3(.36,.42,.52),vec3(1.),s.ao); o.high=-.003*d+.001*f; }`;

function pinnacle(): Form {
  return grown(() => {
    const line: V3[] = [[.03, -.12, 0], [.0, .10, .01], [-.045, .34, .02], [-.01, .58, -.01], [.05, .80, -.02], [.06, 1, 0]];
    const r = (t: number, a: number) => {
      const c = cos(a), s = sin(a), y = t * 1.12;
      // Hard layers stand out, soft ones have been washed away underneath. Three buttresses, a wide foot, a broken top.
      const layer = y * 4.1 + 1.5 * rough(c * 1.1, y * 1.2, s * 1.1, 2), k = layer - Math.floor(layer), step = smooth(0, .8, k) * (1 - smooth(.84, 1, k));
      const body = (.300 - .17 * t + .075 * (1 - smooth(0, .22, t)) + .030 * sin(t * 6.5 + 1)) * (.88 + .17 * step) + .036 * sin(a * 3 + 1.2 + t * 2.2) * (1 - .5 * t) + .155 * rough(c * 1.7 + 3, y * 2.6, s * 1.7) * (1 - .35 * t) + .045 * rough(c * 5, y * 9, s * 5, 2);
      return max(.012, body) * sqrt(max(0, 1 - max(0, (t - .70) / .30) ** 2.4));
    };
    const wall = (t: number, a: number): V3 => { const p = body.at(a / (2 * PI), t); return p; };
    const body = stem(line, r, [24, 28], [13, 17], { tip: true, ao: standing(.3) }, .23);
    // A lower tower leans against it.
    const beside = stem([[-.20, -.12, .06], [-.25, .14, .08], [-.23, .34, .07], [-.26, .50, .05]], (t, a) => (.150 - .05 * t + .13 * rough(cos(a) * 1.8 + 9, t * 2.8, sin(a) * 1.8) + .03 * rough(cos(a) * 5, t * 8, sin(a) * 5, 2)) * sqrt(max(0, 1 - max(0, (t - .62) / .38) ** 2.4)), [16, 14], [9, 8], { tip: true, ao: standing(.3) }, .15);
    const grew: Patch[] = [beside];
    for (const [t, a, size, seed] of [[.38, .5, .13, 1], [.52, 2.7, .11, 2], [.66, 4.4, .12, 3], [.74, 1.4, .09, 4], [.58, 5.6, .08, 5], [.46, 3.5, .09, 6], [.30, 1.9, .12, 7]]) { const p = wall(t, a), q = add(p, scale(line[2], -1)); grew.push(shelf(p, q, size, 1, seed)); }
    for (const [t, a, size, seed, part] of [[.93, .9, .075, 1, 2], [.90, 3.8, .06, 2, 3], [.30, 3.4, .07, 3, 2], [.24, .2, .08, 4, 3]]) { const p = wall(t, a); grew.push(head(p, norm([p[0] * 1.2, .8, p[2] * 1.2]), size, part, seed)); }
    return [body, ...grew];
  }, ROCKS(6, .35));
}

function arch(): Form {
  return grown(() => {
    const line: V3[] = []; for (let i = 0; i <= 10; i++) { const k = PI * i / 10; line.push([-.44 * cos(k) * (1 + .05 * sin(i * 2.1)), -.14 + .78 * sin(k) ** .8, .03 * sin(i * 1.7)]); }
    const r = (t: number, a: number) => (.092 + .060 * abs(2 * t - 1) ** 2.2) * (1 + .60 * rough(cos(a) * 1.5, t * 8, sin(a) * 1.5) + .22 * rough(cos(a) * 3.8, t * 21, sin(a) * 3.8, 2));
    const body = stem(line, r, [16, 38], [10, 22], { ao: (p, n) => .40 + .60 * smooth(-.8, .3, n[1]) * smooth(-.1, .2, p[1] + .1) }, .10);
    const top = (x: number, z: number, size: number, part: number, seed: number) => head([x, -.14 + .78 * sqrt(max(0, 1 - (x / .44) ** 2)) ** .8 + .075, z], [x, 1, z * 3], size, part, seed, [8, 4], [5, 2]);
    return [body, top(-.12, .02, .045, 2, 1), top(.16, -.02, .040, 3, 2), top(.02, .03, .032, 3, 5),
      shelf([-.36, .34, .06], [-.6, 0, 1], .085, 1, 1), shelf([.35, .40, .05], [.8, 0, .9], .075, 1, 2), shelf([.30, .52, -.05], [.4, 0, -1], .07, 1, 3), shelf([-.24, .55, -.05], [-.3, 0, -1], .075, 1, 4)];
  }, ROCKS(14, .5));
}

function rubble(): Form {
  return grown(() => {
    const d = dice(77), out: Patch[] = [];
    for (let i = 0; i < 8; i++) {
      const a = d() * 6.28, q = sqrt(d()) * .44, r = .022 + .100 * d() ** 2.2, k = d() * 9, flat = .5 + .35 * d();
      out.push(turned((v, w) => { const b = (v - .28) * PI / 1.44, g = 1 + .42 * rough(cos(w) * 1.3 + k, v * 2, sin(w) * 1.3, 2); return [r * cos(b) * g, r * flat * sin(b) * g]; }, [7, 4], [5, 2], r * 5.5, r * 2.2, { tip: true, part: i % 3 === 0 ? 1 : 0, ao: (p, n) => .35 + .65 * smooth(-.4, .5, n[1]) * smooth(-.03, .04, p[1]) }, [cos(a) * q, r * .25, sin(a) * q], [d() - .5, 1.6, d() - .5]));
    }
    // Broken fingers of coral, bleached and washed together.
    for (let i = 0; i < 22; i++) {
      const a = d() * 6.28, q = sqrt(d()) * .50, b = d() * 6.28, l = .08 + .12 * d(), x = cos(a) * q, z = sin(a) * q, y = .012 + .03 * d();
      out.push(stem([[x, y, z], [x + cos(b) * l * .5, y + .012, z + sin(b) * l * .5], [x + cos(b + .3) * l, y + (d() - .3) * .05, z + sin(b + .3) * l]], (t) => .0125 * (1 - .3 * t) * sqrt(max(0, 1 - max(0, (t - .8) / .2) ** 2)), [4, 3], [3, 1], { tip: true, part: 1, ao: () => .8 }));
    }
    return out;
  }, `${CRUST}
void paint(Spot s,inout Coat o){ vec3 p=s.p*1.1; if(s.part<.5){ grownOver(p*1.7,s.n,s.ao,.6,o); o.c=mix(o.c,ink(206.,190.,160.)*(.8+.3*grain(p*20.)),.30+.35*smoothstep(.2,.9,s.n.y)); return; }
  float f=grain(p*30.); vec3 c=mix(ink(150.,136.,112.),ink(216.,206.,184.),f); c=mix(c,ink(172.,120.,122.),smoothstep(.52,.60,blotch(p*5.,3.))*.7); c=mix(c,ink(104.,104.,66.),smoothstep(.50,.62,blotch(p*4.,8.))*.6);
  o.c=c*mix(vec3(.4,.44,.5),vec3(1.),s.ao); o.high=.0035*f; }`);
}

// ---- hard corals

function table(): Form {
  return grown(() => {
    const d = dice(5);
    const plate = (R: number, y0: number, y1: number, foot: V3, lean: V3, seed: number, near: readonly [number, number], far: readonly [number, number]) => {
      const rim = (a: number) => R * (1 + .20 * rough(cos(a) * 1.2 + seed, seed, sin(a) * 1.2, 3) + .035 * rough(cos(a) * 7, seed, sin(a) * 7, 2));
      const wave = (a: number, t: number) => .05 * R * t * t * rough(cos(a) * 1.6 + seed * 3, 1, sin(a) * 1.6, 2) * 2;
      const line: [number, number][] = [[.20, y0], [.15, y0 + (y1 - y0) * .35], [.20, y0 + (y1 - y0) * .62], [.52, y1 - .085], [.84, y1 - .040], [.99, y1 - .008], [1, y1 + .012], [.94, y1 + .008], [.62, y1 - .012], [.30, y1 - .026], [0, y1 - .032]];
      const at = (v: number) => { const s = clamp(v) * (line.length - 1), i = min(line.length - 2, Math.floor(s)), f = s - i; return [line[i][0] + (line[i + 1][0] - line[i][0]) * f, line[i][1] + (line[i + 1][1] - line[i][1]) * f]; };
      const p = turned((v, a) => { const [r, y] = at(v); return [r * rim(a), y + wave(a, r)]; }, near, far, 2 * PI * R * .62, 2.1 * R + (y1 - y0) * .7, { tip: true, ao: (_q, n, _u, v) => v < .55 ? .18 + .42 * smooth(.25, .55, v) : .86 + .14 * n[1] }, foot, lean);
      return { p, rim, y1, foot, wave };
    };
    const A = plate(.50, -.12, .47, [0, 0, 0], [.07, 1, .04], 1, [30, 13], [15, 8]), B = plate(.31, .06, .27, [-.17, 0, .13], [-.16, 1, .14], 2, [20, 10], [11, 6]);
    const out: Patch[] = [A.p, B.p], kinds: Patch[] = [];
    // The top of a table is a lawn of short fingers, and more of them push out over the edge.
    const finger = (from: V3, to: V3, r: number) => {
      const m = add(scale(add(from, to), .5), [0, .004, 0]), p = stem([from, m, to], (t) => r * (1 - .45 * t), [3, 1], [0, 0], { tip: true, part: 1, ao: (_p, _n, _u, v) => .5 + .5 * v });
      if (kinds.length < 6) { p.w = .05; p.h = .05; kinds.push(p); } else p.like = kinds[Math.floor(d() * 6)];
      out.push(p);
    };
    for (const [P, n, edge] of [[A, 190, 46], [B, 70, 26]] as const) {
      const span = P === A ? 1 : .62;
      for (let i = 0; i < n; i++) { const u = d(), t = sqrt(d()) * .97, v = 1 - .4 * t, p = P.p.at(u, v), l = .020 + .016 * d(), a = u * 2 * PI; finger(add(p, [0, -.004, 0]), add(p, [(d() - .5) * .014, l, (d() - .5) * .014]), .0085); void a; }
      for (let i = 0; i < edge; i++) { const u = (i + d()) / edge, p = P.p.at(u, .57), q = P.p.at(u, .40), o = norm([p[0] - q[0], .012, p[2] - q[2]]), l = (.030 + .024 * d()) * span; finger(add(p, scale(o, -.012)), add(p, add(scale(o, l), [0, l * .55, 0])), .0095); }
    }
    return out;
  }, `
void paint(Spot s,inout Coat o){ vec3 p=s.p*2.1; float f=grain(p*16.), wide=length(s.p.xz);
  if(s.part>.5){ vec3 c=mix(ink(134.,106.,64.),ink(180.,148.,96.),f); c=mix(c,ink(222.,208.,172.),smoothstep(.35,1.,s.t)*.85); o.c=c*mix(vec3(.5,.52,.58),vec3(1.),s.ao); o.high=.001*f; return; }
  float top=smoothstep(.53,.58,s.t); vec3 q=plates(p*17.,.85);
  vec3 c=mix(ink(116.,92.,58.),ink(172.,140.,88.),f); float knob=1.-smoothstep(.0,.34,q.y);
  c=mix(c,ink(196.,176.,132.),knob*top*.55); c*=mix(1.,.45+.55*smoothstep(.0,.2,q.x),top);
  float ring=.5+.5*sin(wide*70.+5.*vnoise(p*2.)); c*=.88+.16*ring;
  float edge=smoothstep(.47,.545,s.t)*(1.-smoothstep(.60,.72,s.t)); c=mix(c,ink(222.,208.,176.),edge*.8);
  vec3 low=mix(ink(84.,72.,60.),ink(128.,110.,88.),f)*(.7+.5*ridge(p*vec3(3.,1.,3.))); c=mix(low,c,smoothstep(.40,.53,s.t));
  // An old table has dead patches, overgrown with green.
  float dead=smoothstep(.60,.66,vnoise(p*1.5+4.)*.7+vnoise(p*5.)*.3)*top; c=mix(c,mix(ink(92.,92.,56.),ink(150.,128.,112.),f),dead*.8);
  o.c=c*mix(vec3(.40,.44,.50),vec3(1.),s.ao); o.high=.0045*knob*top+.0012*f+.0010*ring-.002*dead; }`);
}

function staghorn(): Form {
  return grown(() => {
    const d = dice(12), out: Patch[] = [];
    const branch = (p: V3, way: V3, long: number, r: number, left: number, age: number) => {
      const bend: V3 = [(d() - .5) * .5, .32 + .3 * d(), (d() - .5) * .5], w2 = norm(add(way, scale(bend, .8))), m = add(p, scale(way, long * .5)), q = add(m, scale(w2, long * .55)), end = left === 0;
      out.push(stem([p, m, q], (t) => r * (1 - (end ? .34 : .20) * t) * (end ? sqrt(max(0, 1 - max(0, (t - .90) / .10) ** 2)) : 1), [5, end ? 4 : 2], [3, end ? 2 : 1], {
        tip: end, mark: (_u, v) => [age, end ? v : v * .15], ao: (x) => (.34 + .66 * smooth(.02, .42, hypot(x[0] * .9, x[1], x[2] * .9))) * (.55 + .45 * smooth(-.05, .35, x[1])),
      }));
      if (end) return;
      const n = left === 2 ? 3 : 2 + (d() < .45 ? 1 : 0), spin = d() * 6.28;
      for (let i = 0; i < n; i++) {
        const a = spin + i * 2 * PI / n + (d() - .5) * .7, side = norm(add([cos(a), .1, sin(a)], scale(w2, -(cos(a) * w2[0] + sin(a) * w2[2])))), open = .62 + .28 * d();
        const w = norm(add(scale(w2, 1), add(scale(side, open), [0, .22, 0])));
        branch(add(q, scale(w2, -r * .6)), w, long * (.68 + .3 * d()), r * .84, left - 1, age + .33);
      }
    };
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + d() * .5, o = i === 0 ? .15 : .75; branch([cos(a) * .10 * o, -.08, sin(a) * .10 * o], norm([cos(a) * o, .95, sin(a) * o]), .235 + .05 * d(), .036, i === 0 || i % 2 ? 2 : 1, 0); }
    return out;
  }, `
void paint(Spot s,inout Coat o){ vec3 p=s.p*1.5; float f=grain(p*20.), g=grain(p*4.); vec3 q=plates(p*34.,.7);
  float tip=smoothstep(.55,1.,s.t), bud=1.-smoothstep(.05,.34,q.y);
  vec3 c=mix(ink(168.,126.,72.),ink(224.,184.,116.),g*.6+f*.4); c=mix(c,ink(240.,218.,168.),bud*.50);
  // Old wood at the foot is dead and wears a green and pink film.
  float old=1.-smoothstep(.10,.30,length(s.p*vec3(.8,1.,.8))+.12*(g-.5)); c=mix(c,mix(ink(78.,76.,50.),ink(140.,104.,100.),smoothstep(.4,.6,g)),old*.85);
  c=mix(c,ink(236.,230.,226.),tip*.92); c=mix(c,ink(196.,206.,236.),smoothstep(.86,1.,s.t)*.35);
  o.c=c*mix(vec3(.36,.40,.46),vec3(1.),s.ao); o.high=.0042*bud*(1.-tip*.5)+.0008*f; }`);
}

function brain(): Form {
  const base = egg(0, .10, 0, .50, .40, .47);
  const field: Field = (x, y, z) => max(base(x, y, z) + .075 * rough(x * 2.1 + 5, y * 2.1, z * 2.1, 2) + .03 * Math.exp(-((y + .02) ** 2) / .002), -.12 - y);
  return grown(() => lump(field, [0, .12, 0], .8, 14, 6, .62, -.5, .03), `
// Many waves of one length from all sides: valleys that wander like a maze and never cross.
float maze(vec3 p){ float s=0.; for(int i=0;i<13;i++){ float y=1.-2.*(float(i)+.5)/13., r=sqrt(1.-y*y), a=float(i)*2.39996; s+=cos(dot(vec3(cos(a)*r,y,sin(a)*r),p)+float(i)*float(i)*1.7); } return s; }
void paint(Spot s,inout Coat o){ vec3 p=s.p; float f=grain(p*30.), g=grain(p*4.5);
  float m=maze(p*112.+2.2*vec3(vnoise(p*7.),vnoise(p*7.+4.),vnoise(p*7.+9.)))/2.6, wall=smoothstep(-.42,.42,m), seam=1.-smoothstep(.0,.22,abs(m-1.35)), foot=1.-smoothstep(.0,.35,abs(m+.55));
  vec3 c=mix(ink(84.,104.,66.),ink(124.,140.,88.),f); c=mix(c,mix(ink(164.,132.,80.),ink(206.,174.,116.),g),wall);
  c=mix(c,ink(206.,188.,142.),seam*.35); c*=1.-.35*foot*(1.-wall);
  float comb=.5+.5*sin(dot(p,vec3(310.,270.,290.))); c*=.93+.10*comb*wall;
  float dead=smoothstep(.63,.67,vnoise(p*4.5+3.)*.75+vnoise(p*15.)*.25); c=mix(c,mix(ink(96.,96.,60.),ink(164.,122.,120.),smoothstep(.4,.6,f)),dead*.85);
  o.c=c*mix(vec3(.32,.38,.48),vec3(1.),s.ao); o.high=(1.-dead)*(.0080*wall-.0020*seam)+.0010*f; }`);
}

function mound(): Form {
  const d = dice(31), balls: { at: V3; r: number }[] = [];
  for (let i = 0; i < 17; i++) { const y = 1 - (i + .5) / 17 * 1.02, w = sqrt(max(0, 1 - y * y)), a = i * 2.39996 + d() * .5, k = .84 + .22 * d(); balls.push({ at: [cos(a) * w * .33 * k, .08 + y * .36 * k, sin(a) * w * .31 * k], r: .115 + .055 * d() }); }
  const core = egg(0, .06, 0, .34, .34, .32);
  const field: Field = (x, y, z) => { let q = core(x, y, z); for (const b of balls) q = melt(q, hypot(x - b.at[0], (y - b.at[1]) * .92, z - b.at[2]) - b.r, .035); return max(q + .014 * rough(x * 8, y * 8, z * 8, 2), -.12 - y); };
  return grown(() => lump(field, [0, .12, 0], .8, 16, 6, .62, -.45, .012), `
void paint(Spot s,inout Coat o){ vec3 p=s.p*2.; float f=grain(p*16.), g=grain(p*2.2); vec3 q=plates(p*40.,.55);
  vec3 c=mix(ink(146.,128.,72.),ink(200.,180.,116.),smoothstep(.3,.7,g*.7+f*.3)); c=mix(c,ink(150.,132.,150.),smoothstep(.5,.72,vnoise(p*1.1+6.))*.55);
  c=mix(c,ink(206.,194.,150.),smoothstep(.35,.95,s.n.y)*.35); float pit=1.-smoothstep(.10,.36,q.y); c*=1.-.34*pit;
  // Green film and shadow in the seams between the lobes.
  float seam=1.-smoothstep(.45,.80,s.ao); c=mix(c,mix(ink(58.,60.,38.),ink(104.,96.,60.),f),seam*.85);
  // Christmas tree worms, here and there.
  vec3 w=plates(p*3.1+2.,.9); float worm=(1.-smoothstep(.05,.11,w.y))*step(.72,w.z)*(1.-seam); vec3 hue=w.z>.90?ink(212.,150.,70.):w.z>.81?ink(84.,110.,170.):ink(196.,96.,80.); c=mix(c,hue*(.6+.7*fract(w.y*60.)),worm);
  o.c=c*mix(vec3(.40,.44,.50),vec3(1.),s.ao); o.high=.0010*f-.0013*pit+.006*worm; }`);
}

// ---- soft things

function sponge(): Form {
  return grown(() => {
    const d = dice(9), out: Patch[] = [];
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4, q = i ? .10 + .13 * (i / 8) + .03 * d() : 0, tall = (i ? .58 + .34 * d() : 1) * (1 - q * .9), r = .078 + .034 * d(), foot: V3 = [cos(a) * q, -.10, sin(a) * q], out_: V3 = [cos(a) * q * 1.1, 1, sin(a) * q * 1.1];
      out.push(turned((v, w) => {
        // Up the outside, over a thick lip, and down inside.
        const up = min(1, v / .62), k = v <= .62 ? 0 : v < .74 ? (v - .62) / .12 : 1, down = v > .74 ? (v - .74) / .26 : 0, R = r * (.62 + .46 * up ** .7 + .10 * sin(up * 9 + i)) * (1 + .20 * rough(cos(w) * 1.6 + i, up * 4, sin(w) * 1.6, 3));
        return [R - .016 * (1 - cos(k * PI)) - .012 * down, tall * up * 1.02 + .017 * sin(k * PI) - tall * .42 * down + .02 * rough(cos(w) + i, 2, sin(w), 2)];
      }, [10, 10], [5, 4], 2 * PI * r, tall * 1.75, { ao: (p, _n, _u, v) => v > .74 ? .55 - .5 * smooth(.74, .92, v) : (.35 + .65 * smooth(-.08, .30, p[1])) }, foot, out_));
    }
    return out;
  }, `
void paint(Spot s,inout Coat o){ vec3 p=s.p*.95; float f=grain(p*26.), g=grain(p*5.), r=ridge(vec3(p.x*15.,p.y*5.,p.z*15.)); vec3 q=plates(p*46.,.8);
  vec3 c=mix(ink(186.,130.,112.),ink(228.,184.,158.),smoothstep(.3,.7,g*.5+f*.5)); c=mix(c,ink(164.,122.,150.),smoothstep(.5,.68,vnoise(p*3.+2.))*.45); c*=.82+.36*r; c*=1.-.28*(1.-smoothstep(.08,.26,q.y));
  float lip=smoothstep(.56,.64,s.t)*(1.-smoothstep(.72,.80,s.t)); c=mix(c,ink(206.,180.,196.),lip*.65); c=mix(c,ink(46.,26.,44.),smoothstep(.76,.86,s.t)*.9);
  c=mix(c,mix(ink(78.,76.,50.),ink(130.,112.,90.),f),(1.-smoothstep(-.02,.12,s.p.y+.10*(g-.5)))*.8);
  o.c=c*mix(vec3(.30,.32,.42),vec3(1.),s.ao); o.high=.0062*r+.0014*f; o.thin=.10*lip; }`);
}

function fan(): Form {
  return grown(() => {
    // Grown like a real one: every twig reaches for free water, and none crosses another.
    const twigs = (seed: number, count: number, step: number, kill: number) => {
      const d = dice(seed), goals: [number, number][] = [], at: { x: number; y: number; up: number; far: number }[] = [{ x: 0, y: -.10, up: -1, far: 0 }];
      while (goals.length < count) { const x = d() * 1.1 - .55, y = .08 + d() * .92, k = hypot(x / (.54 + .03 * sin(y * 9)), (y - .50) / .50); if (k < 1 && y > .10 + .35 * abs(x)) goals.push([x, y]); }
      for (let i = 1; i < 4; i++) at.push({ x: .006 * i, y: -.10 + i * .07, up: i - 1, far: i });
      for (let round = 0; round < 120 && goals.length; round++) {
        const pull = new Map<number, [number, number]>();
        for (const [x, y] of goals) { let best = -1, near = 9; at.forEach((q, i) => { const e = hypot(q.x - x, q.y - y); if (e < near) { near = e; best = i; } }); const q = at[best], v = pull.get(best) ?? [0, 0]; v[0] += (x - q.x) / near; v[1] += (y - q.y) / near; pull.set(best, v); }
        for (const [i, v] of pull) { const l = hypot(v[0], v[1]) || 1; at.push({ x: at[i].x + v[0] / l * step, y: at[i].y + (v[1] / l + .08) * step, up: i, far: at[i].far + 1 }); }
        for (let i = goals.length - 1; i >= 0; i--) if (at.some((q) => hypot(q.x - goals[i][0], q.y - goals[i][1]) < kill)) goals.splice(i, 1);
      }
      const load = new Array(at.length).fill(1); for (let i = at.length - 1; i > 0; i--) load[at[i].up] += load[i];
      return at.map((q, i) => ({ ...q, load: load[i] }));
    };
    const bowl = (x: number, y: number): V3 => [x, y, .22 * x * x - .05 * y * y + .03 * sin(x * 7) * y];
    const plane: Patch = { w: 1.12, h: 1.12, near: [1, 1], far: [1, 1], at: (u, v) => [0, -.3 - u * .001, v * .001] };
    const out: Patch[] = [plane];
    const draw = (seed: number, count: number, step: number, kill: number, thin: number, near: boolean) => {
      const all = twigs(seed, count, step, kill), top = all[0].load, wide = (l: number) => thin + .025 * (l / top) ** .75;
      for (const q of all) {
        if (q.up < 0) continue;
        const o = all[q.up], a: [number, number] = [o.x, o.y], b: [number, number] = [q.x, q.y], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l, wa = wide(min(o.load, q.load * 1.6)) / 2, wb = wide(q.load) * (q.load === 1 ? .7 : 1) / 2;
        const xy = (u: number, v: number): [number, number] => { const k = (u * 2 - 1) * (wa + (wb - wa) * v), t = -.10 + v * 1.12; return [a[0] + (b[0] - a[0]) * t + nx * k, a[1] + (b[1] - a[1]) * t + ny * k]; };
        out.push({ w: 0, h: 0, like: plane, near: near ? [1, 1] : [0, 0], far: near ? [0, 0] : [1, 1], at: (u, v) => bowl(...xy(u, v)), place: (u, v) => { const [x, y] = xy(u, v); return [(x + .56) / 1.12, (y + .11) / 1.12]; },
          normal: (_p, n) => norm([n[0], .75, n[2]]), mark: () => [min(1, q.load / top * 3), q.far / 40], ao: (p) => .55 + .45 * smooth(0, .3, p[1]) });
      }
    };
    draw(4, 1500, .0235, .0185, .0052, true); draw(4, 260, .055, .048, .015, false);
    return out;
  }, `
void paint(Spot s,inout Coat o){ vec3 p=s.p*1.4; float f=grain(p*24.), g=grain(p*3.); vec3 q=plates(p*70.,.7);
  vec3 c=mix(ink(150.,62.,58.),ink(196.,104.,78.),g*.6+f*.4); c=mix(c,ink(226.,176.,132.),(1.-smoothstep(.10,.34,q.y))*.55); c=mix(c,ink(116.,44.,50.),smoothstep(.1,.8,s.c)*.7);
  o.c=c*mix(.5,1.,s.ao); o.high=.0012*f; o.thin=.35; }`);
}

function leather(): Form {
  return grown(() => {
    const cap = (R: number, tall: number, foot: V3, lean: V3, seed: number) => {
      const fold = (a: number) => sin(a * 5 + seed) * .55 + sin(a * 8 + seed * 2.3) * .45, line: [number, number][] = [[.30, -.10], [.24, tall * .35], [.30, tall * .70], [.62, tall * .92], [.93, tall * .98], [1.0, tall * 1.04], [.95, tall * 1.10], [.68, tall * 1.08], [.36, tall * 1.03], [0, tall]];
      return turned((v, a) => { const s = clamp(v) * 9, i = min(8, Math.floor(s)), f = s - i, r = line[i][0] + (line[i + 1][0] - line[i][0]) * f, y = line[i][1] + (line[i + 1][1] - line[i][1]) * f, k = smooth(.35, 1, r);
        return [R * r * (1 + k * (.13 * fold(a) + .16 * rough(cos(a) * 1.2 + seed, 1, sin(a) * 1.2, 2))), y + R * k * .26 * sin(a * 5 + seed + 1.3) + R * k * .10 * sin(a * 9 + seed)]; },
      [26, 11], [11, 6], 2 * PI * R * .7, 2 * R + tall, { tip: true, part: 0, ao: (p, _n, _u, v) => v < .5 ? .24 + .50 * smooth(-.05, .3, p[1]) : .72 + .28 * smooth(.95, .6, v) }, foot, lean);
    };
    return [cap(.30, .42, [.06, 0, 0], [.10, 1, .05], 1), cap(.21, .27, [-.27, 0, .10], [-.32, 1, .16], 2.4), cap(.18, .21, [.04, 0, .30], [.05, 1, .42], 4.1)];
  }, `
void paint(Spot s,inout Coat o){ vec3 p=s.p; float f=grain(p*30.), g=grain(p*4.); vec3 q=plates(p*52.,.75); float top=smoothstep(.48,.60,s.t);
  vec3 c=mix(ink(172.,144.,110.),ink(210.,184.,146.),g*.6+f*.4), t=mix(ink(166.,152.,102.),ink(208.,194.,146.),g); c=mix(c,t,top);
  float star=1.-smoothstep(.06,.30,q.y); c=mix(c,ink(226.,216.,180.),star*top*.60); c*=mix(1.,.62+.38*smoothstep(0.,.18,q.x),top); c*=.86+.2*ridge(p*vec3(9.,3.,9.))*(1.-top)+.05*top;
  o.c=c*mix(vec3(.34,.36,.44),vec3(1.),s.ao); o.high=.0052*star*top+.0010*f; o.thin=.12; }`);
}

function anemone(): Form {
  return grown(() => {
    const d = dice(3), out: Patch[] = [turned((v, a) => { const k = v * PI / 2, w = 1 + .16 * sin(a * 4) + .08 * sin(a * 7 + 1); return [.30 * (v < .3 ? .75 + v * .83 : cos((v - .3) / .7 * PI / 2)) * w, v < .3 ? -.10 + v * .75 : .125 + .05 * sin(k)]; }, [16, 6], [9, 3], 1.4, .6, { tip: true, ao: () => .30 })];
    let first: Patch | undefined;
    for (let i = 0; i < 78; i++) {
      const q = sqrt((i + .5) / 78), a = i * 2.39996, r = q * .30, l = .20 + .10 * d(), o = q * 1.05, w = a + (d() - .5) * .9, x = cos(a) * r, z = sin(a) * r, y = .15 - .07 * q ** 3;
      const p = stem([[x, y, z], [x + cos(w) * o * l * .45, y + l * .52, z + sin(w) * o * l * .45], [x + cos(w + .4) * o * l * .95, y + l * (.92 - 1.05 * q ** 4), z + sin(w + .4) * o * l * .95]], (t) => .0165 * (1 - .35 * t + .30 * Math.exp(-(((t - .93) / .08) ** 2))) * sqrt(max(0, 1 - max(0, (t - .93) / .07) ** 2)), [4, 4], [3, 1], { tip: true, part: 1, ao: (_p, _n, _u, v) => .30 + .70 * smooth(0, .8, v) });
      if (i < 8) first ??= p; if (i >= 8) p.like = out[1 + i % 8]; out.push(p);
    }
    return out;
  }, `
void paint(Spot s,inout Coat o){ vec3 p=s.p; float f=grain(p*22.); if(s.part<.5){ o.c=mix(ink(120.,70.,66.),ink(168.,116.,96.),f)*(.4+.6*s.ao); o.high=.002*f; return; }
  vec3 c=mix(ink(128.,118.,82.),ink(170.,160.,118.),f); c=mix(c,ink(224.,214.,186.),smoothstep(.55,.95,s.t)*.75); c=mix(c,ink(196.,138.,168.),smoothstep(.90,1.,s.t)*.65); o.c=c*mix(vec3(.34,.38,.42),vec3(1.),s.ao); o.thin=.22; }`);
}

/** What covers a living reef between the big things: low rock with small heads, plates, tufts of fingers and turf on it. */
function garden(): Form {
  return grown(() => {
    const d = dice(41), out: Patch[] = [];
    const hill = (x: number, z: number) => .13 * sqrt(max(0, 1 - (x * x + z * z) / .25)) + .11 * rough(x * 3.1 + 2, 1, z * 3.1, 3) * smooth(.52, .3, hypot(x, z));
    out.push(turned((v, a) => { const r = .54 * cos(v * PI / 2) * (1 + .42 * rough(cos(a) * 1.6, 7, sin(a) * 1.6, 3) + .10 * rough(cos(a) * 6, v * 3, sin(a) * 6, 2)), x = cos(a) * r, z = sin(a) * r; return [r, -.14 + (hill(x, z) + .17) * smooth(-.02, .34, v)]; }, [34, 9], [16, 5], 1.6, .62, { tip: true, ao: (p, n) => .42 + .55 * smooth(-.05, .16, p[1]) * smooth(-.3, .7, n[1]) }));
    const put = (q: number): V3 => { const a = d() * 6.28, r = q * sqrt(d()), x = cos(a) * r, z = sin(a) * r; return [x, hill(x, z) + .02, z]; };
    for (let i = 0; i < 9; i++) { const p = put(.40), r = .045 + .065 * d(); out.push(head(p, norm([p[0], .9, p[2]]), r, i % 3 === 0 ? 3 : 2, i * 3.1, [8, 4], [5, 2])); }
    for (let i = 0; i < 6; i++) { const p = put(.38), a = d() * 6.28; out.push(shelf([p[0], p[1] + .035, p[2]], [cos(a), 0, sin(a)], .07 + .06 * d(), 1, i * 2.3, [10, 4], [6, 2])); }
    // Tufts of fingers. They share the paint of the first few.
    const kinds: Patch[] = [];
    for (let i = 0; i < 15; i++) {
      const c = put(.44), tall = .06 + .07 * d();
      for (let j = 0; j < 9; j++) {
        const a = j * 2.4 + d(), o = .30 + .5 * (j / 9), x = c[0] + cos(a) * .012 * j ** .7, z = c[2] + sin(a) * .012 * j ** .7, l = tall * (1 - .35 * j / 9);
        const p = stem([[x, c[1] - .02, z], [x + cos(a) * o * l * .5, c[1] + l * .55, z + sin(a) * o * l * .5], [x + cos(a) * o * l * .85, c[1] + l, z + sin(a) * o * l * .85]], (t) => .0115 * (1 - .22 * t), [3, 1], j % 4 === 0 ? [3, 1] : [0, 0], { tip: true, part: 1, mark: (_u, v) => [.9, v], ao: (_p, _n, _u, v) => .70 + .30 * v, normal: (_p, n) => norm([n[0], n[1] + .8, n[2]]) });
        if (kinds.length < 5) { p.w = .06; p.h = .08; kinds.push(p); } else p.like = kinds[i % 5];
        out.push(p);
      }
    }
    return out;
  }, `${CRUST}
void paint(Spot s,inout Coat o){ vec3 p=s.p*2.2; float f=grain(p*22.); vec3 q=plates(p*(s.part<1.5?17.:15.),.8);
  if(s.part<.5){ grownOver(p*1.25,s.n,1.,.45,o); o.c*=mix(vec3(.42,.46,.52),vec3(1.),s.ao); return; }
  if(s.part<1.5&&s.c>.85){ vec3 c=mix(ink(146.,112.,66.),ink(196.,160.,98.),f); c=mix(c,ink(226.,212.,190.),smoothstep(.4,1.,s.t)*.85); o.c=c*mix(vec3(.4,.44,.5),vec3(1.),s.ao); o.high=.001*f; return; }
  if(s.part<1.5){ float e=smoothstep(.36,.47,s.t)*(1.-smoothstep(.53,.68,s.t)); vec3 c=mix(ink(120.,104.,62.),ink(174.,152.,96.),f); c=mix(c*.6,c,smoothstep(.0,.16,q.x)); o.c=mix(c,ink(220.,206.,170.),e*.75)*mix(vec3(.40,.46,.56),vec3(1.),s.ao); o.high=.0025*smoothstep(0.,.2,q.x); return; }
  vec3 c=s.part>2.5?mix(ink(150.,112.,132.),ink(196.,160.,176.),f):mix(ink(146.,122.,66.),ink(198.,172.,104.),f); float dot_=1.-smoothstep(.08,.30,q.y);
  o.c=mix(c,c*.42,dot_*.75)*mix(vec3(.36,.42,.52),vec3(1.),s.ao); o.high=-.002*dot_+.001*f; }`);
}

export const REEF_PROPS: Record<string, () => Form> = { boulder, pinnacle, arch, rubble, table, staghorn, brain, mound, sponge, fan, leather, anemone, garden };
