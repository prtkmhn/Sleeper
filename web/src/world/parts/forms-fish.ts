// Fish. All share one plan (mouth, gill cover, scales, fins on soft rays); each species has its own shape and coat.
import { type Blade, type Field, type Form, carve, curve, egg, limb, melt, outline, trunk } from './sculpt';
import { type V3, add, scale } from '../math';
import { SOFT } from './forms-mammals';
import { SCHOOLS, SPECIES, type Species } from './species';

const { exp, hypot, max, min, sqrt, abs } = Math;

interface Look {
  /** Eye: how far back, how high (share of the head's height), radius. */
  eye: [number, number, number]; iris: V3;
  /** Edge of the gill cover, length of the mouth and how steeply it drops. */
  gill: number; mouth: [number, number];
  scales: number; rays?: number; spiny?: number;
  /** GLSL: vec3 tone(Fish f): the colour at one place. */
  tone: string;
  from?: number; lens?: number; fine?: number; props?: boolean; spread?: boolean; pelvic?: number;
  more?: Form['more'];
  hues?: number[];
}

const FISH = SOFT + `
/** The fish in numbers: rows of [along, width, height, middle], then its face. */
uniform vec4 uGirth[14], uFace[4], uHues[4];
vec3 girth(float u){ vec3 g=uGirth[0].yzw; for(int i=1;i<14;i++) g=mix(g,uGirth[i].yzw,smoothstep(uGirth[i-1].x,max(uGirth[i].x,uGirth[i-1].x+1e-4),u)); return g; }
struct Fish { vec3 p; float u, v, fin, along, out_, up; vec3 sc; float mottle, fine; };
/** Rows of scales like roof tiles: x how far from the middle of the tile, y which one. */
vec3 tiles(vec2 q){
  float r0=floor(q.x);
  for(int k=1;k>=-1;k--){
    float r=r0+float(k), odd=.5*mod(r,2.), c=floor(q.y+odd)+.5-odd; vec2 d=vec2((q.x-r-.5)*.8+.18,(q.y-c)*1.22); float l=length(d);
    if(l<.72) return vec3(l/.72,fract(sin(r*12.9+c*78.2)*4375.5),d.x);
  }
  return vec3(1.,.5,0.);
}
`;

function body(sp: Species, look: Look) {
  const lens = look.lens ?? 1.9, from = look.from ?? 0;
  let rows = sp.body.map(([u, w, h, m]) => [u, w, h, h, m, lens]);
  const c = curve(rows);
  if (from) rows = [[from, c(from, 0) * .2, c(from, 1) * .2, c(from, 2) * .2, c(from, 3), lens], [from + .03, c(from + .03, 0) * .62, c(from + .03, 1) * .6, c(from + .03, 2) * .6, c(from + .03, 3), lens], ...rows.filter(r => r[0] > from + .05)];
  return { c, rows, field: trunk(rows) };
}

/** A fin cut in two along its foot, so that even a far copy with few ribs keeps a round edge and a clear fork. */
const halves = (b: Blade, at = .5): Blade[] => { const c = curve(b.edge); return [[0, at], [at, 1]].map(([f, t]) => ({ ...b, root: add(b.root, scale(b.span, b.long * f)), long: b.long * (t - f), ribs: Math.ceil((b.ribs ?? 26) * (t - f)), edge: Array.from({ length: 17 }, (_, i) => { const u = f + (t - f) * i / 16; return [i / 16, c(u, 0), c(u, 1)]; }) })); };

function fins(sp: Species, look: Look, c: (u: number, k: number) => number): Blade[] {
  const out: Blade[] = [];
  const has = (k: string) => sp.fins.some(f => f.kind === k);
  const list = [...sp.fins];
  if (!has('pectoral')) list.push({ kind: 'pectoral', at: look.gill + .015, shape: [[0, 0], [.022, .046], [.069, .12], [.095, .1], [.072, .02], [.047, 0]] });
  for (const fin of list) {
    const at = min(.985, fin.at), w = c(at, 0), h = c(at, 1), mid = c(at, 3);
    if (fin.kind === 'dorsal' || fin.kind === 'anal') {
      const s = fin.kind === 'dorsal' ? 1 : -1, rows = outline(fin.shape, 0, 28) as number[][] & { from: number; to: number }, long = rows.to - rows.from, top = h + s * mid;
      const fin3: Blade = {
        part: 3, fan: true, root: [.5 - at - rows.from, 0, 0], span: [-1, 0, 0], chord: [0, s, 0], long, thick: .0045, ribs: 40, notch: fin.kind === 'dorsal' ? look.spiny ?? .002 : .002,
        edge: rows.map(([t, , hi]) => { const u = min(1, at + rows.from + t * long), own = c(u, 1) + s * c(u, 3), high = max(top + hi, own + .003); return [t, min(own - .016, high - .012), high]; }),
      };
      out.push(...long > .24 && s > 0 ? halves(fin3) : [fin3]);
    } else if (fin.kind === 'caudal') {
      const rows = outline(fin.shape, 1, 32) as number[][] & { from: number; to: number }, long = rows.to - rows.from;
      out.push(...halves({
        part: 1, fan: true, root: [.5 - at, mid + rows.from, 0], span: [0, 1, 0], chord: [-1, 0, 0], long, thick: .0055, ribs: 40,
        edge: rows.map(([t, lo, hi]) => [t, abs(rows.from + t * long) < h * 1.1 ? lo - .022 : lo, max(hi, lo + .004)]),
      }, max(.3, min(.7, -rows.from / long))));
    } else if (fin.kind === 'pectoral') {
      const rows = outline(fin.shape, 0, 18) as number[][] & { from: number; to: number };
      const O: V3 = look.spread ? [-.35, .03, 1] : [-.74, -.2, .56], D: V3 = look.spread ? [-1, 0, 0] : [-.35, -1, .0], k = (O[0] * D[0] + O[1] * D[1] + O[2] * D[2]) / (O[0] ** 2 + O[1] ** 2 + O[2] ** 2);
      const span: V3 = [D[0] - O[0] * k, D[1] - O[1] * k, D[2] - O[2] * k];
      out.push({ part: 2, fan: true, root: [.5 - at, mid - h * (look.spread ? -.12 : .14), w * .93], span, chord: O, long: rows.to - rows.from, thick: .0035, ribs: 20, edge: rows.map(([t, lo, hi]) => [t, lo - .012, max(hi, lo + .003)]) });
    }
  }
  // A small pair under the chest.
  const g = look.gill + .05, k = look.pelvic ?? 1;
  if (k) out.push({ part: 2, fan: true, root: [.5 - g, c(g, 3) - c(g, 1) * .93, c(g, 0) * .3], span: [-.8, .55, .1], chord: [-.62, -.75, .2], small: true, long: .062 * k, thick: .003, ribs: 14, edge: [[0, -.01, .085 * k], [.2, -.01, .098 * k], [.5, -.01, .08 * k], [.8, -.01, .045 * k], [1, -.008, .012 * k]] });
  return out;
}

function fish(sp: Species, look: Look): Form {
  const { c, rows, field: trunk0 } = body(sp, look), [ue, up, r] = look.eye, first = rows[0][0];
  const eh = c(ue, 1), eye: V3 = [.5 - ue, c(ue, 3) + eh * up, c(ue, 0) * sqrt(max(.05, 1 - up * up))];
  const nose = c(first, 3), gx = .5 - look.gill, gm = c(look.gill, 3), gh = c(look.gill, 1), cheek = egg(.5 - look.gill * .62, gm - gh * .2, c(look.gill * .6, 0) * .5, look.gill * .3, gh * .4, c(look.gill * .6, 0) * .56);
  const [long, drop] = look.mouth, lipDeep = min(1, c(first + long * .5, 1) / .045);
  const field: Field = (x, y, z) => {
    let d = trunk0(x, y, z);
    if (x > gx - .06) {
      d = melt(d, cheek(x, y, z), .02);
      // The gill cover ends in a soft edge; the flank starts a step lower.
      const e = gx + gh * .42 * min(1.4, ((y - gm) / gh) ** 2) - x;
      if (e > 0) d += .0065 * exp(-e / .02) * min(1, e / .0035);
      // A fold on the cheek in front of it.
      const e2 = e + look.gill * .3; d += .0022 * exp(-((e2 / .0035) ** 2)) * (abs(y - gm) < gh * .6 ? 1 : 0);
      const back = .5 - first - x, m = y - (nose - drop * back);
      d += .0075 * lipDeep * exp(-((m / .0042) ** 2)) * (back < long ? 1 : exp(-(((back - long) / .006) ** 2)));
      d -= .0028 * lipDeep * exp(-(((abs(m) - .0085) / .0055) ** 2)) * (back < long * .9 ? 1 : 0);
      const q = hypot(x - eye[0], y - eye[1], z - eye[2]);
      d += .006 * exp(-((q / (r * 1.05)) ** 4)); d -= .0025 * exp(-(((q - r * 1.35) / (r * .3)) ** 2));
      d += .003 * exp(-(((x - eye[0] - r * 2) / .004) ** 2) - (((y - eye[1] - r * .55) / .004) ** 2));
    }
    return d;
  };
  const tall = max(...rows.map(b => b[2] + abs(b[4]))), broad = max(...rows.map(b => b[1]));
  return {
    box: [-.51, .525 - first, -tall - .02, tall + .02, broad + .02], field, fine: look.fine ?? 118, props: look.props,
    eye: { at: [eye[0], eye[1], eye[2] - r * .62], r: r * .94, look: [.12, .04, 1] }, iris: look.iris.map(v => v * .5) as V3, blades: fins(sp, look, c), more: look.more,
    rows, inks: {
      uGirth: Array.from({ length: 14 }, (_, i) => { const r0 = rows[min(i, rows.length - 1)]; return [r0[0], r0[1], r0[2], r0[4]]; }).flat(),
      uFace: [gx, gh * .42, gm, gh, nose, drop, first, long, eye[0], eye[1], r, look.scales, look.rays ?? 20, max(...sp.fins.filter(f => f.kind === 'caudal').flatMap(f => f.shape.map(p => abs(p[1])))), 0, 0], uHues: look.hues ?? new Array(16).fill(0),
    },
    skin: FISH + look.tone + PAINT };
}

const PAINT = `
void paint(Spot s,inout Coat o){
  float gx=uFace[0].x, gk=uFace[0].y, gm=uFace[0].z, gh=uFace[0].w, nose=uFace[1].x, drop=uFace[1].y, first=uFace[1].z, long_=uFace[1].w, er=uFace[2].z;
  vec3 p=s.p; Fish f; f.p=p; f.u=.5-p.x; vec3 g=girth(f.u); f.v=(p.y-g.z)/g.y; f.fin=s.part; f.along=s.c; f.out_=s.t; f.up=s.n.y;
  f.mottle=soft(p*9.); f.fine=soft(p*60.);
  float a=atan(p.y-g.z,abs(p.z)*g.y/max(g.x,.004))*g.y;
  // Scales are drawn only where the painted sheet can hold them. Smaller than that they would turn into a knitted pattern.
  vec2 q=vec2(-p.x,a)*uFace[2].w; vec2 dq=fwidth(q); float clear=1.-smoothstep(.16,.42,max(dq.x,dq.y));
  float edge=gx+gk*min(1.4,pow(abs(p.y-gm)/gh,2.));
  float head=smoothstep(-.004,.006,p.x-edge), tail=uGirth[13].w;
  if(s.part>.5){ f.sc=vec3(.35,.5,0.); if(s.part<1.5) f.along=.5+.5*(p.y-tail)/max(uFace[3].y,.02); else if(s.part>2.5) f.along=clamp((f.u-.25)*1.9,0.,1.); }
  else f.sc=mix(vec3(.35,.5,0.),tiles(q),clear*(1.-head));
  vec3 c=tone(f);
  if(s.part<.5){
    // Faces are never one flat colour: darker on the crown, paler at the throat, the cheek a little fuller than the plate behind it.
    c*=mix(1.,(1.02-.20*smoothstep(.2,.9,f.v)+.12*smoothstep(-.3,-.8,f.v))*(.88+.24*f.mottle),head);
    // Scales catch the light one by one, softly; the face is smooth.
    float t=(1.-head)*(1.-smoothstep(.92,1.,f.u)*.7);
    c*=mix(1.,(.95+.10*f.sc.y)*(1.02-.17*smoothstep(.58,1.,f.sc.x)),t);
    o.high=.0010*t*clear*(1.-f.sc.x*f.sc.x)+.0004*f.fine;
    // The side line, a row of tiny pores that feel the water move.
    float side=1.-smoothstep(.0010,.0036,abs(f.v-.26+.3*(f.u-.45)*(f.u-.45)-.24*(.5-f.u))*g.y); c*=1.-.20*side*t;
    // Behind the gill cover lies a soft shadow, before it the fold of the cheek.
    c*=1.-.42*smoothstep(.014,.0,abs(p.x-edge+.004))*step(p.x,edge); float fold=(p.x-edge-uFace[0].w*.22-.008)/.006; c*=1.-.14*exp(-fold*fold)*step(abs(p.y-gm),gh*.62);
    float lip=1.-smoothstep(.0012,.0055,abs(p.y-(nose-drop*(.5-first-p.x)))); c*=1.-.55*lip*step(.5-first-long_,p.x);
    vec2 e=p.xy-uFace[2].xy; float l=length(e); c*=1.-.42*head*(1.-smoothstep(er,er*1.35,l)); c=mix(c,c*1.18,head*smoothstep(.35*er,0.,abs(l-er*1.5))); c*=1.-.6*head*(1.-smoothstep(.0015,.004,length(e-vec2(er*2.,er*.55))));
    c*=.94+.12*f.fine;
  } else {
    // Soft fins: a clear skin stretched over thin rays that spread out from the body and fork toward the edge.
    float n=uFace[3].x, w=s.part<1.5?atan(p.y-tail,-.34-p.x)*n*1.15:s.part<2.5?s.c*n:(f.u-.45*max(0.,abs(p.y-g.z)-g.y))*n*2.1; w+=.10*f.mottle;
    float show=1.-smoothstep(.18,.5,fwidth(w)), ray=pow(.5+.5*cos(w*6.2832),4.), fork=pow(.5+.5*cos(w*12.566),6.)*smoothstep(.40,.75,s.t);
    ray=mix(.35,max(ray,.75*fork),show); float seg=1.-.07*show*step(.6,fract(s.t*24.))*ray, base=smoothstep(.0,.3,s.t);
    c*=mix(1.,(.80+.36*ray)*seg*(1.-.12*smoothstep(.8,1.,s.t)),base)*(.92+.16*f.mottle); o.high=.0009*ray*base*show; o.thin=base*(.60-.30*ray)*(s.part>1.5&&s.part<2.5?1.15:.8);
  }
  o.c=c;
}`;

const silver = (back: string, line: string) => `
vec3 tone(Fish f){
  vec3 back=${back}, side=ink(172.,182.,186.);
  float v=f.v+.10*(f.mottle-.5);
  // A mirror that takes the colour of the water: white below, silver on the flank, a green and violet shine where it turns into the dark back.
  vec3 c=mix(side*(.88+.20*f.sc.y),ink(206.,208.,204.),smoothstep(-.2,-.85,v)*.7);
  c=mix(c,ink(116.,160.,164.),.42*smoothstep(-.05,.34,v)); c=mix(c,ink(150.,148.,176.),.20*smoothstep(.25,.0,abs(v-.02)));
  c=mix(c,back*(.92+.16*f.sc.y),smoothstep(.22,.58,v)); c*=1.-.22*smoothstep(.6,1.,v);
  ${line}
  if(f.u<.21) c=mix(c,mix(ink(176.,184.,182.),back,smoothstep(.05,.6,v)),.6);
  if(f.fin>.5) c=mix(ink(138.,150.,152.),back,.38);
  return c;
}`;

const makers: Record<string, () => Form> = {
  parrotfish: () => fish(SPECIES.parrotfish, { eye: [.125, .36, .0135], iris: [.42, .2, .06], gill: .235, mouth: [.05, .5], scales: 30, rays: 18, props: true, tone: `
vec3 tone(Fish f){
  // Sea-green scales, each with a rosy edge; blue and gold bands on the face.
  vec3 teal=mix(ink(56.,134.,122.),ink(44.,96.,114.),smoothstep(.1,.8,f.v+.3*(f.mottle-.5))), rose=ink(178.,116.,108.);
  vec3 c=mix(teal,rose,smoothstep(.55,.95,f.sc.x)*(.22+.45*smoothstep(.3,-.7,f.v)));
  c=mix(c,ink(196.,150.,132.),.5*smoothstep(-.35,-.95,f.v)); c=mix(c,ink(150.,150.,96.),.35*smoothstep(.3,.0,abs(f.v+.1))*smoothstep(.45,.7,f.u));
  float face=smoothstep(.23,.17,f.u); c=mix(c,ink(56.,128.,126.),face);
  float band=sin((f.p.y+.55*f.p.x)*150.+2.*f.mottle); c=mix(c,ink(196.,152.,104.),face*.55*smoothstep(.1,.8,band)*smoothstep(.6,.0,f.v)); c=mix(c,ink(44.,88.,136.),face*.45*smoothstep(-.2,-.85,band));
  if(f.u<.03) c=ink(196.,204.,184.)*(.8+.2*f.fine);
  if(f.fin>.5){ c=mix(ink(172.,112.,112.),ink(52.,122.,134.),clamp(smoothstep(.68,.88,f.out_)+smoothstep(.26,.06,f.out_),0.,1.)); if(f.fin<1.5) c=mix(c,ink(214.,160.,88.),.6*smoothstep(.3,.5,f.out_)*smoothstep(.75,.6,f.out_)); if(f.fin>1.5&&f.fin<2.5) c=mix(ink(60.,140.,150.),ink(210.,150.,90.),smoothstep(.7,.1,f.along)); }
  return c;
}` }),
  garibaldi: () => fish({ ...SPECIES.garibaldi, body: [[0, .012, .018, -.03], [.035, .034, .052, -.022], [.09, .058, .105, -.004], [.17, .078, .162, .008], [.29, .09, .206, .012], [.44, .086, .212, .01], [.6, .066, .172, .006], [.74, .042, .11, .002], [.85, .024, .06, 0], [.94, .016, .048, 0], [1, .01, .044, 0]], fins: [
    { kind: 'dorsal', at: .27, shape: [[0, -.01], [.05, .045], [.13, .058], [.24, .052], [.33, .07], [.42, .085], [.5, .02], [.56, -.09], [.4, -.09], [.2, -.05]] }, { kind: 'anal', at: .52, shape: [[0, 0], [.07, .05], [.16, .085], [.25, .05], [.31, -.06], [.18, -.06]] },
    { kind: 'pectoral', at: .285, shape: [[0, 0], [.03, .08], [.075, .15], [.12, .13], [.11, .05], [.07, 0]] }, { kind: 'caudal', at: .96, shape: [[0, .042], [.06, .1], [.14, .135], [.19, .12], [.19, .07], [.15, 0], [.19, -.07], [.19, -.12], [.14, -.135], [.06, -.1], [0, -.042]] }] },
    { eye: [.125, .34, .0165], iris: [.4, .3, .06], gill: .25, mouth: [.045, .25], scales: 38, rays: 18, spiny: .004, tone: `
vec3 tone(Fish f){ vec3 c=mix(ink(218.,92.,22.),ink(230.,126.,40.),smoothstep(.4,-.8,f.v)+.4*(f.mottle-.5)); c=mix(c,ink(196.,72.,14.),.5*smoothstep(.45,.9,f.v)); c=mix(c,ink(196.,80.,20.),.25*smoothstep(.55,.95,f.sc.x)); if(f.fin>.5) c=mix(ink(226.,96.,18.),ink(236.,132.,40.),f.out_); return c; }` }),
  clownfish: () => fish(SPECIES.clownfish, { eye: [.115, .3, .0175], iris: [.34, .14, .03], gill: .235, mouth: [.045, .4], scales: 54, rays: 14, spiny: .004, tone: `
vec3 tone(Fish f){
  vec3 c=mix(ink(226.,92.,16.),ink(238.,128.,34.),smoothstep(.3,-.7,f.v)+.3*(f.mottle-.5)); c=mix(c,ink(178.,58.,10.),.5*smoothstep(.5,1.,f.v));
  // Three white bands, edged in black. No two fish wear them quite alike.
  float w=.016*sin(f.v*3.+1.)+.012*(f.mottle-.5), a=abs(f.u-.225-w+.03*f.v*f.v)-.03, b=abs(f.u-.5-w*1.4-.05*exp(-pow((f.v+.05)*2.6,2.))*sign(.5-f.u))-.04, t=abs(f.u-.86-w*.5)-.026, d=min(min(a,b),t);
  if(f.fin<1.5||f.fin>2.5){ if(f.fin>.5&&f.fin<1.5) d=1.; c=mix(c,ink(20.,17.,17.),1.-smoothstep(.007,.013,d)); c=mix(c,ink(232.,232.,226.),1.-smoothstep(-.003,.003,d)); }
  if(f.fin>.5){ float rim=smoothstep(.8,.9,f.out_); c=mix(c,ink(18.,15.,16.),rim); c=mix(c,ink(214.,214.,210.),smoothstep(.965,.99,f.out_)*.7); }
  return c;
}` }),
  butterflyfish: () => fish(SPECIES.butterflyfish, { eye: [.135, .24, .0165], iris: [.05, .035, .02], gill: .255, mouth: [.03, .15], scales: 42, rays: 20, spiny: .006, tone: `
vec3 tone(Fish f){
  // Pearl in front, sun yellow behind, fine lines that meet at right angles, a black mask over the eye.
  vec3 pearl=ink(224.,222.,208.), sun=ink(236.,178.,26.);
  float back=smoothstep(.52,.72,f.u+.12*f.v+.04*(f.mottle-.5)); vec3 c=mix(pearl,sun,back);
  float up=step(.02,f.p.y-.1*(f.p.x)), l=up>.5?f.p.x*.72+f.p.y*.7:f.p.x*.72-f.p.y*.7; float wire=smoothstep(.72,.95,abs(sin(l*(up>.5?46.:38.))));
  c=mix(c,ink(104.,104.,112.),wire*.72*(1.-back)*smoothstep(.24,.3,f.u)*smoothstep(-.9,-.6,f.v));
  float mask=1.-smoothstep(.017,.024,abs(f.u-.135-.05*max(0.,f.v)+.02*f.v*f.v)); c=mix(c,ink(16.,15.,18.),mask*step(f.fin,.5));
  if(f.fin>.5){ c=mix(sun,ink(240.,196.,60.),f.out_); if(f.fin>2.5){ c=mix(c,pearl,smoothstep(.3,.05,f.along)*.6); c=mix(c,ink(16.,15.,18.),smoothstep(.93,.97,f.out_)); if(f.p.y>0.) c=mix(c,ink(16.,15.,18.),1.-smoothstep(.02,.026,length(f.p.xy-vec2(-.25,.175)))); } if(f.fin<1.5) c=mix(c,ink(20.,18.,18.),smoothstep(.76,.8,f.out_)*smoothstep(.9,.86,f.out_)); if(f.fin>1.5&&f.fin<2.5) c=ink(214.,214.,206.); }
  return c;
}` }),
  wrasse: () => fish(SPECIES.wrasse, { eye: [.1, .34, .0095], iris: [.3, .16, .05], gill: .215, mouth: [.04, .2], scales: 52, rays: 20, tone: `
vec3 tone(Fish f){
  // A blue head, two black bands with a pale one between, then green.
  float w=f.u+.02*f.v*f.v+.012*(f.mottle-.5); vec3 c=mix(ink(36.,68.,132.),ink(62.,108.,158.),smoothstep(.3,-.6,f.v)); vec3 green=mix(ink(48.,112.,90.),ink(104.,158.,128.),smoothstep(.2,-.8,f.v));
  green=mix(green,ink(30.,96.,106.),.35*smoothstep(.55,.95,f.sc.x)); c=mix(c,green,smoothstep(.40,.412,w));
  float band=(1.-smoothstep(.018,.024,abs(w-.262)))+(1.-smoothstep(.02,.026,abs(w-.386))); vec3 pale=ink(166.,206.,212.); c=mix(c,pale,smoothstep(.262,.27,w)*smoothstep(.386,.378,w)); c=mix(c,ink(14.,16.,26.),clamp(band,0.,1.));
  if(f.fin>.5){ c=mix(ink(38.,120.,150.),ink(110.,186.,190.),f.out_); c=mix(c,ink(22.,40.,96.),smoothstep(.2,.35,f.out_)*smoothstep(.6,.45,f.out_)*.6); if(f.fin>1.5&&f.fin<2.5) c=mix(ink(150.,190.,196.),ink(16.,20.,40.),smoothstep(.85,.95,f.out_)); }
  return c;
}` }),
  rockfish: () => fish({ ...SPECIES.rockfish, body: [[0, .02, .03, -.018], [.03, .044, .055, -.016], [.09, .072, .092, -.004], [.17, .09, .128, .006], [.28, .096, .15, .01], [.42, .086, .146, .008], [.58, .064, .114, .004], [.72, .042, .074, 0], [.84, .026, .046, 0], [.93, .018, .042, 0], [1, .01, .04, 0]], fins: [
    { kind: 'dorsal', at: .25, shape: [[0, -.01], [.03, .07], [.09, .115], [.16, .105], [.24, .07], [.29, .04], [.33, .07], [.41, .075], [.48, .01], [.52, -.08], [.3, -.06]] }, { kind: 'anal', at: .62, shape: [[0, 0], [.04, .07], [.1, .085], [.16, .04], [.2, -.03], [.1, -.05]] },
    { kind: 'pectoral', at: .29, shape: [[0, 0], [.015, .09], [.05, .165], [.1, .18], [.14, .13], [.13, .05], [.08, 0]] }, { kind: 'caudal', at: .955, shape: [[0, .04], [.06, .09], [.14, .11], [.175, .09], [.165, 0], [.175, -.09], [.14, -.11], [.06, -.09], [0, -.04]] }] },
    { eye: [.13, .46, .0225], iris: [.4, .2, .05], gill: .29, mouth: [.095, .42], scales: 62, rays: 15, spiny: .018, pelvic: 1.25, tone: `
vec3 tone(Fish f){
  // Rust and cream in clouds, like the rock it rests on.
  float a=smoothstep(.4,.6,f.mottle+.12*f.v), b=smoothstep(.52,.64,soft(f.p*16.+4.)); vec3 c=mix(ink(170.,122.,92.),ink(118.,64.,44.),a); c=mix(c,ink(70.,44.,35.),b*.7*smoothstep(-.5,.3,f.v)); c=mix(c,ink(212.,172.,136.),smoothstep(-.35,-.9,f.v)*.75);
  float bar=1.-smoothstep(.012,.024,abs(abs(f.p.y-.02+.5*(f.u-.13))-.03)); c=mix(c,ink(84.,40.,28.),bar*.6*smoothstep(.27,.2,f.u)*smoothstep(.14,.17,f.u));
  c=mix(c,ink(214.,176.,142.),.45*smoothstep(.60,.74,soft(f.p*34.+9.))); if(f.fin>.5){ c=mix(ink(124.,70.,50.),ink(172.,122.,90.),smoothstep(.4,.6,soft(f.p*20.))); c*=.75+.4*f.mottle; }
  return c;
}` }),
  tang: () => fish(SPECIES.tang, { eye: [.13, .42, .0135], iris: [.06, .04, .03], gill: .235, mouth: [.03, .2], scales: 96, rays: 22, tone: `
vec3 tone(Fish f){
  // Deep blue with a black palette on the side and a yellow tail.
  vec3 c=mix(ink(28.,76.,196.),ink(48.,112.,214.),smoothstep(.3,-.8,f.v)+.3*(f.mottle-.5)), ebony=ink(14.,15.,28.);
  float arc=abs(length((f.p.xy-vec2(-.03,.0))*vec2(.62,1.))-.135), top=smoothstep(.36,.46,f.v+.25*(f.u-.4)); float dark=max(top*smoothstep(.12,.2,f.u),(1.-smoothstep(.026,.034,arc))*smoothstep(-.32,-.1,f.v+.6*(f.u-.4))); dark=max(dark,smoothstep(.6,.68,f.u)*smoothstep(.62,.5,abs(f.v)*(1.2-.4*f.u)));
  c=mix(c,ebony,dark); float gold=smoothstep(.83,.88,f.u-.12*abs(f.v)*step(f.fin,.5)); if(f.fin<1.5) c=mix(c,ink(240.,190.,20.),gold*smoothstep(.95,.7,abs(f.v)*step(f.fin,.5)));
  if(f.fin>2.5) c=mix(ink(30.,80.,200.),ebony,smoothstep(.78,.9,f.out_)); if(f.fin>.5&&f.fin<1.5){ c=ink(240.,194.,26.); c=mix(c,ebony,smoothstep(.42,.47,abs(f.along-.5))); } if(f.fin>1.5&&f.fin<2.5) c=mix(ink(30.,80.,200.),ink(238.,196.,40.),smoothstep(.5,.75,f.out_));
  return c;
}` }),
  sardine: () => fish(SPECIES.sardine, { eye: [.095, .16, .0125], iris: [.42, .42, .36], gill: .215, mouth: [.05, .1], scales: 44, rays: 16, pelvic: .6, fine: 100, tone: silver('ink(44.,92.,112.)', `float dots=1.-smoothstep(.007,.0125,length(vec2(fract(f.u*13.)-.5,0.)/13.+vec2(0.,f.p.y-.028))); c=mix(c,ink(34.,48.,58.),dots*.75*smoothstep(.22,.26,f.u)*smoothstep(.86,.7,f.u));`) }),
  silverside: () => fish(SPECIES.silverside, { eye: [.075, .2, .0115], iris: [.45, .45, .38], gill: .185, mouth: [.035, .1], scales: 50, rays: 14, pelvic: .5, fine: 100, tone: silver('ink(82.,122.,116.)', `float l=1.-smoothstep(.006,.011,abs(f.p.y-.008)); c=mix(c,ink(226.,232.,232.),l*.8*step(.18,f.u)); c=mix(c,ink(60.,104.,120.),.7*(1.-smoothstep(.0,.004,abs(f.p.y-.02)))*step(.18,f.u));`) }),
  // A round strong body with a flat back, a blunt face and a large dark eye.
  flyingFish: () => fish({ ...SPECIES.flyingFish, body: [[0, .009, .013, -.004], [.018, .023, .026, -.004], [.05, .036, .041, -.002], [.1, .047, .054, 0], [.17, .055, .063, 0], [.28, .058, .068, 0], [.42, .055, .065, 0], [.56, .047, .056, .001], [.7, .035, .043, .003], [.82, .022, .03, .004], [.92, .0135, .022, .005], [1, .008, .019, .005]] }, { eye: [.082, .2, .0165], lens: 2.15, iris: [.13, .15, .15], gill: .2, mouth: [.03, .3], scales: 58, rays: 17, pelvic: 1.7, spread: true, fine: 100, tone: silver('ink(34.,58.,92.)', '').replace('return c;', `if(f.fin>1.5&&f.fin<2.5) c=mix(ink(62.,80.,104.),ink(150.,164.,172.),.25+.5*smoothstep(.55,1.,f.out_)+.4*(f.mottle-.5)); return c;`) }),
  sailfish: () => fish(SPECIES.sailfish, { eye: [.262, .2, .0085], iris: [.3, .34, .36], gill: .345, mouth: [.075, .06], scales: 150, rays: 26, spiny: .004, pelvic: 0, from: .2, tone: `
vec3 tone(Fish f){
  // Midnight blue above, silver below, with pale bars that light up when it hunts.
  float v=f.v+.1*(f.mottle-.5); vec3 c=mix(ink(178.,190.,196.),ink(26.,46.,84.),smoothstep(-.12,.3,v)); c=mix(c,ink(98.,74.,56.),.25*(1.-smoothstep(.0,.25,abs(v-.05))));
  float bar=smoothstep(.3,.8,sin(f.u*74.+.5*sin(f.v*3.))); c=mix(c,ink(104.,146.,176.),bar*.32*smoothstep(-.7,-.1,v)*smoothstep(.36,.42,f.u)*smoothstep(.95,.8,f.u));
  if(f.fin>.5){ c=ink(30.,52.,104.); if(f.fin>2.5&&f.p.y>0.){ vec3 g=plates(vec3(f.p.xy*30.,1.),.7); c=mix(ink(34.,64.,132.),ink(12.,18.,44.),(1.-smoothstep(.16,.26,g.y))*.9); } }
  return c;
}`, more: tube => tube([[.505, -.004, 0], [.44, -.003, 0], [.37, -.001, 0], [.31, .001, 0], [.27, .003, 0]], t => .0018 + .0125 * t ** 1.5, 28, 10) }),
  lantern: () => fish({ ...SCHOOLS.lantern, body: [[0, .02, .028, -.008], [.04, .042, .062, -.004], [.12, .06, .096, 0], [.24, .066, .112, 0], [.4, .058, .102, 0], [.58, .042, .074, .002], [.75, .026, .044, .003], [.88, .016, .03, .002], [1, .008, .026, 0]], fins: [
    { kind: 'dorsal', at: .4, shape: [[0, -.01], [.04, .08], [.08, .085], [.14, .02], [.18, -.03]] }, { kind: 'anal', at: .55, shape: [[0, 0], [.04, .06], [.09, .05], [.18, -.02]] }, { kind: 'caudal', at: .96, shape: [[0, .02], [.07, .09], [.16, .14], [.17, .12], [.1, .02], [.08, 0], [.1, -.02], [.17, -.12], [.16, -.14], [.07, -.09], [0, -.02]] }] },
    { eye: [.115, .24, .028], iris: [.10, .26, .30], gill: .26, mouth: [.11, .12], scales: 34, rays: 13, pelvic: .8, fine: 96, tone: `
vec3 tone(Fish f){
  // Dark silver, with rows of small lamps along the belly.
  vec3 c=mix(ink(182.,192.,196.),ink(84.,96.,112.),smoothstep(-.45,.60,f.v+.14*(f.mottle-.5))); c=mix(c,ink(136.,166.,180.),.35*smoothstep(.3,.0,abs(f.v-.05))); c*=.90+.2*f.sc.y; vec2 q=vec2(fract(f.u*15.)-.5,0.)/15.; float g=girth(f.u).y;
  float lamp=1.-smoothstep(.003,.0095,length(q+vec2(0.,(f.v+.62)*g))); lamp=max(lamp,(1.-smoothstep(.002,.0080,length(vec2(fract(f.u*8.+.3)-.5,0.)/8.+vec2(0.,(f.v+.16)*g)))));
  if(f.fin<.5) c=mix(c,ink(110.,230.,255.),lamp*smoothstep(.1,.16,f.u)*smoothstep(.95,.85,f.u)); else c=ink(104.,120.,130.);
  return c;
}` }),
};

/** The fish of the shoals share one painter: a back, a belly and a third colour, worn in the pattern of their kind. */
const SHOAL = `
vec3 tone(Fish f){
  vec3 top=uHues[0].xyz, low=uHues[1].xyz, mark=uHues[2].xyz; float kind=uHues[3].x, v=f.v+.14*(f.mottle-.5);
  vec3 c=mix(low,top,smoothstep(-.35,.45,v)); float body=smoothstep(.2,.26,f.u);
  if(kind==53.||kind==55.){ c=mix(mix(low,ink(200.,208.,210.),.45)*(.90+.18*f.sc.y),top,smoothstep(.12,.55,v)); if(kind==55.) c=mix(c,mark,smoothstep(.1,.4,sin(f.u*88.+3.*sin(f.v*5.)))*smoothstep(.12,.35,v)*body); else c=mix(c,mark,.4*(1.-smoothstep(.03,.09,abs(f.v-.1)))); }
  if(kind==50.||kind==51.){ float a=min(abs(f.u-.13-.03*f.v),min(abs(f.u-.42+.05*f.v),abs(f.u-.72+.06*f.v))); c=mix(c,mark,1.-smoothstep(.028,.04,a+.008*f.mottle)); }
  if(kind==48.){ c=mix(c,mark,smoothstep(.84,.9,f.u)); }
  if(kind==52.) c=mix(c,mark,smoothstep(.55,.95,f.sc.x)*.3);
  if(kind==54.||kind==57.){ float b=smoothstep(.5,.64,grain(f.p*15.+4.)); c=mix(c,mark,b*.65*smoothstep(-.6,.2,v)); if(kind==57.){ vec3 g=plates(f.p*34.,.8); c=mix(c,mark,(1.-smoothstep(.16,.26,g.y))*step(.4,g.z)); } }
  if(kind>=58.){ float l=1.-smoothstep(.006,.011,length(vec2((fract(f.u*15.)-.5)/15.,(f.v+.6)*girth(f.u).y))); c=mix(c*.55,ink(110.,230.,255.),l*step(f.fin,.5)*step(.1,f.u)); }
  if(f.fin>.5) c=mix(mix(low,top,.6),mark,(kind==48.&&f.fin<1.5)?1.:.3*f.out_);
  return c;
}`;
const lin = (h: string) => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);

/** Any other fish of the shoals that is built like a fish. Eels, rattails and flatfish keep their own shapes. */
export function shoalFish(id: string): Form | undefined {
  const sp = SCHOOLS[id];
  if (!sp || sp.pattern < 48 || sp.pattern > 59 || !sp.fins.some(f => f.kind === 'caudal') || max(...sp.body.map(b => b[1])) > .16) return;
  const c = curve(sp.body), h = c(.1, 1);
  return fish({ ...sp, body: [...sp.body.slice(0, -1), [1, .006, sp.body[4][2] * .8, 0]] }, {
    eye: [.105, .26, min(.019, max(.008, h * .16))], iris: sp.pattern >= 58 ? [.1, .28, .3] : [.36, .3, .16], gill: .235, mouth: [.045, .2], scales: 48, rays: 16, pelvic: .8,
    tone: SHOAL, hues: [...lin(sp.top), 1, ...lin(sp.belly), 1, ...lin(sp.accent), 1, sp.pattern, 0, 0, 0],
  });
}
export const FISHES = makers;

/** The angler of the deep: mostly mouth, a skin like old leather, and one small light to call with. */
export function angler(): Form {
  const body = trunk([[.02, .1, .1, .12, .03], [.06, .16, .16, .2, .015], [.15, .205, .225, .26, 0], [.28, .22, .25, .27, 0], [.43, .185, .215, .22, .008], [.6, .115, .14, .135, .012], [.75, .058, .074, .07, .008], [.88, .03, .045, .043, .002], [1, .01, .036, .036, 0]]);
  const jaw = egg(.4, -.15, 0, .13, .055, .15, .32), gape = egg(.53, -.03, 0, .17, .036, .16, -.2), brow = egg(.36, .15, .1, .09, .035, .045, -.4), stub = limb([.27, .2, 0], [.33, .285, 0], .03, .012);
  const field: Field = (x, y, z) => {
    let d = melt(melt(melt(body(x, y, z), jaw(x, y, z), .05), brow(x, y, z), .05), stub(x, y, z), .03);
    d = carve(d, -gape(x, y, z), .02);
    d += .012 * exp(-((hypot(x - .33, y - .115, z - .165) / .03) ** 4));
    // Folds of loose skin behind the jaw.
    if (x < .28 && x > .02) d += .005 * Math.sin(x * 74 + y * 16) * exp(-(((x - .16) / .09) ** 2)) * (y < .1 ? 1 : 0);
    return d;
  };
  const rays = (rows: number[][]) => rows;
  return {
    box: [-.51, .56, -.3, .31, .24], field, fine: 72,
    eye: { at: [.33, .115, .158], r: .024, look: [.35, .1, 1] }, iris: [.16, .2, .2],
    blades: [
      { part: 3, fan: true, root: [-.1, 0, 0], span: [-1, 0, 0], chord: [0, 1, 0], long: .19, thick: .006, ribs: 26, notch: .018, edge: rays([[0, .06, .165], [.3, .05, .24], [.65, .02, .22], [1, .005, .1]]) },
      { part: 3, fan: true, root: [-.13, 0, 0], span: [-1, 0, 0], chord: [0, -1, 0], long: .16, thick: .006, ribs: 22, notch: .015, edge: rays([[0, .05, .14], [.4, .03, .19], [1, .005, .09]]) },
      { part: 1, fan: true, root: [-.44, -.14, 0], span: [0, 1, 0], chord: [-1, 0, 0], long: .28, thick: .007, ribs: 32, notch: .02, edge: rays([[0, .06, .1], [.2, .02, .2], [.36, -.04, .23], [.64, -.04, .23], [.8, .02, .2], [1, .06, .1]]) },
      { part: 2, fan: true, root: [.05, -.07, .185], span: [-.3, -1, 0], chord: [-.72, -.1, .66], long: .1, thick: .005, ribs: 18, notch: .012, edge: rays([[0, -.02, .1], [.4, -.02, .15], [.8, -.02, .12], [1, -.02, .06]]) },
    ],
    more: tube => {
      tube([[.325, .27, 0], [.345, .35, 0], [.4, .42, 0], [.48, .45, 0], [.56, .43, 0], [.61, .385, 0], [.63, .35, 0]], t => .0085 - .004 * t, 4, 7);
      tube([[.625, .362, 0], [.629, .352, 0], [.636, .338, 0], [.643, .323, 0], [.65, .308, 0], [.655, .297, 0], [.657, .291, 0]], t => .001 + .026 * Math.sin(Math.PI * min(1, t * .98)) ** .7, 4, 10);
      // Teeth like needles, long and short, leaning back into the mouth.
      for (const low of [0, 1]) for (let i = 0; i < 11; i++) {
        const a = (i / 10 - .5) * 2.3 + .05 * Math.sin(i * 7), long = (.022 + .02 * ((i * .618) % 1)) * (1 - .25 * abs(a)), way = low ? 1 : -1;
        const x = .355 + .125 * Math.cos(a), y = low ? -.054 - .006 * Math.cos(a) : .008 - .008 * Math.cos(a), z = (low ? .134 : .146) * Math.sin(a);
        tube([[x, y - way * .02, z], [x + .008, y + way * long * .45, z * .98], [x - .008, y + way * long, z * .9]], t => .0044 * (1 - .93 * t), 21, 5);
      }
    },
    skin: `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float big=grain(p*5.), mid=grain(p*17.), fine=grain(p*60.); vec3 g=plates(p*vec3(26.,26.,26.),.95); float wart=(1.-smoothstep(.1,.38,g.y))*step(.45,g.z), hide=ridge(p*vec3(12.,18.,18.));
  vec3 c=mix(ink(32.,29.,35.),ink(64.,55.,58.),smoothstep(.35,.7,big)); c*=.55+.7*hide; c=mix(c,ink(98.,86.,86.),wart*.4); c=mix(c,ink(84.,70.,74.),.35*smoothstep(-.3,-.9,s.n.y));
  // Inside the mouth it is dark and wet.
  float in_=1.-smoothstep(.9,1.08,length((p-vec3(.53,-.028,0.))/vec3(.18,.046,.168))); if(s.part<.5) c=mix(c,mix(ink(44.,30.,32.),ink(14.,10.,12.),smoothstep(.46,.36,p.x)),in_);
  if(s.part>.5){ float ray=pow(.5+.5*cos(s.c*62.),2.); c=mix(ink(40.,34.,38.),ink(112.,90.,86.),ray*.7)*(.7+.5*fine); o.thin=smoothstep(.2,.6,s.t)*(.5-.35*ray); }
  c*=.8+.4*fine; o.c=c; o.high=(.006*wart+.004*hide)*(1.-in_)*step(s.part,.5);
}` };
}
