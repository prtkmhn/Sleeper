// Seals, sea lions, otters, dolphins and whales.
import { type Field, type Form, carve, egg, limb, melt, trunk } from './sculpt';
import type { V3 } from '../math';

const { sin, exp, max, min, hypot } = Math;
const bump = (x: number, y: number, z: number, cx: number, cy: number, cz: number, r: number) => exp(-((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / (r * r));
/** A line pressed into the skin, like a closed mouth. */
const crease = (d: number, w: number) => exp(-((d / w) ** 2));

/** Soft noise at half the price of grain, for marks whose finest layer nobody can see: the phone paints every skin itself. */
export const SOFT = `
float soft(vec3 p){ return .57*vnoise(p)+.28*vnoise(p.yzx*2.03+3.7)+.14*vnoise(p.zxy*4.12+7.); }
`;

/** Short wet fur: fine streaks that lie back along the body. */
const FUR = SOFT + `
float coat(vec3 p,float along,float across){ return .6*vnoise(vec3(p.x*along,p.y*across,p.z*across))+.4*vnoise(vec3(p.x*along*2.3,p.y*across*2.1,p.z*across*2.1)+5.); }
// Round the body instead of up and across, so hair lies back in one flow over hips and shoulders.
vec3 lies(vec3 p,float part){ vec3 w=part>.5?p:vec3(p.x,atan(p.z,p.y+.02)*.09,.3); w.yz+=.010*(vnoise(p*vec3(8.,17.,17.))-.5); return w; }
// The hairs themselves, long and very fine.
float strands(vec3 p){ return .55*vnoise(p*vec3(17.,390.,390.))+.45*vnoise(p*vec3(36.,740.,740.)+5.); }
// Wet fur clings together in short locks that end in a point, row beside row, never in step.
float locks(vec3 w,float rows,float len){ float y=w.y*rows, t=fract(-w.x*len+fract(sin(floor(y)*91.7)*437.5)); return mix(.42,smoothstep(-.05,.30,.60*(1.-t)-abs(fract(y)-.5))*(1.-.40*t),smoothstep(0.,.34,t)); }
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
  vec3 p=s.p, w=lies(p,s.part); float up=s.n.y, f=strands(w), big=soft(p*7.), mid=grain(p*19.);
  float back=smoothstep(-.55,.75,up+(big-.5)*.9);
  vec3 c=mix(ink(196.,190.,176.),ink(98.,102.,104.),back);
  // Rings and blots, crowded on the back and thin on the belly, no two the same size.
  vec3 q=p*vec3(24.,29.,29.)+1.5*vec3(vnoise(p*13.),vnoise(p*13.+5.),vnoise(p*13.+9.)); vec3 g=plates(q,.95);
  float dotty=(1.-smoothstep(.16+.24*g.z,.3+.26*g.z,g.y+.25*(mid-.5)))*step(.3,g.z);
  float ring=smoothstep(.15,.03,abs(g.y-.50-.12*(mid-.5)))*step(.55,g.z)*smoothstep(.30,.62,vnoise(p*31.+2.));
  float body=smoothstep(.43,.3,p.x);
  c=mix(c,ink(52.,51.,51.),dotty*(.32+.42*back)*(.35+.65*body)*smoothstep(-.75,.1,up));
  c=mix(c,ink(206.,201.,186.),ring*.34*back*body);
  // Between the large marks lie many small ones, so the coat reads as salt and pepper.
  vec3 g2=plates(p*58.,.95); float small=(1.-smoothstep(.14+.2*g2.z,.34+.2*g2.z,g2.y+.3*(mid-.5)))*step(.45,g2.z); c=mix(c,ink(66.,66.,67.),small*.42*back*(.45+.55*body)*(1.-dotty));
  c=mix(c,ink(84.,82.,78.),.55*smoothstep(.36,.47,p.x)*smoothstep(-.2,.6,up));
  float dot2=fract(g2.z*7.), speck=(1.-smoothstep(.10+.16*dot2,.22+.18*dot2,g2.y))*step(g2.z,.30); c=mix(c,ink(60.,60.,62.),.45*speck*back); c*=.70+.58*f; c*=.84+.30*mid; c*=.88+.22*soft(vec3(w.x*4.,w.y*50.,w.z*50.)+big);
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
      { part: 2, root: [.207, -.034, .068], span: [-.36, -.1, .93], long: .315, thick: .085, curl: -.04, root2: .42, ribs: 28, edge: [[0, -.02, .078], [.15, -.032, .07], [.35, -.036, .068], [.55, -.022, .078], [.75, .012, .092], [.9, .046, .098], [1, .08, .096]], notch: .0015 },
      { part: 2, root: [-.355, 0, .012], span: [-1, -.04, .3], long: .155, thick: .09, root2: .3, ribs: 18, chord: [0, 0, -1], edge: [[0, -.018, .014], [.3, -.026, .018], [.6, -.035, .024], [.82, -.04, .027], [.94, -.038, .02], [1, -.03, -.002]] },
    ],
    more: tube => {
      whiskers(tube, [.488, .002, .02], .1, 12);
      for (const s of [-1, 1]) tube([[.372, .031, s * .0515], [.363, .029, s * .0565], [.351, .025, s * .0585], [.341, .021, s * .057]], t => .0046 * Math.sqrt(max(.02, 1 - t)), 26, 7);
    },
    skin: FUR + `
void paint(Spot s,inout Coat o){
  vec3 p=s.p, w=lies(p,s.part); float up=s.n.y, f=strands(w), big=soft(p*6.), mid=soft(p*17.), lay=soft(vec3(w.x*4.,w.y*46.,w.z*46.)+big);
  float back=smoothstep(-.75,.5,up+(big-.5)*.6);
  // Short sleek fur, chocolate when it is wet, tan where it thins on the chest, the throat and round the muzzle.
  vec3 c=mix(ink(140.,109.,81.),ink(88.,67.,53.),back); c=mix(c,ink(112.,88.,68.),.55*smoothstep(.40,.72,.5*lay+.5*mid)*back);
  c=mix(c,ink(152.,124.,96.),.55*smoothstep(.33,.44,p.x)*smoothstep(.35,-.4,up)); c=mix(c,ink(142.,128.,116.),.26*max(scars(p,10.,.24,1.-step(.5,s.part)),.8*rakes(p,8.,.2)*(1.-step(.5,s.part))));
  float lock=lay; c*=.80+.30*lay; c*=.74+.24*f+(s.part>.5?.15:.34*locks(w,130.,20.)*(1.-.6*smoothstep(.3,.4,p.x)));
  float nose=smoothstep(.492,.5,p.x)*smoothstep(-.001,.007,p.y);
  c=mix(c,ink(26.,22.,21.),nose);
  float pad=exp(-pow(length(p-vec3(.486,0.,sign(p.z)*.014))/.018,4.)), pore=(1.-smoothstep(.1,.26,length(fract(p.xy*165.)-.5)))*pad*(1.-nose);
  c=mix(c,ink(142.,112.,82.)*(.8+.3*f),pad*.4*(1.-nose)); c*=1.-.6*pore;
  if(s.part>1.5){
    // Flippers are bare dark leather: five fingers under the skin, finely creased across them.
    float bare=smoothstep(.10,.36,s.t+.10*(mid-.5)), finger=pow(.5+.5*cos((s.c*4.4+.3)*6.2832),2.), crease=ridge(p*vec3(70.,50.,70.)); vec3 skin=mix(ink(34.,29.,27.),ink(62.,53.,47.),.26*finger+.60*mid)*(.82+.26*crease);
    c=mix(c,skin,bare); o.high=(.0011*finger*s.t+.0005*crease)*bare; o.thin=.07*bare*smoothstep(.55,1.,s.c)*(1.-finger);
  }
  o.c=c; o.high+=(.0009*lock+.0008*f)*(s.part>1.5?1.-smoothstep(.1,.36,s.t):1.)-.0009*pore;
}` };
}

/** `dives`: it swims, belly down, its head ahead, its hind feet spread behind it. Else it floats on its back. */
export function seaOtter(dives = false): Form {
  // On its back: chest up, chin tucked in, so the face looks up and over the water. The head is modelled looking ahead,
  // and for that one it is tipped back about the neck.
  const nx = dives ? .996 : .53, ny = dives ? .087 : .848, cx = dives ? .396 : .432, cy = dives ? .022 : .03;
  const tip = (X: number, Y: number): [number, number] => dives ? [cx + (X - .39) * nx + (Y - .134) * ny, cy - (X - .39) * ny + (Y - .134) * nx] : [cx + (X - .39) * nx + (Y - .134) * ny, cy + (X - .39) * ny - (Y - .134) * nx];
  const body = trunk(dives
    ? [[.06, .03, .03, .03, .016], [.1, .066, .058, .058, .014], [.15, .08, .069, .07, .011], [.21, .088, .077, .083, .008], [.29, .094, .083, .093, .004], [.4, .1, .086, .097, .002], [.53, .104, .085, .093, .001], [.65, .1, .077, .081, 0], [.76, .086, .062, .062, -.002], [.85, .064, .044, .043, -.005], [.92, .042, .027, .025, -.008], [.98, .018, .01, .009, -.012]]
    : [[.075, .03, .028, .03, .002], [.1, .062, .056, .06, .004], [.14, .078, .064, .072, .006], [.2, .09, .072, .084, .004], [.3, .11, .084, .1, 0], [.42, .124, .094, .106, -.002], [.56, .126, .092, .1, -.006], [.7, .106, .074, .08, -.012], [.82, .07, .05, .052, -.024], [.9, .046, .033, .034, -.034], [.97, .034, .025, .025, -.042]]);
  const skull = egg(.4, .142, 0, .078, .066, .078), neck = egg(.35, .12, 0, .07, .062, .078), cheek = egg(.436, .122, .042, .04, .036, .034), pad = egg(.483, .126, .015, .024, .021, .029), chin = egg(.466, .102, 0, .028, .015, .028), nose = egg(.5, .148, 0, .011, .012, .019);
  const ear = egg(.366, .172, .072, .012, .015, .009, .5);
  const head: Field = (x, y, z) => {
    let d = melt(melt(skull(x, y, z), neck(x, y, z), .05), cheek(x, y, z), .035);
    d = melt(melt(melt(melt(d, pad(x, y, z), .014), chin(x, y, z), .012), nose(x, y, z), .006), ear(x, y, z), .008);
    d = carve(d, -(hypot(x - .457, y - .164, z - .05) - .0098), .008);
    d += .0035 * crease(y - .111 - .12 * max(0, .476 - x), .003) * (x > .45 ? 1 : 0);
    return d + .005 * exp(-(((x - .51) / .005) ** 2) - (((y - .146) / .0045) ** 2) - (((z - .0085) / .004) ** 2));
  };
  // The tail is a flat strap, as wide at its end as in its middle.
  const tail = dives ? limb([-.36, -.006, 0], [-.70, -.02, 0], .044, .024, .5) : limb([-.44, -.042, 0], [-.7, -.098, 0], .034, .02, .62), thigh = dives ? egg(-.3, -.016, .052, .1, .038, .038, .1) : egg(-.29, -.02, .075, .075, .05, .045, -.3);
  // Arms folded on the chest, a round mitten at the end of each. Under water they hang there, out of the way.
  const upper = dives ? limb([.23, -.05, .06], [.15, -.088, .062], .034, .024) : limb([.27, .02, .07], [.2, .056, .096], .032, .025), lower = dives ? limb([.15, -.088, .062], [.2, -.104, .038], .023, .018) : limb([.2, .056, .096], [.222, .1, .042], .025, .019), paw = dives ? egg(.208, -.104, .034, .024, .015, .018) : egg(.229, .108, .032, .024, .018, .021);
  const field: Field = (x, y, z) => {
    let d = body(x, y, z);
    if (x > .26) { const dx = x - cx, dy = y - cy; d = melt(d, dives ? head(.39 + dx * nx - dy * ny, .134 + dx * ny + dy * nx, z) : head(.39 + dx * nx + dy * ny, .134 + dx * ny - dy * nx, z), dives ? .06 : .045); }
    if (x > .08 && x < .34) d = melt(d, melt(melt(upper(x, y, z), lower(x, y, z), .014), paw(x, y, z), .012), dives ? .02 : .01);
    return melt(melt(d, thigh(x, y, z), .05), tail(x, y, z), dives ? .025 : .035);
  };
  const eye = tip(.457, .164);
  return {
    box: [-.735, dives ? .53 : .545, -.135, .155, .145], field, fine: 98, props: true,
    eye: { at: [...eye, dives ? .0455 : .0475], r: .0098, look: dives ? [.65, .12, 1] : [.65 * nx + .2 * ny, .65 * ny - .2 * nx, 1] }, iris: [.02, .012, .008],
    blades: [dives
      // A hind foot is one wide web between five long toes, the outermost the longest.
      ? { part: 2, root: [-.33, -.022, .062], span: [-.95, -.05, .27], long: .235, thick: .075, root2: .5, ribs: 20, edge: [[0, -.026, .03], [.25, -.034, .034], [.5, -.046, .044], [.7, -.056, .05], [.84, -.06, .042], [.93, -.058, .022], [1, -.05, -.02]] }
      : { part: 2, root: [-.33, -.04, .085], span: [-.86, .1, .4], long: .19, thick: .09, root2: .5, ribs: 20, edge: [[0, -.018, .05], [.3, -.024, .054], [.6, -.024, .066], [.85, -.014, .076], [.95, .002, .072], [1, .022, .056]], notch: .006 }],
    more: tube => whiskers((points, r, part, sides) => tube(points.map(([x, y, z]): V3 => [...tip(x, y), z]), r, part, sides), [.493, .125, .032], .1, 12),
    skin: FUR + `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float up=s.n.y, big=.15+.7*vnoise(p*6.), mid=soft(p*15.); vec2 d=p.xy-vec2(${cx},${cy});
  vec3 h=${dives ? `vec3(.39+d.x*${nx}-d.y*${ny},.134+d.x*${ny}+d.y*${nx},p.z)` : `vec3(.39+d.x*${nx.toFixed(3)}+d.y*${ny},.134+d.x*${ny}-d.y*${nx.toFixed(3)},p.z)`};
  // The thickest fur of any animal: under water it lies flat like brushed velvet, dark, in short wet locks.
  vec3 w=lies(p,s.part); w.y+=.006*(mid-.5); float hair=s.part>.5?.45:.55*locks(w,128.,17.)+.45*locks(w+.37,215.,29.), lay=soft(vec3(w.x*9.,w.y*40.,w.z*40.)+big), wisp=vnoise(vec3(w.x*60.,w.y*420.,w.z*420.)+9.);
  float head=smoothstep(.29,.41,p.x+.04*(mid-.5))*(1.-step(.5,s.part)), face=head*smoothstep(.36,.47,h.x+.25*(.13-h.y));
  vec3 c=mix(ink(38.,28.,23.),ink(78.,59.,47.),.55*lay+.45*big); c=mix(c,ink(64.,53.,46.),.45*smoothstep(.1,-.7,up));
  c=mix(c,ink(118.,100.,84.),head*(.34+.30*lay)); c=mix(c,ink(176.,157.,134.),face*(.46+.36*lay));
  c*=.74+.38*hair+.14*wisp;
  float muzzle=exp(-pow(length((h-vec3(.486,.124,sign(p.z)*.018))/vec3(.032,.027,.034)),4.));
  c=mix(c,ink(206.,190.,166.)*(.74+.42*hair),muzzle*.6);
  float nose=smoothstep(.494,.501,h.x)*smoothstep(.137,.142,h.y);
  c=mix(c,ink(30.,25.,24.),nose);
  float ring=1.-smoothstep(.009,.021,length(vec3(h.xy-vec2(.457,.164),abs(p.z)-.05))); c*=1.-.55*ring;
  float paw=1.-smoothstep(.02,.034,length(vec3(p.xy-vec2(${dives ? '.208,-.106' : '.229,.11'}),abs(p.z)-.034))); c=mix(c,ink(48.,38.,33.)*(.7+.5*hair),.8*paw);
  // The hind feet wear a short dark velvet, and the toes show through the web.
  float bare=step(.5,s.part)*smoothstep(.12,.42,s.t), toe=pow(.5+.5*cos((s.c*4.+.5)*6.2832),2.);
  c=mix(c,mix(ink(40.,32.,29.),ink(74.,61.,53.),toe*.7+.3*mid)*(.78+.4*hair),bare);
  o.c=c; o.high=((.0008*lay+.0015*hair+.0004*wisp)*(1.-.5*muzzle)*(1.-nose)*(1.-.6*paw))*(1.-.6*bare)+.0011*toe*bare; o.thin=bare*(1.-toe)*.22*smoothstep(.4,1.,s.t);
}` };
}

/** The spread of a whale's flippers and flukes. */
const FLUKE = [[0, -.01, .062], [.12, .0, .066], [.3, .022, .078], [.5, .05, .094], [.7, .08, .111], [.86, .108, .124], [.95, .126, .133], [1, .138, .139]];

export function dolphin(): Form {
  // A bottlenose: deep chest, a short stout beak, a narrow tail stem that is taller than it is wide.
  const body = trunk([[.064, .012, .012, .02, -.016], [.078, .037, .034, .032, -.013], [.096, .052, .053, .044, -.008], [.124, .064, .066, .057, -.003], [.17, .077, .076, .072, .001], [.235, .088, .083, .087, .003], [.33, .094, .089, .098, .002], [.44, .089, .085, .093, .002], [.56, .073, .073, .076, .002], [.68, .049, .055, .054, .002], [.79, .028, .04, .038, .001], [.89, .0165, .029, .028, 0], [.95, .015, .021, .02, 0], [.985, .013, .012, .012, 0], [1, .008, .006, .006, 0]]);
  const top = limb([.488, -.022, 0], [.40, -.018, 0], .0165, .034, .66), low = limb([.494, -.037, 0], [.39, -.045, 0], .0145, .037, .62);
  const field: Field = (x, y, z) => {
    let d = body(x, y, z);
    if (x > .24) {
      // The beak meets the forehead in a clear fold; the mouth turns up into its smile.
      d = melt(d, melt(top(x, y, z), low(x, y, z), .006), .022);
      const lip = -.0305 - .02 * max(0, .43 - x) + 2.6 * max(0, .405 - x) ** 2;
      d += .0034 * crease(y - lip, .0024) * (x > .348 ? 1 : exp(-(((x - .348) / .008) ** 2)));
      d -= .0045 * bump(x, y, z, .342, -.004, .073, .02); d = carve(d, -(hypot(x - .344, y + .0075, z - .0762) - .0062), .006);
      d += .004 * exp(-(((x - .335) / .006) ** 2) - ((z / .009) ** 2)) * (y > .04 ? 1 : 0);
    }
    return d;
  };
  return {
    box: [-.51, .515, -.105, .1, .105], field, fine: 122,
    eye: { at: [.344, -.0075, .0755], r: .0068, look: [.3, .05, 1] }, iris: [.03, .022, .018], props: true,
    blades: [
      { part: 3, root: [.075, .075, 0], span: [-.1, 1, 0], long: .122, thick: .09, root2: .55, ribs: 26, edge: [[0, -.03, .155], [.18, .0, .134], [.4, .036, .124], [.6, .068, .127], [.8, .1, .139], [.93, .124, .15], [1, .142, .152]] },
      { part: 2, root: [.236, -.05, .058], span: [-.46, -.46, .74], long: .168, thick: .11, curl: -.04, root2: .5, ribs: 24, edge: [[0, -.012, .062], [.2, -.013, .06], [.4, -.004, .06], [.6, .014, .063], [.8, .038, .07], [.94, .062, .075], [1, .076, .078]] },
      { part: 1, pair: true, root: [-.446, 0, .002], span: [-.16, .02, 1], long: .158, thick: .085, root2: .5, ribs: 26, edge: FLUKE },
    ],
    skin: `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float up=s.n.y, big=grain(p*vec3(3.5,7.,7.)), fine=grain(p*vec3(40.,70.,70.)), mid=grain(p*vec3(12.,24.,24.)+2.), on=1.-step(.5,s.part);
  // A charcoal cape, a lighter flank that sweeps up under the fin, a pale belly, all washed into each other.
  float line=p.y+.012*sin(p.x*9.+.6)+.034*(big-.5)+.010*(mid-.5), sweep=exp(-pow((p.x+.17)/.10,2.));
  float cape=smoothstep(.006,.070,line-.012*sweep+.020*smoothstep(-.25,.2,p.x)+.036*smoothstep(-.02,-.36,p.x)), belly=smoothstep(-.012,-.070,line);
  vec3 c=mix(ink(122.,125.,126.),ink(62.,65.,69.),cape); c=mix(c,ink(216.,212.,206.),belly);
  // Darkest along the spine, softly clouded, smooth as wet rubber.
  c=mix(c,ink(47.,50.,54.),.50*smoothstep(.034,.0,abs(p.z)+.02*(mid-.5))*cape); c=mix(c,ink(104.,108.,110.),.26*smoothstep(.46,.74,mid)*(1.-belly));
  float blaze=smoothstep(.026,.0,abs(line-.03-.09*(p.x-.12)))*smoothstep(-.32,-.05,p.x)*smoothstep(.2,.05,p.x); c=mix(c,ink(152.,159.,163.),.26*blaze);
  // From the eye to the flipper runs a soft dark stripe, another from the eye to the beak.
  float stripe=1.-smoothstep(.002,.013,abs(p.y+.012+.3*(.34-p.x))); c=mix(c,ink(82.,89.,96.),.45*stripe*smoothstep(.235,.27,p.x)*smoothstep(.355,.335,p.x)*step(.03,abs(p.z)));
  if(p.x>.40) c=mix(c,mix(ink(206.,201.,196.),ink(88.,95.,102.),smoothstep(-.038,-.020,p.y+.008*(mid-.5))),.8*smoothstep(.40,.425,p.x));
  // Life leaves its marks: a few tooth rakes and pale scars, half healed.
  float scar=max(scars(p,9.,.24,on),scars(p,17.,.14,on)); c=mix(c,ink(168.,175.,180.),(scar*.20+.26*rakes(p,7.5,.24)*on)*(1.-belly));
  if(s.part>.5){ c=mix(ink(56.,60.,64.),ink(88.,92.,95.),.5*mid+.3*s.t)*(.90+.18*big); c=mix(c,ink(112.,118.,122.),.35*smoothstep(.1,.45,s.c)*smoothstep(.75,.4,s.c)*(s.part<1.5?1.:.4)); }
  if(s.part>1.5 && s.part<2.5) c=mix(c,ink(108.,114.,119.),.4*smoothstep(.2,-.4,up));
  c*=.93+.13*fine; c*=.92+.15*big;
  o.c=c; o.high=-.0003*scar+.0003*fine+.0010*vnoise(p*vec3(9.,16.,16.));
  o.thin=step(.5,s.part)*.14*smoothstep(.6,1.,s.c);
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
    : [[0, .016, .014, .014, -.03], [.012, .034, .022, .022, -.028], [.035, .05, .032, .032, -.022], [.07, .062, .044, .046, -.014], [.12, .073, .062, .062, -.006], [.2, .09, .08, .082, -.003], [.31, .108, .096, .1, -.002], [.43, .112, .098, .104, -.002], [.55, .1, .086, .09, 0], [.67, .073, .067, .067, .001], [.78, .045, .048, .046, .001], [.87, .025, .034, .032, 0], [.94, .0175, .025, .024, 0], [.985, .013, .012, .012, 0], [1, .01, .007, .007, 0]]);
  const dome = egg(.434, .018, 0, .058, .046, .05), ex = orca ? .392 : .398, ey = orca ? -.012 : -.02, ez = orca ? .0845 : .066;
  const field: Field = (x, y, z) => {
    let d = body(x, y, z); if (bulge) d = melt(d, dome(x, y, z), .05);
    if (x > .3) {
      const back = .5 - x, lip = (orca ? -.018 - .16 * back : -.03) + 2 * max(0, back - (orca ? .07 : .04)) ** 2;
      d += .0036 * crease(y - lip, .0028) * (back < (orca ? .105 : .07) ? 1 : 0);
      d -= .003 * bump(x, y, z, ex, ey, ez, .016);
      d += .004 * exp(-(((x - .36) / .007) ** 2) - ((z / .01) ** 2)) * (y > .04 ? 1 : 0);
    }
    if (!orca) { d -= .004 * exp(-((z / .009) ** 2)) * (y > 0 ? 1 : 0) * exp(-(((x - .02) / .13) ** 2)); if (x > .16 && x < .38) d += .0011 * sin(x * 130 + 40 * y) * exp(-(((x - .28) / .045) ** 2)) * (.5 - 5 * y); if (y < 0) d -= .004 * exp(-((hypot(z - .045, (y + .085) * .8) / .03) ** 2)) * exp(-(((x + .02) / .14) ** 2)); }
    return d;
  };
  const blades: Form['blades'] = [
    { part: 2, root: [orca ? .245 : .26, orca ? -.05 : -.055, orca ? .08 : .066], span: [-.5, -.42, .76], long: orca ? .17 : .115, thick: .1, curl: orca ? -.03 : .03, root2: .45, ribs: 20, edge: orca ? [[0, -.012, .075], [.3, -.024, .088], [.6, -.02, .098], [.85, -.004, .092], [1, .026, .062]] : [[0, -.01, .055], [.4, -.018, .066], [.75, -.012, .064], [1, .012, .04]] },
    { part: 1, pair: true, root: [-.455, 0, .002], span: [-.14, .015, 1], long: orca ? .175 : .14, thick: .085, root2: .5, ribs: 26, edge: orca ? FLUKE : [[0, -.012, .066], [.18, .0, .08], [.42, .022, .102], [.66, .05, .114], [.86, .084, .116], [.96, .108, .118], [1, .116, .118]] },
  ];
  if (orca) blades.push({ part: 3, root: [.085, .09, 0], span: [-.24, 1, 0], long: .185, thick: .085, root2: .5, ribs: 28, edge: [[0, -.03, .125], [.2, -.004, .112], [.45, .022, .1], [.7, .048, .094], [.9, .074, .096], [1, .092, .095]] });
  return {
    box: [-.51, .515, -.12, .115, .13], field, fine: 118, blades,
    eye: { at: [ex, ey, ez - .003], r: orca ? .0062 : .0072, look: [.3, 0, 1] }, iris: [.03, .02, .016],
    more: kind === 'narwhal' ? tube => tube(Array.from({ length: 26 }, (_, i): V3 => { const t = i / 25; return [.47 + .5 * t, -.012 + .006 * t + .0005 * sin(i * 2.1), .012 + .0005 * sin(i * 2.1 + 1.6)]; }), t => .0088 * (1 - .8 * t), 21, 8) : undefined,
    skin: SOFT + `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float up=s.n.y, z=abs(p.z), big=grain(p*vec3(6.,9.,9.)), mid=grain(p*26.), fine=soft(p*vec3(70.,110.,110.)); vec3 c;
  ${orca ? `vec3 ebony=mix(ink(22.,24.,29.),ink(38.,41.,48.),big), snow=ink(204.,206.,200.); c=ebony;
  if(s.part<.5){
    // White chin and belly that climbs the flank behind, a white patch over the eye, a grey saddle behind the fin.
    float line=-.052+.035*smoothstep(.36,.5,p.x)-.03*smoothstep(.24,.05,p.x)+.075*exp(-pow((p.x+.2)/.055,2.))*1.05+.004*(mid-.5);
    c=mix(c,snow,smoothstep(.004,-.004,p.y-line)*smoothstep(-.4,-.36,p.x));
    vec2 e=mat2(.96,-.28,.28,.96)*(p.xy-vec2(.352,.024)); c=mix(c,snow,smoothstep(1.06,.94,length(e/vec2(.05,.0165)))*step(.03,z));
    float saddle=smoothstep(1.1,.75,length((p.xy-vec2(-.075,.082))/vec2(.1,.03))+.4*(big-.5)); c=mix(c,ink(130.,134.,138.),saddle*.62);
  } else if(s.part<1.5) c=mix(c,snow*.9,smoothstep(-.1,-.5,up)*smoothstep(.95,.75,s.c));`
    : kind === 'beluga' ? `c=mix(ink(176.,180.,178.),ink(206.,206.,198.),big); c=mix(c,ink(150.,156.,158.),.38*smoothstep(.50,.74,soft(p*vec3(9.,15.,15.)+3.)));
  // Ivory, yellowed along the back, with shallow folds at the neck.
  c=mix(c,ink(196.,186.,158.),.30*smoothstep(.1,.9,up)*smoothstep(.35,.7,mid)); c*=.92+.10*(1.-abs(2.*vnoise(vec3(p.x*44.,p.y*12.,p.z*12.)+big)-1.));
  if(p.x>.40) c=mix(c,ink(128.,130.,130.),.5*(1.-smoothstep(.002,.007,abs(p.y-(-.03+2.*pow(max(0.,.46-p.x),2.))))));
  if(s.part>.5) c=mix(c,ink(104.,110.,113.),.65*smoothstep(.62,1.,s.c)+.35*smoothstep(.75,1.,s.t));`
      : `vec3 pale=ink(196.,198.,190.), slate=ink(52.,57.,64.); float back=smoothstep(-.75,.5,up+.4*(big-.5)); vec3 g=plates(p*vec3(38.,46.,46.),.95); float sp=1.-smoothstep(.2+.2*g.z,.34+.22*g.z,g.y); c=mix(pale,slate,clamp(sp*back*1.1+.72*smoothstep(.35,.95,back+.4*(mid-.5)),0.,.95)); c=mix(c,slate,.42*smoothstep(.27,.4,p.x)); if(s.part>.5) c=mix(c,slate,.6*smoothstep(.6,1.,s.c));`}
  float scar=scars(p,11.,.2,1.-step(.5,s.part)); c=mix(c,ink(150.,154.,156.),scar*.3);
  c*=.86+.16*mid+.14*fine; o.c=c; o.high=.0004*fine-.0005*scar;
}` };
}
export const orca = () => melon('orca');
export const beluga = () => melon('beluga');
export const narwhal = () => melon('narwhal');
