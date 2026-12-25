// Seals, sea lions, otters, dolphins and whales.
import { type Field, type Form, carve, egg, limb, melt, trunk } from './sculpt';
import type { V3 } from '../math';

const { sin, exp, max, min, hypot } = Math;
const bump = (x: number, y: number, z: number, cx: number, cy: number, cz: number, r: number) => exp(-((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / (r * r));
/** A line pressed into the skin, like a closed mouth. */
const crease = (d: number, w: number) => exp(-((d / w) ** 2));

/** Short wet fur: fine streaks that lie back along the body. */
const FUR = `
float coat(vec3 p,float along,float across){ return .6*vnoise(vec3(p.x*along,p.y*across,p.z*across))+.4*vnoise(vec3(p.x*along*2.3,p.y*across*2.1,p.z*across*2.1)+5.); }
`;

function whiskers(tube: Parameters<NonNullable<Form['more']>>[0], at: V3, long: number, n: number) {
  for (const side of [-1, 1]) for (let j = 0; j < n; j++) {
    const row = j % 3, up = .006 - row * .006, out = .3 + .7 * (Math.floor(j / 3) / Math.max(1, Math.ceil(n / 3) - 1)), x = at[0] - Math.floor(j / 3) * .0055;
    const root: V3 = [x, at[1] + up, side * (at[2] + Math.floor(j / 3) * .003)];
    tube([0, .33, .66, 1].map((t): V3 => [root[0] + long * (.42 * t - .5 * t * t * out), root[1] + long * (.12 - row * .16) * t - long * .28 * t * t, root[2] + side * long * out * .85 * t]), t => .0009 * (1 - .75 * t), 32, 3);
  }
}

export function seal(): Form {
  const body = trunk([[0, .012, .012, .014, .002], [.012, .026, .022, .024, .003], [.035, .04, .036, .034, .006], [.065, .056, .052, .044, .01], [.1, .066, .06, .055, .012], [.14, .069, .061, .064, .009], [.2, .078, .068, .08, .002], [.29, .104, .087, .101, -.004], [.41, .123, .099, .113, -.006], [.54, .114, .09, .1, -.004], [.67, .083, .067, .073, -.002], [.78, .051, .044, .047, 0], [.86, .031, .029, .03, 0], [.92, .02, .018, .018, 0]]);
  const pad = egg(.482, -.003, .0135, .02, .017, .017), chin = egg(.468, -.024, 0, .024, .011, .018), brow = egg(.425, .043, .03, .02, .01, .017), shoulder = egg(.235, -.04, .062, .062, .044, .04, .5), hip = egg(-.33, -.004, .026, .062, .03, .022);
  const field: Field = (x, y, z) => {
    let d = body(x, y, z);
    if (x > .36) {
      d = melt(melt(melt(d, pad(x, y, z), .012), chin(x, y, z), .012), brow(x, y, z), .018);
      d = carve(d, -(hypot(x - .43, y - .028, z - .049) - .0155), .008);
      d += .0035 * crease(y + .017 - .22 * max(0, .47 - x) + .1 * max(0, x - .488), .0032) * (x > .43 ? 1 : 0);
      d += .006 * exp(-(((x - .501) / .006) ** 2) - (((y - .013 + (z - .006) * .7) / .0055) ** 2) - (((z - .0068) / .0032) ** 2));
      d += .003 * bump(x, y, z, .374, .022, .062, .006);
    }
    d = melt(melt(d, shoulder(x, y, z), .05), hip(x, y, z), .03);
    // The soft rolls of a fat neck.
    if (x > .2 && x < .4) d += .0022 * sin(x * 150 + y * 24) * exp(-(((x - .31) / .042) ** 2)) * (.6 - 4 * y);
    return d;
  };
  return {
    box: [-.45, .52, -.13, .11, .14], field, fine: 116,
    eye: { at: [.43, .028, .0465], r: .0155, look: [.55, .2, 1] }, iris: [.03, .02, .014],
    blades: [
      { part: 2, root: [.23, -.062, .072], span: [-.62, -.52, .52], long: .135, thick: .12, root2: .35, ribs: 16, edge: [[0, -.01, .052], [.3, -.02, .056], [.6, -.02, .056], [.82, -.008, .056], [.94, .006, .05], [1, .022, .04]], notch: .004 },
      { part: 2, root: [-.365, 0, .012], span: [-1, 0, .2], long: .15, chord: [0, -1, 0], thick: .1, root2: .3, ribs: 18, edge: [[0, -.022, .022], [.3, -.03, .03], [.6, -.044, .044], [.84, -.056, .056], [.95, -.054, .054], [1, -.044, .044]], notch: .003 },
    ],
    more: tube => whiskers(tube, [.488, -.002, .022], .085, 12),
    skin: FUR + `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float up=s.n.y, f=coat(p,46.,300.), big=grain(p*7.), mid=grain(p*19.);
  float back=smoothstep(-.55,.75,up+(big-.5)*.9);
  vec3 c=mix(ink(196.,190.,176.),ink(98.,102.,104.),back);
  // Rings and blots, crowded on the back and thin on the belly, no two the same size.
  vec3 q=p*vec3(24.,29.,29.)+1.5*vec3(vnoise(p*13.),vnoise(p*13.+5.),vnoise(p*13.+9.)); vec3 g=plates(q,.95);
  float dotty=(1.-smoothstep(.16+.24*g.z,.3+.26*g.z,g.y+.25*(mid-.5)))*step(.3,g.z);
  float ring=smoothstep(.15,.03,abs(g.y-.50-.12*(mid-.5)))*step(.55,g.z)*smoothstep(.30,.62,vnoise(p*31.+2.));
  float body=smoothstep(.43,.3,p.x);
  c=mix(c,ink(46.,46.,47.),dotty*(.35+.5*back)*(.35+.65*body)*smoothstep(-.75,.1,up));
  c=mix(c,ink(214.,208.,192.),ring*.4*back*body);
  c=mix(c,ink(84.,82.,78.),.55*smoothstep(.36,.47,p.x)*smoothstep(-.2,.6,up));
  c=mix(c,ink(60.,60.,62.),.45*freckles(p,58.,.30)*back); c*=.62+.72*f; c*=.80+.36*mid; c*=.86+.26*ridge(vec3(p.x*20.,p.y*70.,p.z*70.)+big);
  float nose=smoothstep(.492,.5,p.x)*smoothstep(.0,.008,p.y);
  c=mix(c,ink(34.,32.,32.),nose);
  float pad=exp(-pow(length((p-vec3(.486,-.002,sign(p.z)*.017))*vec3(1.,1.,1.))/.02,4.));
  float pore=(1.-smoothstep(.1,.26,length(fract(vec2(p.x*150.,p.y*150.))-.5)))*pad*(1.-nose);
  c*=1.-.55*pore;
  if(s.part>1.5){ c=mix(ink(88.,88.,86.),c,.5)*(.75+.4*f); float claw=smoothstep(.86,.95,s.t)*step(.5,sin(s.c*31.)); c=mix(c,ink(30.,27.,25.),claw*.8*step(0.,p.x)); }
  o.c=c; o.high=.0009*f-.0008*pore;
}` };
}

export function seaLion(): Form {
  const body = trunk([[0, .012, .012, .013, .004], [.012, .023, .02, .019, .005], [.035, .031, .027, .025, .006], [.06, .039, .036, .031, .01], [.09, .05, .05, .038, .013], [.125, .054, .053, .045, .014], [.17, .055, .05, .056, .008], [.24, .071, .065, .078, -.002], [.33, .099, .088, .102, -.008], [.43, .108, .092, .101, -.008], [.56, .088, .076, .08, -.004], [.69, .057, .052, .054, 0], [.79, .036, .034, .034, 0], [.87, .02, .02, .02, 0], [.91, .013, .013, .013, 0]]);
  const pad = egg(.483, .0, .0115, .019, .015, .014), chin = egg(.462, -.02, 0, .03, .009, .015), brow = egg(.417, .042, .026, .019, .009, .014), shoulder = egg(.225, -.032, .062, .075, .05, .045, .4), chest = egg(.19, -.055, 0, .09, .05, .06);
  const crest = egg(.36, .055, 0, .04, .018, .024);
  const field: Field = (x, y, z) => {
    let d = body(x, y, z);
    if (x > .31) {
      d = melt(melt(melt(melt(d, pad(x, y, z), .01), chin(x, y, z), .012), brow(x, y, z), .014), crest(x, y, z), .03);
      d = carve(d, -(hypot(x - .421, y - .029, z - .0415) - .0135), .007);
      d += .003 * crease(y + .012 - .2 * max(0, .46 - x) + .1 * max(0, x - .49), .0028) * (x > .41 ? 1 : 0);
      d += .005 * exp(-(((x - .501) / .005) ** 2) - (((y - .013) / .004) ** 2) - (((z - .0058) / .003) ** 2));
    }
    d = melt(melt(d, shoulder(x, y, z), .05), chest(x, y, z), .06);
    if (x > .18 && x < .38) d += .0018 * sin(x * 170 + y * 30) * exp(-(((x - .29) / .04) ** 2));
    return d;
  };
  return {
    box: [-.43, .52, -.13, .11, .13], field, fine: 116,
    eye: { at: [.421, .029, .039], r: .0128, look: [.5, .15, 1] }, iris: [.035, .02, .012], props: true,
    blades: [
      { part: 2, root: [.207, -.034, .068], span: [-.36, -.1, .93], long: .315, thick: .085, curl: -.04, root2: .42, ribs: 28, edge: [[0, -.02, .078], [.15, -.032, .07], [.35, -.036, .068], [.55, -.022, .078], [.75, .012, .092], [.9, .046, .098], [1, .08, .096]], notch: .0025 },
      { part: 2, root: [-.355, 0, .012], span: [-1, -.04, .3], long: .155, thick: .09, root2: .3, ribs: 18, chord: [0, 0, -1], edge: [[0, -.018, .014], [.35, -.026, .018], [.7, -.036, .024], [.92, -.036, .024], [1, -.026, .016]], notch: .006 },
    ],
    more: tube => {
      whiskers(tube, [.488, .002, .02], .1, 12);
      for (const s of [-1, 1]) tube([[.372, .031, s * .0525], [.363, .029, s * .06], [.352, .025, s * .064], [.343, .021, s * .064]], t => .0055 * Math.sqrt(max(.02, 1 - t)), 26, 7);
    },
    skin: FUR + `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float up=s.n.y, f=coat(p,40.,270.), big=grain(p*6.), mid=grain(p*17.);
  float back=smoothstep(-.6,.6,up+(big-.5)*.7);
  vec3 c=mix(ink(126.,94.,62.),ink(72.,52.,37.),back);
  c=mix(c,ink(150.,118.,82.),.55*smoothstep(.34,.42,p.x)*smoothstep(.2,-.4,up)); c=mix(c,ink(104.,78.,54.),.30*smoothstep(.55,.80,mid)*back); c=mix(c,ink(150.,132.,116.),.40*max(scars(p,10.,.24,1.-step(.5,s.part)),.8*rakes(p,8.,.2)*(1.-step(.5,s.part))));
  // Wet fur parts into darker locks.
  float lock=ridge(vec3(p.x*15.,p.y*52.,p.z*52.)+big);
  c*=.52+.66*lock; c*=.66+.62*f;
  float nose=smoothstep(.492,.5,p.x)*smoothstep(-.001,.007,p.y);
  c=mix(c,ink(26.,22.,21.),nose);
  float pad=exp(-pow(length(p-vec3(.486,0.,sign(p.z)*.014))/.018,4.)), pore=(1.-smoothstep(.1,.26,length(fract(p.xy*165.)-.5)))*pad*(1.-nose);
  c=mix(c,ink(142.,112.,82.)*(.8+.3*f),pad*.4*(1.-nose)); c*=1.-.6*pore;
  if(s.part>1.5){
    // Flippers are bare black leather, creased along the fingers.
    float bare=smoothstep(.12,.34,s.t), fold=sin(s.c*36.+3.*big); vec3 skin=ink(44.,38.,35.)*(.7+.6*mid);
    c=mix(c,skin,bare); o.high=.0012*fold*bare*s.t+.0008*ridge(p*vec3(80.,60.,120.));
  }
  o.c=c; o.high+=.0011*lock+.0007*f-.0009*pore;
}` };
}

export function seaOtter(): Form {
  // It floats on its back: chest up, chin tucked in, so the face looks up and over the water. The head is modelled
  // looking ahead and then tipped back about the neck.
  const nx = .53, ny = .848, cx = .432, cy = .03;
  const tip = (X: number, Y: number): [number, number] => [cx + (X - .39) * nx + (Y - .134) * ny, cy + (X - .39) * ny - (Y - .134) * nx];
  const body = trunk([[.075, .03, .028, .03, .002], [.1, .062, .056, .06, .004], [.14, .078, .064, .072, .006], [.2, .09, .072, .084, .004], [.3, .11, .084, .1, 0], [.42, .124, .094, .106, -.002], [.56, .126, .092, .1, -.006], [.7, .106, .074, .08, -.012], [.82, .07, .05, .052, -.024], [.9, .046, .033, .034, -.034], [.97, .034, .025, .025, -.042]]);
  const skull = egg(.4, .142, 0, .078, .066, .078), neck = egg(.35, .12, 0, .07, .062, .078), cheek = egg(.436, .122, .042, .04, .036, .034), pad = egg(.483, .126, .015, .024, .021, .029), chin = egg(.466, .102, 0, .028, .015, .028), nose = egg(.5, .148, 0, .011, .012, .019);
  const ear = egg(.378, .176, .072, .01, .018, .012, .5);
  const head: Field = (x, y, z) => {
    let d = melt(melt(skull(x, y, z), neck(x, y, z), .05), cheek(x, y, z), .035);
    d = melt(melt(melt(melt(d, pad(x, y, z), .014), chin(x, y, z), .012), nose(x, y, z), .006), ear(x, y, z), .008);
    d = carve(d, -(hypot(x - .457, y - .164, z - .05) - .0098), .008);
    d += .0035 * crease(y - .111 - .12 * max(0, .476 - x), .003) * (x > .45 ? 1 : 0);
    return d + .005 * exp(-(((x - .51) / .005) ** 2) - (((y - .146) / .0045) ** 2) - (((z - .0085) / .004) ** 2));
  };
  const tail = limb([-.44, -.042, 0], [-.7, -.098, 0], .034, .02, .62), thigh = egg(-.29, -.02, .075, .075, .05, .045, -.3);
  // Arms folded on the chest, a round mitten at the end of each.
  const upper = limb([.27, .02, .07], [.2, .056, .096], .032, .025), lower = limb([.2, .056, .096], [.222, .1, .042], .025, .019), paw = egg(.229, .108, .032, .024, .018, .021);
  const field: Field = (x, y, z) => {
    let d = body(x, y, z);
    if (x > .3) { const dx = x - cx, dy = y - cy; d = melt(d, head(.39 + dx * nx + dy * ny, .134 + dx * ny - dy * nx, z), .045); }
    if (x > .12 && x < .34) d = melt(d, melt(melt(upper(x, y, z), lower(x, y, z), .014), paw(x, y, z), .012), .01);
    return melt(melt(d, thigh(x, y, z), .05), tail(x, y, z), .035);
  };
  const eye = tip(.457, .164);
  return {
    box: [-.735, .545, -.135, .155, .145], field, fine: 98, props: true,
    eye: { at: [...eye, .0475], r: .0102, look: [.65 * nx + .2 * ny, .65 * ny - .2 * nx, 1] }, iris: [.02, .012, .008],
    blades: [
      { part: 2, root: [-.33, -.04, .085], span: [-.86, .1, .4], long: .19, thick: .09, root2: .5, ribs: 20, edge: [[0, -.018, .05], [.3, -.024, .054], [.6, -.024, .066], [.85, -.014, .076], [.95, .002, .072], [1, .022, .056]], notch: .006 },
    ],
    more: tube => whiskers((points, r, part, sides) => tube(points.map(([x, y, z]): V3 => [...tip(x, y), z]), r, part, sides), [.493, .125, .032], .1, 12),
    skin: FUR + `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float up=s.n.y, big=grain(p*6.), mid=grain(p*16.); vec2 d=p.xy-vec2(${cx},${cy});
  vec3 h=vec3(.39+d.x*(${nx.toFixed(3)})+d.y*${ny},.134+d.x*${ny}-d.y*(${nx.toFixed(3)}),p.z);
  // The thickest fur of any animal: clumped into wet points, silver at the tips.
  vec3 w=p+vec3(0.,.02,.02)*(vnoise(p*22.)-.5); float lock=ridge(vec3(w.x*17.,w.y*44.,w.z*44.)), f=coat(p,52.,250.);
  float head=smoothstep(.3,.4,p.x+.05*(mid-.5))*(1.-step(.5,s.part));
  vec3 dark=mix(ink(56.,38.,27.),ink(122.,88.,62.),lock), pale=mix(ink(120.,96.,72.),ink(196.,170.,138.),lock);
  vec3 c=mix(dark,pale,head*mix(.35,1.,smoothstep(.37,.45,h.x+.3*(.13-h.y))));
  c=mix(c,ink(150.,124.,96.),.3*smoothstep(.68,.9,f)*(1.-head));
  c*=.6+.66*f;
  float muzzle=exp(-pow(length((h-vec3(.486,.124,sign(p.z)*.018))/vec3(.032,.027,.034)),4.));
  c=mix(c,ink(204.,184.,156.)*(.72+.45*f),muzzle*.7);
  float nose=smoothstep(.494,.501,h.x)*smoothstep(.137,.142,h.y);
  c=mix(c,ink(30.,25.,24.),nose);
  float ring=1.-smoothstep(.009,.021,length(vec3(h.xy-vec2(.457,.164),abs(p.z)-.05))); c*=1.-.6*ring;
  float paw=1.-smoothstep(.02,.034,length(vec3(p.xy-vec2(.229,.11),abs(p.z)-.032))); c=mix(c,ink(52.,38.,30.)*(.7+.5*f),.8*paw);
  if(s.part>1.5) c=mix(c,ink(44.,31.,24.)*(.7+.6*f),smoothstep(.1,.4,s.t));
  o.c=c; o.high=(.0042*lock+.0013*f)*(1.-.65*muzzle)*(1.-nose)*(1.-.6*paw);
}` };
}

/** The spread of a whale's flippers and flukes. */
const FLUKE = [[0, -.01, .062], [.12, .0, .066], [.3, .022, .078], [.5, .05, .094], [.7, .08, .111], [.86, .108, .124], [.95, .126, .133], [1, .138, .139]];

export function dolphin(): Form {
  const body = trunk([[.095, .012, .012, .02, -.018], [.108, .036, .032, .03, -.014], [.125, .05, .052, .042, -.008], [.15, .061, .064, .054, -.002], [.19, .073, .073, .07, .002], [.25, .085, .082, .086, .003], [.34, .093, .089, .098, .001], [.45, .089, .084, .093, .001], [.57, .071, .07, .073, .002], [.69, .046, .052, .05, .002], [.8, .024, .038, .035, .001], [.9, .013, .026, .025, 0], [.965, .012, .015, .015, 0], [1, .01, .006, .006, 0]]);
  const top = limb([.492, -.028, 0], [.385, -.021, 0], .0135, .03, .62), low = limb([.496, -.041, 0], [.37, -.047, 0], .0115, .034, .6);
  const field: Field = (x, y, z) => {
    let d = body(x, y, z);
    if (x > .24) {
      // The beak meets the forehead in a clear fold; the mouth turns up into its smile.
      d = melt(d, melt(top(x, y, z), low(x, y, z), .006), .022);
      const lip = -.0345 - .02 * max(0, .4 - x) + 2.6 * max(0, .375 - x) ** 2;
      d += .0034 * crease(y - lip, .0024) * (x > .318 ? 1 : exp(-(((x - .318) / .008) ** 2)));
      d -= .0045 * bump(x, y, z, .312, -.004, .071, .02); d = carve(d, -(hypot(x - .314, y + .0075, z - .0735) - .0068), .006);
      d += .004 * exp(-(((x - .31) / .006) ** 2) - ((z / .009) ** 2)) * (y > .04 ? 1 : 0);
    }
    return d;
  };
  return {
    box: [-.51, .515, -.105, .1, .105], field, fine: 122,
    eye: { at: [.314, -.0075, .0728], r: .0078, look: [.3, .05, 1] }, iris: [.03, .022, .018], props: true,
    blades: [
      { part: 3, root: [.075, .075, 0], span: [-.1, 1, 0], long: .128, thick: .09, root2: .55, ribs: 26, edge: [[0, -.03, .155], [.18, .0, .136], [.4, .036, .128], [.6, .068, .132], [.8, .1, .144], [.93, .124, .154], [1, .142, .156]] },
      { part: 2, root: [.232, -.047, .056], span: [-.42, -.5, .75], long: .185, thick: .11, curl: -.04, root2: .5, ribs: 24, edge: [[0, -.012, .066], [.2, -.012, .064], [.4, -.002, .066], [.6, .016, .07], [.8, .042, .077], [.94, .068, .081], [1, .084, .084]] },
      { part: 1, pair: true, root: [-.452, 0, .002], span: [-.16, .02, 1], long: .175, thick: .085, root2: .5, ribs: 26, edge: FLUKE },
    ],
    skin: `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float up=s.n.y, big=grain(p*vec3(4.,8.,8.)), fine=grain(p*vec3(40.,70.,70.));
  // A dark cape, a grey flank, a pale belly, washed into each other like ink.
  float line=p.y+.016*sin(p.x*9.+.6)+.03*(big-.5);
  float cape=smoothstep(.004,.062,line+.022*smoothstep(-.25,.2,p.x)), belly=smoothstep(-.02,-.066,line);
  float mid=grain(p*vec3(14.,30.,30.)+2.), hide=ridge(vec3(p.x*24.,p.y*70.,p.z*70.)+2.*big);
  vec3 c=mix(ink(118.,131.,141.),ink(50.,60.,72.),cape); c=mix(c,ink(214.,214.,210.),belly);
  // The back is darkest along its ridge, clouded, with a brushed look where the water runs.
  c=mix(c,ink(34.,42.,53.),.55*smoothstep(.022,.0,abs(p.z))*cape); c=mix(c,ink(104.,116.,126.),.42*smoothstep(.48,.72,mid)*(1.-belly)); c*=.84+.26*hide;
  float blaze=smoothstep(.02,.0,abs(line-.03-.09*(p.x-.12)))*smoothstep(-.32,-.05,p.x)*smoothstep(.2,.05,p.x); c=mix(c,ink(150.,160.,166.),.28*blaze);
  // From the eye to the flipper runs a soft dark stripe.
  float stripe=1.-smoothstep(.003,.012,abs(p.y+.012+.3*(.31-p.x))); c=mix(c,ink(78.,88.,98.),.5*stripe*smoothstep(.225,.25,p.x)*smoothstep(.325,.31,p.x)*step(.03,abs(p.z)));
  if(p.x>.39) c=mix(c,mix(ink(206.,204.,200.),ink(84.,94.,104.),smoothstep(-.04,-.026,p.y)),.8);
  // Life leaves its marks: fine tooth rakes and pale scars.
  float scar=max(scars(p,9.,.34,1.-step(.5,s.part)),scars(p,17.,.22,1.-step(.5,s.part)));
  c=mix(c,ink(176.,184.,190.),(scar*.30+.42*rakes(p,7.5,.34)*(1.-step(.5,s.part)))*(1.-belly));
  if(s.part>.5) c=mix(ink(54.,63.,74.),ink(92.,102.,112.),.55*mid+.25*s.t)*(.80+.34*big)*(.86+.22*hide);
  if(s.part>1.5 && s.part<2.5) c=mix(c,ink(96.,106.,115.),.4*smoothstep(.2,-.4,up));
  c*=.84+.30*fine; c*=.90+.18*big;
  o.c=c; o.high=-.0006*scar+.0005*fine+.0006*hide;
  o.thin=step(.5,s.part)*.12*smoothstep(.6,1.,s.c);
}` };
}

const PLEATS = `
// Long folds under the throat that open like an accordion.
float pleat(vec3 p,float n,float from,float to){ float a=atan(abs(p.z),-(p.y+.004)+.0005); float w=smoothstep(from,from+.09,p.x)*(1.-smoothstep(to-.02,to,p.x)); return w*(1.-smoothstep(.95,1.25,a+.4*max(0.,p.x-.3)))*(.5+.5*cos(a*n+1.6*vnoise(vec3(p.x*8.,a*3.,1.)))); }
`;

export function humpback(calf = false): Form {
  const fat = calf ? 1.12 : 1;
  const body = trunk([[0, .02, .012, .014, -.012], [.012, .042, .018, .026, -.011], [.04, .064, .026, .044, -.008], [.09, .083, .037, .062, -.004], [.15, .096, .053, .078, 0], [.21, .104, .072, .09, 0], [.3, .11, .088, .1, -.003], [.4, .106, .088, .097, -.004], [.5, .092, .08, .083, -.003], [.6, .072, .068, .066, 0], [.68, .053, .054, .052, .002], [.77, .034, .04, .04, .003], [.86, .021, .029, .029, .003], [.94, .015, .018, .018, .002], [1, .009, .006, .006, .001]].map(r => [r[0], r[1] * fat, r[2] * fat, r[3] * fat, r[4]]));
  const chin = egg(.475, -.022, 0, .035, .018, .03), hump = egg(-.115, .072, 0, .07, .024, .02, .22);
  const knobs: Field[] = [];
  for (let i = 0; i < 7; i++) { const u = .03 + i * .024; knobs.push(egg(.5 - u, .012 + u * .16 + .004 * sin(i * 3), 0, .0055, .005, .0055)); }
  for (let i = 0; i < 8; i++) { const u = .022 + i * .023; knobs.push(egg(.5 - u, .002 + u * .12, .034 + u * .26 + .003 * sin(i * 5), .0052, .0045, .0052)); }
  for (let i = 0; i < 7; i++) { const u = .02 + i * .027; knobs.push(egg(.5 - u, -.026 - u * .1, .034 + u * .28, .0055, .005, .0045)); }
  const field: Field = (x, y, z) => {
    let d = body(x, y, z);
    if (x > .2) {
      d = melt(d, chin(x, y, z), .025);
      for (const k of knobs) d = melt(d, k(x, y, z), .006);
      // The jaw line runs back and dips below the eye.
      const lip = -.01 - .004 * sin((.5 - x) * 26) - 1.1 * max(0, .33 - x) ** 1.1;
      d += .0042 * crease(y - lip, .0032) * (x > .262 ? 1 : exp(-(((x - .262) / .012) ** 2))) * (z > .012 || x > .48 ? 1 : 0);
      d -= .005 * bump(x, y, z, .272, -.034, .1 * fat, .02);
      d += .005 * exp(-(((x - .335) / .014) ** 2) - (((z - .007) / .004) ** 2)) * (y > .02 ? 1 : 0); d -= .006 * exp(-(((x - .355) / .016) ** 2) - ((z / .02) ** 2)) * (y > .02 ? 1 : 0);
    }
    d = melt(d, hump(x, y, z), .045);
    // Knuckles along the ridge to the tail.
    if (x < -.14 && y > 0) d -= .0035 * max(0, sin(x * 96)) * exp(-((z / .014) ** 2)) * exp(-(((x + .28) / .1) ** 2));
    return d;
  };
  return {
    box: [-.51, .515, -.125, .11, .13], field, fine: 122,
    eye: { at: [.272, -.036, .1035 * fat], r: .0062, look: [.25, -.1, 1] }, iris: [.03, .02, .014], props: true,
    blades: [
      { part: 3, root: [-.13, .076, 0], span: [-.45, 1, 0], long: .036, thick: .14, root2: .8, ribs: 12, edge: [[0, -.03, .07], [.3, .0, .056], [.6, .018, .046], [.85, .03, .042], [1, .037, .04]] },
      { part: 2, root: [.235, -.042, .078], span: [-.42, -.34, .84], long: .33, thick: .11, curl: -.05, root2: .4, knobs: .009, ribs: 56, edge: [[0, -.01, .066], [.12, -.014, .066], [.3, -.01, .072], [.5, .002, .076], [.7, .022, .08], [.86, .046, .085], [.95, .066, .088], [1, .08, .087]] },
      { part: 1, pair: true, root: [-.45, .001, .002], span: [-.2, .015, 1], long: .235, thick: .075, root2: .45, notch: .008, ribs: 44, edge: [[0, -.012, .07], [.12, .0, .086], [.3, .022, .108], [.5, .05, .126], [.7, .085, .142], [.86, .118, .152], [.95, .138, .157], [1, .152, .156]] },
    ],
    skin: PLEATS + `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float up=s.n.y, big=grain(p*vec3(5.,8.,8.)), mid=grain(p*24.), fine=grain(p*vec3(70.,110.,110.));
  float under=smoothstep(-.25,-.85,up+.9*(big-.5));
  vec3 slate=mix(ink(${calf ? '74.,84.,94.' : '46.,54.,63.'}),ink(${calf ? '112.,122.,130.' : '80.,90.,99.'}),smoothstep(.40,.78,.6*big+.4*mid)); vec3 white=ink(200.,202.,196.);
  // Old skin peels off in pale scraps, and a brown film of algae settles in the hollows.
  float peel=smoothstep(.56,.70,grain(p*vec3(26.,44.,44.)+6.))*smoothstep(.42,.62,grain(p*vec3(5.,9.,9.)+11.)); slate=mix(slate,ink(118.,124.,128.),.42*peel); slate=mix(slate,ink(66.,62.,56.),.40*smoothstep(.52,.74,grain(p*vec3(7.,12.,12.)+17.)));
  vec3 c=mix(slate,white,under*smoothstep(-.28,.02,p.x)*.85);
  float fold=s.part<.5?pleat(p,58.,-.05,.5):0.;
  c*=1.-.5*fold*(.35+.65*under);
  if(s.part>.5 && s.part<1.5) c=mix(slate,white,smoothstep(.0,-.4,up+.7*(mid-.5))*.8*smoothstep(.95,.7,s.c));
  if(s.part>1.5 && s.part<2.5){ float w=smoothstep(.42,.62,mid*.7+.3*big+.35*smoothstep(.25,-.5,up)+.16*smoothstep(.25,.0,s.c)); c=mix(slate,white,w*.92); }
  // Scratches in every direction, and rosettes left by barnacles.
  float scar=max(scars(p,9.,.34,1.-step(.5,s.part)),scars(p,17.,.22,1.-step(.5,s.part)));
  c=mix(c,white*.8,(scar*.40+.38*rakes(p,6.,.26)*(1.-step(.5,s.part)))*(1.-under)); if(s.part<.5) c=mix(c,white*.72,.5*freckles(p,58.,.10)*(1.-under));
  ${calf ? '' : `vec3 g=plates(p*150.,.9); float crowd=smoothstep(.62,.74,vnoise(p*17.+3.))*(smoothstep(.36,.46,p.x)*smoothstep(.0,-.03,p.y)+step(1.5,s.part)*step(s.part,2.5)*smoothstep(.16,.02,s.c)+.5*step(.5,s.part)*step(s.part,1.5)*smoothstep(.8,1.,s.t));
  float shell=crowd*(1.-smoothstep(.3,.42,g.y))*step(.35,g.z); c=mix(c,ink(188.,184.,168.)*(.55+.9*smoothstep(.05,.3,g.y)),shell); o.high+=.0035*shell*smoothstep(.02,.24,g.y);`}
  // Hairline wrinkles all over the hide.
  float hide=ridge(vec3(p.x*60.,p.y*30.,p.z*30.)+3.*big+1.5*mid);
  c*=.88+.07*hide+.20*fine;
  o.c=c; o.high+=-.0042*fold+.00020*hide-.0006*scar+.0003*fine+.0030*vnoise(p*vec3(9.,14.,14.)+5.);
}` };
}

export function blueWhale(): Form {
  const body = trunk([[0, .012, .008, .01, -.004], [.01, .026, .012, .02, -.004], [.04, .043, .018, .036, -.003], [.1, .059, .028, .052, 0], [.17, .069, .042, .062, .002], [.24, .074, .056, .07, .002], [.34, .076, .064, .074, .001], [.46, .071, .062, .068, .001], [.58, .059, .055, .055, .002], [.7, .041, .044, .04, .002], [.8, .025, .032, .029, .001], [.89, .014, .022, .02, .001], [.95, .011, .014, .013, 0], [1, .008, .005, .005, 0]]);
  const ridge = limb([.49, .006, 0], [.33, .047, 0], .006, .016), guard = egg(.325, .054, 0, .026, .012, .016, -.2);
  const field: Field = (x, y, z) => {
    let d = body(x, y, z);
    if (x > .2) {
      d = melt(melt(d, ridge(x, y, z), .02), guard(x, y, z), .018);
      const lip = -.004 - .003 * sin((.5 - x) * 20) - 1.2 * max(0, .325 - x) ** 1.1;
      d += .0036 * crease(y - lip, .0026) * (x > .272 ? 1 : exp(-(((x - .272) / .01) ** 2))) * (z > .008 || x > .48 ? 1 : 0);
      d -= .0032 * bump(x, y, z, .286, -.026, .068, .014);
      d += .005 * exp(-(((x - .308) / .009) ** 2) - (((z - .005) / .003) ** 2)) * (y > .03 ? 1 : 0);
    }
    return d;
  };
  return {
    box: [-.51, .51, -.085, .08, .085], field, fine: 138,
    eye: { at: [.286, -.027, .07], r: .0036, look: [.2, -.05, 1] }, iris: [.03, .022, .016],
    blades: [
      { part: 3, root: [-.235, .038, 0], span: [-.7, 1, 0], long: .02, thick: .13, root2: .8, ribs: 10, edge: [[0, -.02, .044], [.4, .0, .03], [.8, .012, .024], [1, .018, .022]] },
      { part: 2, root: [.235, -.036, .052], span: [-.56, -.36, .74], long: .148, thick: .12, root2: .5, ribs: 24, edge: [[0, -.006, .036], [.3, -.006, .036], [.6, .004, .038], [.85, .018, .04], [1, .036, .04]] },
      { part: 1, pair: true, root: [-.462, 0, .001], span: [-.2, .01, 1], long: .125, thick: .08, root2: .5, ribs: 24, edge: [[0, -.008, .044], [.2, .006, .05], [.5, .034, .066], [.8, .066, .083], [1, .094, .096]] },
    ],
    skin: PLEATS + `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float up=s.n.y, big=grain(p*vec3(9.,13.,13.)), mid=grain(p*34.), fine=grain(p*vec3(90.,140.,140.));
  vec3 a=ink(74.,98.,120.), b=ink(142.,162.,176.);
  // Cloud-shaped mottling, as particular to each whale as a fingerprint.
  float cloud=smoothstep(.47,.6,big+.22*(mid-.5)), drops=max(smoothstep(.60,.70,grain(p*vec3(21.,30.,30.)+8.)),.8*freckles(p*vec3(.7,1.,1.),52.,.34));
  vec3 c=mix(a,b,cloud*.52+drops*.3); c=mix(c,ink(56.,76.,96.),smoothstep(.46,.32,big+.2*(mid-.5))*.65); c=mix(c,ink(50.,68.,88.),.45*freckles(p*vec3(.7,1.,1.)+3.,44.,.22));
  float head=smoothstep(.24,.36,p.x); c=mix(c,ink(82.,106.,127.),head*.6);
  float fold=s.part<.5?pleat(p,76.,-.1,.49):0.; c=mix(c,ink(152.,168.,176.),.3*smoothstep(-.2,-.9,up)); c*=1.-.42*fold;
  if(s.part>1.5&&s.part<2.5) c=mix(c,ink(190.,200.,204.),.6*smoothstep(.1,-.5,up));
  float hide=ridge(vec3(p.x*70.,p.y*30.,p.z*30.)+2.*big);
  float scar=max(scars(p,8.,.30,1.-step(.5,s.part)),scars(p,17.,.22,1.-step(.5,s.part))); c=mix(c,ink(176.,190.,198.),.36*scar);
  c*=.90+.07*hide+.18*fine; o.c=c; o.high=-.0028*fold+.00020*hide+.0003*fine+.0024*vnoise(p*vec3(11.,18.,18.)+5.);
}` };
}

export function spermWhale(): Form {
  const body = trunk([[0, .042, .052, .04, .022, 2.6], [.006, .058, .07, .056, .022, 2.7], [.02, .072, .086, .07, .021, 2.7], [.06, .083, .096, .081, .02, 2.7], [.13, .089, .099, .088, .017, 2.6], [.21, .092, .099, .092, .013, 2.5], [.28, .094, .1, .094, .008, 2.3], [.34, .098, .104, .1, .002, 2.1], [.42, .098, .1, .1, -.001, 2], [.52, .086, .088, .087, -.002, 2], [.62, .067, .07, .068, 0, 2], [.72, .046, .052, .05, .001, 2], [.81, .029, .037, .035, .001, 2], [.9, .017, .024, .022, 0, 2], [.955, .012, .014, .013, 0, 2], [1, .008, .005, .005, 0, 2]]);
  const jaw = limb([.418, -.083, 0], [.22, -.083, 0], .0125, .035, .8), hump = egg(-.105, .075, 0, .055, .022, .022, .18);
  const field: Field = (x, y, z) => {
    let d = body(x, y, z);
    if (x > .1) {
      // A groove holds the slim lower jaw under the great square head.
      d += .012 * exp(-((z / .02) ** 2)) * (y < -.04 && x > .24 ? 1 : 0) * min(1, (x - .24) * 14);
      d = melt(d, jaw(x, y, z), .007);
      d += .006 * exp(-(((x - .485) / .014) ** 2) - (((z - .02) / .008) ** 2)) * (y > .07 ? 1 : 0);
      d -= .0045 * bump(x, y, z, .19, -.044, .09, .016);
      d += .0035 * crease(y + .03 - .55 * (x - .34), .004) * exp(-(((x - .3) / .06) ** 2));
    }
    d = melt(d, hump(x, y, z), .04);
    if (x < -.12 && y > 0) d -= .0055 * max(0, sin(x * 88 + .6)) * exp(-((z / .015) ** 2)) * exp(-(((x + .26) / .1) ** 2));
    return d;
  };
  return {
    box: [-.51, .51, -.115, .125, .11], field, fine: 118,
    eye: { at: [.19, -.045, .0925], r: .0052, look: [.2, -.1, 1] }, iris: [.025, .018, .014],
    blades: [
      { part: 2, root: [.165, -.055, .076], span: [-.5, -.5, .7], long: .108, thick: .13, root2: .5, ribs: 18, edge: [[0, -.008, .052], [.35, -.01, .054], [.7, -.002, .054], [.9, .012, .05], [1, .026, .042]] },
      { part: 1, pair: true, root: [-.45, 0, .002], span: [-.14, .01, 1], long: .18, thick: .08, root2: .5, ribs: 28, edge: [[0, -.01, .074], [.15, .004, .078], [.4, .03, .088], [.7, .066, .106], [.9, .096, .12], [1, .116, .121]] },
    ],
    skin: `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float up=s.n.y, big=grain(p*vec3(6.,9.,9.)), mid=grain(p*26.), fine=grain(p*vec3(80.,120.,120.));
  vec3 c=mix(ink(70.,71.,74.),ink(112.,110.,108.),smoothstep(.34,.74,big));
  // Behind the head the hide is wrinkled like a dried plum.
  float w=smoothstep(.17,.0,p.x)*smoothstep(-.42,-.2,p.x)*(1.-step(.5,s.part)); vec3 q=p*vec3(30.,16.,16.); q.y+=1.4*vnoise(p*14.); float prune=ridge(q+vec3(1.2*big));
  c*=1.-.20*w*smoothstep(.66,.34,prune);
  float pale=smoothstep(-.3,-.9,up+(mid-.5)); c=mix(c,ink(168.,164.,158.),.42*pale*smoothstep(.05,-.1,p.x));
  // White lips and jaw, and the round scars of giant squid.
  float lip=smoothstep(-.066,-.078,p.y)*smoothstep(.2,.26,p.x); c=mix(c,ink(208.,204.,196.)*(.75+.4*mid),lip*.8);
  float ring=0.; for(int i=0;i<2;i++){ vec3 g=plates(p*vec3(34.,34.,34.)*(1.+.7*float(i)),.9); ring=max(ring,smoothstep(.07,.02,abs(g.y-.24))*step(.72,g.z)); } ring*=smoothstep(.2,.36,p.x);
  float scar=max(scars(p,9.,.34,1.-step(.5,s.part)),scars(p,17.,.22,1.-step(.5,s.part)));
  c=mix(c,ink(178.,176.,172.),(.4*ring+.36*scar)*(.4+.6*smoothstep(.0,.3,p.x)));
  c=mix(c,ink(142.,138.,132.),.40*smoothstep(.55,.70,grain(p*vec3(24.,40.,40.)+6.))*smoothstep(.45,.65,mid)); c=mix(c,ink(170.,168.,164.),.34*rakes(p,7.,.24)*(1.-step(.5,s.part)));
  float hide=ridge(vec3(p.x*66.,p.y*26.,p.z*26.)+2.*big); c*=.89+.07*hide+.18*fine;
  o.c=c; o.high=.0034*w*(smoothstep(.2,.9,prune)-.6)+.00020*hide-.0008*scar-.0007*ring+.0004*fine;
}` };
}

/** Whales with a round forehead and a short mouth: the orca, the beluga and the narwhal. */
function melon(kind: 'orca' | 'beluga' | 'narwhal'): Form {
  const orca = kind === 'orca', bulge = orca ? 0 : 1;
  const body = trunk(orca
    ? [[0, .02, .016, .02, -.012], [.012, .042, .03, .034, -.011], [.035, .062, .046, .046, -.008], [.07, .08, .062, .058, -.004], [.12, .096, .078, .074, 0], [.19, .108, .092, .092, .001], [.29, .115, .102, .108, 0], [.4, .112, .1, .106, 0], [.52, .096, .086, .088, .001], [.64, .07, .066, .064, .002], [.75, .042, .046, .042, .002], [.85, .022, .031, .028, .001], [.93, .015, .02, .019, 0], [1, .01, .007, .007, 0]]
    : [[0, .016, .014, .014, -.03], [.012, .034, .022, .022, -.028], [.035, .05, .032, .032, -.022], [.07, .062, .044, .046, -.014], [.12, .073, .06, .062, -.006], [.2, .092, .084, .084, -.002], [.31, .11, .102, .104, -.002], [.43, .112, .102, .106, -.002], [.55, .098, .086, .09, 0], [.67, .068, .064, .064, .001], [.78, .038, .043, .04, .001], [.87, .021, .028, .026, 0], [.94, .015, .018, .017, 0], [1, .01, .007, .007, 0]]);
  const dome = egg(.44, .022, 0, .056, .046, .05), ex = orca ? .392 : .398, ey = orca ? -.012 : -.02, ez = orca ? .0845 : .066;
  const field: Field = (x, y, z) => {
    let d = body(x, y, z); if (bulge) d = melt(d, dome(x, y, z), .035);
    if (x > .3) {
      const back = .5 - x, lip = (orca ? -.018 - .16 * back : -.03) + 2 * max(0, back - (orca ? .07 : .04)) ** 2;
      d += .0036 * crease(y - lip, .0028) * (back < (orca ? .105 : .07) ? 1 : 0);
      d -= .003 * bump(x, y, z, ex, ey, ez, .016);
      d += .004 * exp(-(((x - .36) / .007) ** 2) - ((z / .01) ** 2)) * (y > .04 ? 1 : 0);
    }
    if (!orca) { d -= .004 * exp(-((z / .009) ** 2)) * (y > 0 ? 1 : 0) * exp(-(((x - .02) / .13) ** 2)); if (x > .2 && x < .36) d += .0016 * sin(x * 150) * exp(-(((x - .29) / .04) ** 2)); }
    return d;
  };
  const blades: Form['blades'] = [
    { part: 2, root: [orca ? .245 : .26, orca ? -.05 : -.055, orca ? .08 : .066], span: [-.5, -.42, .76], long: orca ? .17 : .115, thick: .1, curl: orca ? -.03 : .03, root2: .45, ribs: 20, edge: orca ? [[0, -.012, .075], [.3, -.024, .088], [.6, -.02, .098], [.85, -.004, .092], [1, .026, .062]] : [[0, -.01, .055], [.4, -.018, .066], [.75, -.012, .064], [1, .012, .04]] },
    { part: 1, pair: true, root: [-.455, 0, .002], span: [-.14, .015, 1], long: orca ? .175 : .14, thick: .085, root2: .5, ribs: 26, edge: orca ? FLUKE : [[0, -.01, .06], [.2, .004, .074], [.5, .03, .098], [.8, .068, .112], [1, .104, .108]] },
  ];
  if (orca) blades.push({ part: 3, root: [.085, .09, 0], span: [-.24, 1, 0], long: .185, thick: .085, root2: .5, ribs: 28, edge: [[0, -.03, .125], [.2, -.004, .112], [.45, .022, .1], [.7, .048, .094], [.9, .074, .096], [1, .092, .095]] });
  return {
    box: [-.51, .515, -.12, .115, .13], field, fine: 118, blades,
    eye: { at: [ex, ey, ez - .003], r: orca ? .0062 : .0072, look: [.3, 0, 1] }, iris: [.03, .02, .016],
    more: kind === 'narwhal' ? tube => tube(Array.from({ length: 26 }, (_, i): V3 => { const t = i / 25; return [.47 + .5 * t, -.012 + .006 * t + .0005 * sin(i * 2.1), .012 + .0005 * sin(i * 2.1 + 1.6)]; }), t => .0088 * (1 - .8 * t), 21, 8) : undefined,
    skin: `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float up=s.n.y, z=abs(p.z), big=grain(p*vec3(6.,9.,9.)), mid=grain(p*26.), fine=grain(p*vec3(70.,110.,110.)); vec3 c;
  ${orca ? `vec3 ebony=mix(ink(22.,24.,29.),ink(38.,41.,48.),big), snow=ink(204.,206.,200.); c=ebony;
  if(s.part<.5){
    // White chin and belly that climbs the flank behind, a white patch over the eye, a grey saddle behind the fin.
    float line=-.052+.035*smoothstep(.36,.5,p.x)-.03*smoothstep(.24,.05,p.x)+.075*exp(-pow((p.x+.2)/.055,2.))*1.05+.004*(mid-.5);
    c=mix(c,snow,smoothstep(.004,-.004,p.y-line)*smoothstep(-.4,-.36,p.x));
    vec2 e=mat2(.96,-.28,.28,.96)*(p.xy-vec2(.352,.024)); c=mix(c,snow,smoothstep(1.06,.94,length(e/vec2(.05,.0165)))*step(.03,z));
    float saddle=smoothstep(1.1,.75,length((p.xy-vec2(-.075,.082))/vec2(.1,.03))+.4*(big-.5)); c=mix(c,ink(130.,134.,138.),saddle*.62);
  } else if(s.part<1.5) c=mix(c,snow*.9,smoothstep(-.1,-.5,up)*smoothstep(.95,.75,s.c));`
    : kind === 'beluga' ? `c=mix(ink(158.,166.,168.),ink(186.,189.,186.),big); c=mix(c,ink(136.,146.,150.),.5*smoothstep(.62,.8,mid)); if(s.part>.5) c=mix(c,ink(116.,124.,128.),.5*smoothstep(.75,1.,s.c)+.3*smoothstep(.8,1.,s.t));`
      : `vec3 pale=ink(196.,198.,190.), slate=ink(52.,57.,64.); float back=smoothstep(-.75,.5,up+.4*(big-.5)); vec3 g=plates(p*vec3(38.,46.,46.),.95); float sp=1.-smoothstep(.2+.2*g.z,.34+.22*g.z,g.y); c=mix(pale,slate,clamp(sp*back*1.1+.72*smoothstep(.35,.95,back+.4*(mid-.5)),0.,.95)); c=mix(c,slate,.42*smoothstep(.27,.4,p.x)); if(s.part>.5) c=mix(c,slate,.6*smoothstep(.6,1.,s.c));`}
  float scar=scars(p,11.,.2,1.-step(.5,s.part)); c=mix(c,ink(150.,154.,156.),scar*.3);
  c*=.86+.16*mid+.14*fine; o.c=c; o.high=.0004*fine-.0005*scar;
}` };
}
export const orca = () => melon('orca');
export const beluga = () => melon('beluga');
export const narwhal = () => melon('narwhal');
