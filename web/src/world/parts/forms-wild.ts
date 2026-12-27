// Those the whole ocean brought along: a hammerhead, a sunfish, an octopus, a squid full of small lights, somebody who dives without air,
// and the ancient ones of the Journey of Life. Sculpted and painted like all the others (sculpt.ts), under names of their own (`wild-…`),
// so that the garden and the old sea keep the bodies they have.
import { type Blade, type Field, type Form, carve, egg, limb, melt, trunk } from './sculpt';
import type { V3 } from '../math';

const { sin, cos, exp, max, min, hypot, abs, atan2, PI } = Math;
const crease = (d: number, w: number) => exp(-((d / w) ** 2));
const bump = (x: number, y: number, z: number, cx: number, cy: number, cz: number, r: number) => exp(-((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / (r * r));
const all = (parts: Field[], k: number): Field => (x, y, z) => { let d = parts[0](x, y, z); for (let i = 1; i < parts.length; i++) d = melt(d, parts[i](x, y, z), k); return d; };
/** Softer noise than grain at half the price, a shaded back over a pale belly, and the rays of a thin fin. */
const HIDE = `
float soft(vec3 p){ return .57*vnoise(p)+.28*vnoise(p.yzx*2.03+3.7)+.14*vnoise(p.zxy*4.12+7.); }
float rays(Spot s,float n){ return pow(.5+.5*cos(s.c*n),2.); }
`;
/** A shark's fins, front edge swept and hind edge hollow. */
const SWEPT = [[0, -.02, .13], [.2, .012, .112], [.45, .058, .112], [.7, .105, .130], [.9, .146, .152], [1, .166, .172]];
const scaled = (rows: number[][], wide: number, sweep = wide) => rows.map(([t, a, b]) => { const m = (a + b) / 2, h = (b - a) / 2; return [t, m * sweep - h * wide, m * sweep + h * wide]; });
const crescent = (root: V3, long: number, up: 1 | -1, wide = 1, lean = .62): Blade => ({ part: 1, root, span: [-lean, up, 0], long, thick: .075, root2: .45, ribs: 28, edge: scaled([[0, -.022, .062], [.12, -.010, .078], [.35, -.002, .072], [.65, .012, .062], [.88, .028, .054], [1, .046, .056]], wide) });

/** The great hammerhead: a grey back that shades to white, and the wide wing it carries for a head. */
export function hammerhead(): Form {
  const body = trunk([[.03, .030, .016, .018, -.006], [.06, .044, .030, .034, -.004], [.11, .058, .048, .048, 0], [.19, .070, .070, .064, .002], [.29, .076, .080, .070, .003], [.42, .071, .074, .066, .002], [.56, .054, .056, .052, .001], [.70, .035, .038, .037, 0], [.82, .021, .024, .025, 0], [.92, .014, .018, .018, .002], [1, .007, .010, .010, .004]]);
  const field: Field = (x, y, z) => {
    let d = body(x, y, z);
    // The head: a flat foil from eye to eye, notched in the middle and thick where the eyes are.
    const a = abs(z), lead = .492 - .55 * a * a - .010 * crease(a, .014) - .006 * crease(a - .085, .016), aft = .405 + .16 * a, mid = (lead + aft) / 2, half = max(.012, (lead - aft) / 2), high = .017 - .030 * a + .010 * crease(a - .148, .022);
    const wing = max((hypot((x - mid) / half, (y + .004) / max(.006, high)) - 1) * high * .8, a - .160); d = melt(d, wing, .035);
    if (x > .16 && x < .33) for (let i = 0; i < 5; i++) d += .0040 * crease(x - .305 + i * .021 - .10 * y, .0032) * (y > -.052 && y < .028 && z > .03 ? 1 : 0);
    if (x > .38 && y < .01) d += .006 * crease(x - .432 + 1.8 * z * z, .005) * (z < .05 ? 1 : 0);
    return d;
  };
  return {
    box: [-.51, .52, -.09, .10, .175], field, fine: 118,
    eye: { at: [.440, -.004, .1565], r: .0078, look: [.25, 0, 1] }, iris: [.20, .17, .09],
    blades: [
      { part: 3, root: [.17, .062, 0], span: [-.42, 1, 0], long: .185, thick: .085, root2: .5, ribs: 28, edge: scaled(SWEPT, .86) },
      { part: 3, root: [-.265, .028, 0], span: [-.75, 1, 0], long: .046, thick: .09, ribs: 10, edge: [[0, -.012, .050], [.5, .004, .044], [1, .020, .040]] },
      { part: 3, root: [-.275, -.026, 0], span: [-.75, -1, 0], long: .050, thick: .09, ribs: 10, edge: [[0, -.012, .050], [.5, .004, .044], [1, .020, .040]] },
      { part: 2, root: [.195, -.040, .058], span: [-.50, -.24, .82], long: .200, thick: .09, curl: -.03, root2: .45, ribs: 24, edge: scaled(SWEPT, .72, .62) },
      { part: 2, root: [-.12, -.042, .028], span: [-.62, -.5, .6], long: .068, thick: .1, ribs: 12, edge: [[0, -.01, .055], [.5, 0, .044], [1, .018, .028]] },
      crescent([-.458, .004, 0], .290, 1, .92, .78), crescent([-.458, -.004, 0], .118, -1, .85, .50),
    ],
    skin: HIDE + `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float up=s.n.y, big=grain(p*vec3(5.,8.,8.)), mid=grain(p*vec3(18.,30.,30.)), fine=grain(p*vec3(90.,140.,140.)), on=1.-step(.5,s.part);
  float flank=p.y+.020*(big-.5)+.008*(mid-.5)+.016*up; vec3 back=mix(ink(88.,88.,80.),ink(124.,120.,106.),smoothstep(.3,.75,big)), milk=ink(222.,218.,208.);
  float belly=on*smoothstep(.004,-.040,flank); vec3 c=mix(back,milk,belly); c=mix(c,ink(66.,68.,64.),.45*smoothstep(.045,.0,abs(p.z))*on*step(0.,up));
  // Rough as sandpaper, with pale scratches and a bronze sheen along the flank.
  c=mix(c,ink(150.,136.,104.),.30*exp(-pow((flank-.012)/.020,2.))*on); c=mix(c,ink(172.,172.,164.),.35*scars(p,10.,.22,on)*(1.-belly)+.16*scars(p,21.,.18,on)*(1.-belly));
  if(on<.5){ c=mix(back*.86,ink(70.,70.,66.),.6*smoothstep(.75,1.,s.t)); if(s.part>1.5&&s.part<2.5) c=mix(c,milk*.9,smoothstep(.1,-.4,up)); c*=.92+.12*smoothstep(1.,.5,s.c); }
  else { float slit=0.; for(int i=0;i<5;i++) slit=max(slit,line(p.x-.305+float(i)*.021-.10*p.y,.0036)); c*=1.-.55*slit*step(-.052,p.y)*step(p.y,.028)*step(.03,abs(p.z)); if(p.y<0.&&p.x>.38) c*=1.-.6*line(p.x-.432+1.8*p.z*p.z,.004)*step(abs(p.z),.05); }
  c*=.80+.22*mid+.14*fine; o.c=c; o.high=.0005*fine; o.thin=step(.5,s.part)*.10*smoothstep(.7,1.,s.c);
}` };
}

/** The ocean sunfish: a round disc, as tall as it is long, with a fin above and one below that row it like a pair of slow oars. */
export function mola(): Form {
  const body = trunk([[.02, .030, .036, .036, -.030], [.05, .052, .080, .085, -.026], [.12, .076, .178, .180, -.016], [.22, .088, .270, .268, -.008], [.35, .090, .328, .326, -.002], [.50, .080, .340, .342, 0], [.64, .062, .316, .320, .002], [.77, .044, .268, .272, .002], [.88, .030, .214, .216, .002], [.94, .018, .188, .188, .002]]);
  const field: Field = (x, y, z) => {
    let d = body(x, y, z);
    d = melt(d, egg(.452, -.026, 0, .030, .028, .024)(x, y, z), .03);
    if (x > .42) d = carve(d, -egg(.488, -.028, 0, .020, .010, .012)(x, y, z), .008);
    d += .010 * exp(-((hypot(x - .285, (y + .012) * .55, z - .092) / .013) ** 2)) + .005 * exp(-((hypot(x - .372, y - .030, z - .074) / .020) ** 2));
    // Heavy folds of hide where the great fins turn.
    if (x < .1 && x > -.3) d += .0030 * sin((abs(y) - .20) * 120) * exp(-(((abs(y) - .27) / .045) ** 2)) * exp(-(((x + .08) / .12) ** 2));
    return d;
  };
  const fin = (up: 1 | -1): Blade => ({ part: 3, root: [-.10, .285 * up, 0], span: [-.30, up, 0], long: .50, thick: .13, root2: .42, ribs: 34, edge: [[0, -.055, .165], [.12, -.040, .150], [.3, -.022, .130], [.5, -.006, .118], [.7, .012, .112], [.86, .030, .106], [.95, .046, .100], [1, .062, .088]] });
  return {
    box: [-.47, .51, -.36, .36, .105], field, fine: 82,
    eye: { at: [.372, .030, .0670], r: .0165, look: [.25, .05, 1] }, iris: [.11, .10, .08],
    blades: [
      fin(1), fin(-1),
      // It has no tail: a soft frill closes the disc.
      { part: 1, fan: true, root: [-.415, -.225, 0], span: [0, 1, 0], chord: [-1, 0, 0], long: .45, thick: .016, ribs: 40, notch: .010, edge: [[0, -.03, .018], [.12, -.03, .052], [.3, -.03, .078], [.5, -.03, .086], [.7, -.03, .078], [.88, -.03, .052], [1, -.03, .018]] },
      { part: 2, fan: true, root: [.215, -.005, .082], span: [-.05, 1, .05], chord: [-.8, 0, .55], long: .085, thick: .005, ribs: 14, edge: [[0, -.01, .045], [.3, -.01, .085], [.65, -.01, .088], [1, -.01, .040]] },
    ],
    skin: HIDE + `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float big=grain(p*vec3(5.,5.,3.)), mid=grain(p*17.), fine=grain(p*80.); float edge=length(p.xy*vec2(1.,1.15));
  // Silver on the flanks, slate towards the rim, and pale clouds that no two of them share.
  vec3 c=mix(ink(176.,182.,180.),ink(104.,116.,122.),smoothstep(.16,.40,edge+.16*(big-.5))); c=mix(c,ink(84.,96.,104.),.55*smoothstep(.05,.30,p.y+.10*(big-.5)));
  vec3 g=plates(p*vec3(15.,15.,4.)+.5*big,.95); c=mix(c,ink(214.,216.,208.),.55*(1.-smoothstep(.16,.42,g.y))*step(.45,g.z)*smoothstep(.42,.2,edge)); c=mix(c,ink(196.,196.,186.),.35*smoothstep(.02,-.25,p.y));
  float hide=ridge(p*vec3(22.,22.,10.)); c*=.76+.30*hide; c=mix(c,ink(206.,206.,196.),.35*scars(p,9.,.35,0.));
  if(s.part>.5){ c=mix(ink(96.,108.,116.),ink(130.,138.,140.),big)*(.8+.25*hide); c*=1.-.28*smoothstep(.5,1.,s.t); if(s.part>1.5&&s.part<2.5) c*=.9; }
  if(p.x>.44&&s.part<.5) c=mix(c,ink(92.,84.,82.),smoothstep(.455,.485,p.x)); 
  c*=.52+.24*fine+.10*big; o.c=c; o.high=.0014*hide+.0006*fine; o.thin=step(.5,s.part)*.12*smoothstep(.6,1.,s.c);
}` };
}

/** Eight arms stand evenly round the mouth, as the strokes of the ocean expect them (ocean/gaits.ts). */
const EIGHT = [1, 3, 5, 7].map((k) => k * PI / 8);
/** Eight arms, or ten: round ropes that leave the mouth in a ring and trail behind. Drawn straight, the ocean's own strokes open and curl them. */
const armRing = (at: V3, ring: number, angles: number[], long: (i: number) => number, wide: number, paddle = 0): Blade[] => angles.map((a, i): Blade => {
  const y = cos(a), z = sin(a);
  return { part: 2, flow: true, root: [at[0], at[1] + ring * y, max(.004, ring * z)], span: [-1, 0, 0], chord: [0, -z, y], long: long(i), thick: .42, root2: .8, ribs: 30, edge: [0, .1, .25, .45, .65, .8, .9, 1].map((t) => { const w = wide * (1 - t) ** .62 * (1 + .25 * exp(-((t / .1) ** 2))) + .0022 + paddle * exp(-(((t - .9) / .07) ** 2)); return [t, -w, w]; }) };
});

/** An octopus on its way: the soft bag of the body first, the eyes behind it, and eight arms after that. */
export function octopus(): Form {
  const flesh = all([egg(.300, .030, 0, .200, .108, .118, -.12), egg(.195, .020, 0, .115, .094, .108), egg(.060, .004, 0, .100, .066, .080), egg(-.030, -.004, 0, .060, .062, .066)], .06), brow = egg(.070, .052, .050, .044, .026, .030, .2), tube = limb([.110, -.070, .034], [.020, -.094, .046], .021, .014);
  const field: Field = (x, y, z) => {
    let d = melt(flesh(x, y, z), brow(x, y, z), .030); d = melt(d, tube(x, y, z), .016);
    d += .008 * exp(-((hypot(x - .068, y - .040, z - .084) / .016) ** 4));
    // Loose skin over soft flesh, and small warts that it can raise at will.
    return d + .0022 * sin(x * 60 + 5 * sin(y * 24)) * sin(z * 52 + y * 40) - .0030 * max(0, sin(x * 118 + 1) * sin(z * 104 + 2) * sin(y * 96)) * (y > -.02 ? 1 : 0);
  };
  return {
    box: [-.11, .515, -.13, .15, .135], field, fine: 104,
    eye: { at: [.066, .046, .0720], r: .0155, look: [.1, .12, 1] }, iris: [.42, .30, .10],
    blades: armRing([-.040, -.004, 0], .050, EIGHT, (i) => [.50, .56, .60, .54][i], .0190),
    skin: HIDE + `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float big=grain(p*vec3(7.,9.,9.)), mid=grain(p*26.), fine=grain(p*90.); vec3 g=plates(p*46.+.6*mid,.9);
  // Rust and rose, clouded, a net of dark lines and pale points in it.
  vec3 c=mix(ink(150.,66.,46.),ink(206.,124.,92.),smoothstep(.30,.72,big)); c=mix(c,ink(96.,38.,34.),.60*smoothstep(.52,.74,grain(p*vec3(12.,15.,15.)+4.))); c=mix(c,ink(236.,196.,166.),.50*(1.-smoothstep(.06,.30,g.y))*step(.55,g.z)); c*=.86+.22*smoothstep(.0,.12,g.x);
  float under=smoothstep(-.15,-.7,s.n.y)*step(s.part,.5); c=mix(c,ink(232.,196.,176.),.55*under);
  if(s.part>.5){
    // The inner side of an arm is pale, with two rows of round suckers.
    float inner=smoothstep(.10,.55,-dot(s.n.yz,normalize(p.yz-vec2(-.004,0.)+1e-4))), k=pow(s.t,1.2)*34.; vec2 q=vec2(fract(k+step(0.,s.c-.5)*.5)-.5,(abs(s.c-.5)-.20)*3.4); float r=length(q), cup=smoothstep(.40,.30,r), hole=smoothstep(.22,.12,r);
    vec3 pale=ink(228.,178.,156.); c=mix(c,mix(pale,mix(ink(246.,220.,200.),ink(150.,92.,82.),hole),cup),inner); c=mix(c,c*vec3(.86,.78,.80),smoothstep(.5,1.,s.t)); o.high+=.0020*(cup-1.6*hole)*inner; o.thin=.10+.25*smoothstep(.6,1.,s.t);
  } else o.thin=.05;
  c*=.78+.24*mid+.16*fine; o.c=c; o.high+=.0011*(1.-smoothstep(.1,.4,g.y))+.0007*fine;
}` };
}

/** The firefly squid: no longer than a finger, and covered in small blue lamps. */
export function fireflySquid(): Form {
  const flesh = all([egg(.235, .004, 0, .255, .066, .068), egg(.080, 0, 0, .110, .064, .068)], .05), head = egg(-.085, 0, 0, .062, .044, .056);
  const field: Field = (x, y, z) => { let d = melt(flesh(x, y, z), head(x, y, z), .018); d += .007 * exp(-((hypot(x + .085, y - .004, z - .060) / .021) ** 4)); return d; };
  return {
    box: [-.15, .51, -.08, .085, .085], field, fine: 92,
    eye: { at: [-.085, .004, .0450], r: .0200, look: [0, .05, 1] }, iris: [.30, .42, .50],
    blades: [
      // The hem at its end, one diamond made of two halves.
      { part: 2, flow: true, root: [.420, .012, .016], span: [-.42, .02, 1], long: .150, thick: .05, root2: .3, ribs: 16, edge: [[0, -.050, .210], [.25, -.020, .170], [.5, .010, .130], [.75, .040, .088], [1, .068, .074]] },
      ...armRing([-.125, 0, 0], .031, [.314, .942, 2.199, 2.827], (i) => [.26, .30, .33, .27][i], .0088), ...armRing([-.125, 0, 0], .029, [PI / 2], () => .44, .0052, .0040),
    ],
    skin: HIDE + `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float big=grain(p*vec3(9.,14.,14.)), mid=grain(p*40.); vec3 g=plates(p*vec3(58.,66.,66.),.85), h=plates(p*vec3(26.,30.,30.)+3.,.9);
  // Glassy rose and brown, freckled, darker along the back.
  vec3 c=mix(ink(176.,112.,112.),ink(214.,166.,158.),big); c=mix(c,ink(104.,44.,52.),.62*(1.-smoothstep(.12,.34,g.y))*step(.30,g.z)); c=mix(c,ink(86.,40.,56.),.40*smoothstep(.2,.9,s.n.y));
  // Its lamps: small, blue, most of them below. The deep makes them burn.
  float lamp=(1.-smoothstep(.10,.20,h.y))*step(.35,h.z)*smoothstep(.75,-.2,s.n.y); if(s.part>.5) lamp=(1.-smoothstep(.12,.24,length(vec2(fract(s.t*15.)-.5,(s.c-.5)*2.))))*.9; if(s.part>1.5&&p.x>.15) lamp*=.3;
  c=mix(c,ink(70.,196.,255.),lamp); c*=.84+.26*mid; o.c=c; o.thin=.28+.35*step(.5,s.part)*smoothstep(.2,1.,s.t); o.high=.0008*lamp;
}` };
}

/** Somebody who dives on one breath: arms stretched ahead, a dark suit, one wide fin for both feet. */
export function freediver(): Form {
  const torso = trunk([[.24, .030, .030, .030, .004], [.275, .052, .042, .042, .002], [.31, .092, .050, .052, 0], [.36, .098, .054, .058, -.002], [.43, .082, .048, .050, -.002], [.49, .070, .042, .040, 0], [.55, .080, .054, .044, .002], [.60, .082, .058, .042, .002], [.645, .074, .046, .040, 0]]);
  const skull = egg(.300, .006, 0, .052, .043, .036, -.12), chin = egg(.318, -.024, 0, .026, .018, .023), neck = limb([.262, .002, 0], [.215, 0, 0], .029, .034);
  const arm = [limb([.165, .004, .086], [.315, .018, .068], .030, .023), limb([.315, .018, .068], [.445, .012, .022], .022, .0135), egg(.474, .010, .012, .032, .0085, .017)];
  const leg = [limb([-.110, 0, .040], [-.265, -.004, .030], .040, .027), limb([-.265, -.004, .030], [-.395, .002, .022], .027, .015), egg(-.417, -.002, .022, .030, .012, .017)];
  const limbs = all([...arm], .012), legs = all([...leg], .014);
  const field: Field = (x, y, z) => {
    let d = melt(melt(torso(x, y, z), neck(x, y, z), .035), melt(skull(x, y, z), chin(x, y, z), .018), .020); d = melt(d, limbs(x, y, z), .028); d = melt(d, legs(x, y, z), .030);
    // The hollow of the back and the folds of rubber at elbow and knee.
    d += .0035 * crease(z, .010) * (x > -.10 && x < .20 && y > 0 ? 1 : 0); return d + .0011 * sin(x * 170) * (bump(x, y, z, .315, .018, .068, .05) + bump(x, y, z, -.262, -.02, .03, .05));
  };
  return {
    box: [-.455, .515, -.075, .075, .130], field, fine: 124,
    eye: { at: [.335, -.0065, .0155], r: .0052, look: [1, -.3, .5] }, iris: [.10, .07, .05],
    blades: [{ part: 1, pair: true, root: [-.415, -.002, .002], span: [-.42, 0, 1], long: .160, thick: .030, root2: .5, ribs: 22, edge: [[0, -.030, .135], [.2, -.032, .150], [.5, -.024, .160], [.8, -.006, .150], [.94, .016, .130], [1, .040, .100]] }],
    skin: HIDE + `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float big=grain(p*vec3(9.,14.,14.)), fine=grain(p*vec3(120.,160.,160.)); vec3 c=mix(ink(24.,34.,46.),ink(48.,64.,80.),big);
  // Smooth rubber with a lighter panel down each side, seams beside it, and bare hands.
  float a=atan(p.y,abs(p.z)+1e-4), side=smoothstep(.55,.35,abs(a))*step(-.40,p.x)*step(p.x,.20); c=mix(c,ink(78.,112.,132.)*(.8+.3*big),.65*side); c*=1.-.35*line(abs(a)-.46,.05)*step(p.x,.20);
  float hand=smoothstep(.440,.446,p.x); c=mix(c,ink(196.,146.,116.)*(.86+.2*fine),hand);
  // The face looks down and ahead, behind a small mask.
  float face=smoothstep(.302,.312,p.x-.35*p.y)*step(abs(p.z),.034)*step(p.x,.37)*smoothstep(.030,.022,p.y); c=mix(c,ink(202.,150.,120.)*(.9+.15*fine),face);
  float mask=smoothstep(.016,.012,abs(p.y+.004))*face*step(.322,p.x); c=mix(c,ink(22.,26.,32.),mask); c=mix(c,ink(96.,132.,150.),mask*smoothstep(.010,.005,abs(p.y+.004)));
  if(s.part>.5){ float rib=rays(s,44.); c=mix(ink(30.,52.,66.),ink(70.,98.,108.),smoothstep(.1,.9,s.c))*(.84+.2*rib); c=mix(c,ink(26.,36.,46.),1.-smoothstep(.04,.12,s.c)); o.thin=.18*smoothstep(.3,1.,s.c); }
  c*=.92+.14*fine; o.c=c; o.high=.0003*fine;
}` };
}

// ---------------------------------------------------------------- the ancient ones

/** The first great hunter: a flat body rowed by a wave that runs down its flaps, two spined arms curled before its mouth, eyes on stalks. */
export function anomalocaris(): Form {
  const body = trunk([[.10, .052, .024, .026, .004], [.13, .082, .036, .040, .004], [.18, .096, .044, .044, .002], [.26, .092, .046, .040, 0], [.40, .086, .044, .036, 0], [.56, .072, .038, .031, 0], [.70, .054, .030, .025, 0], [.82, .036, .022, .019, 0], [.92, .020, .013, .012, 0], [.97, .010, .008, .008, 0]]), stalk = limb([.330, .024, .064], [.345, .044, .112], .017, .014), ball = egg(.350, .048, .126, .026, .024, .024);
  const field: Field = (x, y, z) => { let d = body(x, y, z); d += .0040 * crease(((x + .40) * 13.5) % 1 - .5, .16) * (x > -.40 && x < .30 ? 1 : 0) * (y > -.01 ? 1 : .5); d = melt(d, stalk(x, y, z), .018); d = melt(d, ball(x, y, z), .010); return x > .28 ? carve(d, -egg(.325, -.044, 0, .040, .014, .034)(x, y, z), .008) : d; };
  const lobes = Array.from({ length: 11 }, (_, i): Blade => { const t = i / 10, k = sin(PI * (.30 + .58 * t)) ** .8, x = .245 - .56 * t; return { part: 2, flow: true, root: [x, -.006, .080 - .058 * t], span: [-.42, -.04, 1], long: .205 * k, thick: .030, root2: .16, ribs: 9, edge: [[0, -.034, .044], [.3, -.036, .050], [.6, -.028, .050], [.85, -.010, .042], [1, .012, .026]].map(([a, b, c]) => [a, b * (1 - .35 * t), c * (1 - .35 * t)]) }; });
  return {
    box: [-.48, .41, -.075, .08, .156], field, fine: 96,
    eye: { at: [.353, .050, .1310], r: .0225, look: [.35, .15, 1] }, iris: [.05, .035, .05],
    blades: [
      ...lobes, ...[0, 1, 2].map((i): Blade => ({ part: 1, pair: true, root: [-.375 - .028 * i, .010, .006], span: [-.72 - .22 * i, 1.0 - .30 * i, .62], long: .150 - .010 * i, thick: .035, root2: .3, ribs: 9, edge: [[0, -.014, .024], [.4, -.020, .034], [.8, -.010, .034], [1, .012, .022]] })),
    ],
    more: (tube) => {
      // The arms: jointed, curled under, each joint with its spine.
      for (const s of [-1, 1]) {
        const line = Array.from({ length: 15 }, (_, i): V3 => { const t = i / 14, a = -.15 + 2.75 * t * t; return [.385 + .165 * sin(min(1.45, a + .55)) * (t < .001 ? 0 : t ** .8), -.010 - .125 * (1 - cos(a)) * .62, s * (.034 + .030 * sin(t * 2.6))]; });
        tube(line, (t) => (.0185 - .0125 * t) * (1 + .10 * sin(t * 88)), 0, 8);
        for (let i = 2; i < 14; i++) { const p = line[i], q = line[i - 1], dx = p[0] - q[0], dy = p[1] - q[1], l = hypot(dx, dy) || 1, k = .030 * (1 - .45 * i / 14) * (i % 2 ? 1 : .7); tube([p, [p[0] + dy / l * k * .6, p[1] - dx / l * k * .6, p[2] * .94], [p[0] + dy / l * k + dx / l * .008, p[1] - dx / l * k, p[2] * .88]], (t) => .0042 * (1 - .9 * t), 21, 4); }
      }
    },
    skin: HIDE + `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float big=grain(p*vec3(8.,8.,12.)), mid=grain(p*36.), fine=grain(p*110.), ring=.5+.5*cos((p.x+.40)*13.5*6.2832); vec3 c=mix(ink(150.,54.,36.),ink(204.,100.,58.),smoothstep(.3,.7,big));
  c=mix(c,ink(92.,30.,30.),.55*smoothstep(.55,.95,ring)*step(s.part,.5)); c=mix(c,ink(236.,186.,130.),.75*smoothstep(-.1,-.7,s.n.y)*step(s.part,.5)); c=mix(c,ink(66.,24.,32.),.5*line(p.z,.012)*step(0.,s.n.y)*step(s.part,.5));
  if(s.part>.5){ float vein=pow(.5+.5*cos(s.c*40.+2.*s.t),3.); c=mix(ink(196.,84.,48.),ink(244.,190.,128.),smoothstep(.25,1.,s.t)); c=mix(c,ink(120.,40.,36.),.40*vein+.45*smoothstep(.16,.0,s.c)); c=mix(c,ink(70.,24.,40.),.45*smoothstep(.86,1.,s.t)); o.thin=.30*smoothstep(.2,1.,s.t); }
  c*=.80+.22*mid+.14*fine; o.c=c; o.high=.0006*fine;
}` };
}

/** A fish in plate armour, as long as a bus, with shears of bone instead of teeth. */
export function dunkleosteus(): Form {
  const body = trunk([[.01, .052, .046, .050, -.004], [.03, .082, .078, .082, -.004], [.08, .108, .112, .108, 0], [.16, .124, .134, .124, .002], [.26, .126, .140, .128, .002], [.36, .112, .124, .114, .002], [.48, .086, .098, .090, .002], [.62, .058, .070, .064, .002], [.76, .034, .044, .042, .002], [.88, .020, .028, .028, .004], [1, .008, .012, .012, .006]]);
  const jaw = egg(.405, -.082, 0, .110, .034, .080, .10), gape = egg(.500, -.034, 0, .100, .017, .110, -.10);
  const field: Field = (x, y, z) => {
    let d = melt(body(x, y, z), jaw(x, y, z), .03); d = carve(d, -gape(x, y, z), .010);
    // The plates meet in clear steps: head, neck, chest.
    const neck = x - (.225 + .10 * y), chest = x - (.075 - .28 * abs(y)); d -= .0070 * (neck > 0 ? 1 : 0) * exp(-max(0, neck) / .05) + .0070 * (chest > 0 ? exp(-chest / .045) : 0);
    if (x > .1 && y > .02) d += .0032 * crease(z - .028 - .10 * (.42 - x), .0035);
    d += .0030 * crease(y - .012 - .12 * (x - .2), .004) * (x > .22 && x < .40 ? 1 : 0);
    return d + .012 * exp(-((hypot(x - .418, y - .040, z - .094) / .024) ** 4));
  };
  return {
    box: [-.51, .52, -.135, .155, .140], field, fine: 104,
    eye: { at: [.416, .040, .0790], r: .0200, look: [.30, .05, 1] }, iris: [.30, .22, .08],
    blades: [
      { part: 3, root: [-.02, .098, 0], span: [-.55, 1, 0], long: .110, thick: .10, root2: .6, ribs: 20, edge: [[0, -.03, .150], [.3, .004, .130], [.65, .034, .112], [1, .070, .090]] },
      { part: 3, root: [-.235, -.046, 0], span: [-.7, -1, 0], long: .070, thick: .1, ribs: 12, edge: [[0, -.02, .078], [.5, 0, .066], [1, .030, .046]] },
      { part: 2, root: [.120, -.082, .086], span: [-.55, -.40, .72], long: .180, thick: .10, root2: .5, ribs: 20, edge: [[0, -.012, .100], [.3, -.006, .098], [.6, .012, .094], [.86, .038, .086], [1, .064, .076]] },
      { part: 2, root: [-.130, -.068, .036], span: [-.65, -.55, .5], long: .080, thick: .10, ribs: 12, edge: [[0, -.01, .060], [.5, 0, .050], [1, .020, .034]] },
      crescent([-.455, .008, 0], .215, 1, 1.05, .70), crescent([-.455, -.002, 0], .130, -1, 1, .55),
    ],
    more: (tube) => { for (const s of [-1, 1]) { // Two fangs of bone above, two below, honed against each other.
      tube([[.468, -.018, s * .030], [.472, -.040, s * .031], [.466, -.066, s * .030]], (t) => .0105 * (1 - .85 * t), 21, 6); tube([[.452, -.066, s * .040], [.462, -.040, s * .041], [.464, -.018, s * .040]], (t) => .0105 * (1 - .85 * t), 21, 6); } },
    skin: HIDE + `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float big=grain(p*vec3(5.,6.,6.)), mid=grain(p*20.), fine=grain(p*78.), on=1.-step(.5,s.part); float bone=on*smoothstep(-.004,.006,p.x-(.075-.28*abs(p.y)));
  // Bone, weathered and pitted, brown over cream; behind it a hide without scales.
  vec3 pit=plates(p*74.,.9); vec3 shell=mix(ink(98.,82.,60.),ink(162.,142.,108.),smoothstep(.3,.72,.6*big+.4*mid)); shell*=.74+.34*smoothstep(.10,.42,pit.y); shell=mix(shell,ink(56.,48.,38.),.5*smoothstep(.55,.8,grain(p*9.+3.)));
  vec3 hide=mix(ink(62.,66.,58.),ink(98.,100.,84.),big); hide=mix(hide,ink(44.,48.,44.),.5*smoothstep(.5,.72,grain(p*vec3(9.,22.,22.)))); vec3 c=mix(hide,shell,bone);
  float belly=on*smoothstep(-.02,-.09,p.y+.03*(big-.5)); c=mix(c,ink(204.,194.,164.),.72*belly);
  float neck=p.x-(.225+.10*p.y), chest=p.x-(.075-.28*abs(p.y)), seam=max(line(neck,.005),line(chest,.005))*on; seam=max(seam,.8*line(abs(p.z)-.028-.10*(.42-p.x),.004)*step(.1,p.x)*step(.02,p.y)*on); seam=max(seam,.8*line(p.y-.012-.12*(p.x-.2),.004)*step(.22,p.x)*step(p.x,.40)*on); c*=1.-.62*seam;
  c=mix(c,ink(190.,176.,146.),.30*scars(p,8.,.30,on)); float mouth=1.-smoothstep(.86,1.04,length((p-vec3(.500,-.034,0.))/vec3(.104,.021,.114))); c=mix(c,ink(66.,34.,30.),mouth*on);
  if(on<.5){ c=mix(hide*.85,ink(120.,116.,96.),.4*smoothstep(.2,.9,s.t)); c*=.85+.2*rays(s,46.); }
  c*=.80+.22*mid+.16*fine; o.c=c; o.high=(-.0012*(1.-smoothstep(.08,.30,pit.y))*bone+.0006*fine-.002*seam)*(1.-mouth); o.thin=(1.-on)*.12*smoothstep(.6,1.,s.c);
}` };
}

/** The old fish that was thought lost: deep blue with white clouds, and fins on stalks that step like legs. */
export function coelacanth(): Form {
  const body = trunk([[.01, .036, .040, .042, -.004], [.04, .062, .068, .072, -.004], [.10, .084, .100, .100, 0], [.20, .098, .128, .122, .002], [.34, .100, .138, .128, .002], [.50, .086, .122, .112, .002], [.66, .064, .094, .088, .002], [.80, .044, .070, .066, .002], [.90, .030, .054, .052, .002], [.97, .018, .032, .032, .002]]);
  const lobes = all([limb([.215, -.050, .086], [.150, -.082, .142], .034, .020), limb([-.055, -.100, .040], [-.115, -.142, .072], .030, .018)], .001), above = limb([-.170, .078, 0], [-.225, .148, 0], .030, .018), below = limb([-.205, -.070, 0], [-.258, -.138, 0], .030, .018);
  const field: Field = (x, y, z) => {
    let d = melt(body(x, y, z), lobes(x, y, z), .030); d = melt(melt(d, above(x, y, z), .035), below(x, y, z), .035);
    d += .0055 * crease(x - .245 - .9 * (y - .01) ** 2, .006) * (z > .02 ? 1 : 0) + .0050 * crease(y + .032 - .12 * (.5 - x), .0040) * (x > .36 ? 1 : 0);
    return d + .007 * exp(-((hypot(x - .400, y - .030, z - .070) / .021) ** 4));
  };
  const tuft = (part: 1 | 2 | 3, root: V3, span: V3, chord: V3, long: number, deep: number): Blade => ({ part, fan: true, root, span, chord, long, thick: .006, ribs: 26, notch: .012, edge: [[0, -.020, deep * .55], [.18, -.022, deep * .85], [.42, -.022, deep], [.66, -.022, deep * .96], [.86, -.022, deep * .74], [1, -.020, deep * .42]] });
  return {
    box: [-.49, .50, -.170, .180, .170], field, fine: 98,
    eye: { at: [.400, .030, .0560], r: .0185, look: [.25, .06, 1] }, iris: [.52, .50, .22],
    blades: [
      tuft(3, [.130, .118, 0], [-1, -.06, 0], [-.35, 1, 0], .140, .105), tuft(3, [-.188, .118, 0], [-.70, .72, 0], [-.7, .7, 0], .085, .090), tuft(3, [-.222, -.108, 0], [-.66, -.74, 0], [-.7, -.7, 0], .085, .085),
      tuft(2, [.176, -.052, .150], [-.10, -.95, .12], [-.72, -.30, .62], .066, .150), tuft(2, [-.094, -.120, .078], [-.10, -.90, .20], [-.80, -.42, .42], .054, .110),
      // Three lobes to one tail.
      { part: 1, fan: true, root: [-.375, .052, 0], span: [-1, -.32, 0], chord: [-.45, 1, 0], long: .110, thick: .006, ribs: 26, notch: .012, edge: [[0, -.02, .06], [.3, -.02, .105], [.7, -.02, .110], [1, -.02, .060]] },
      { part: 1, fan: true, root: [-.375, -.050, 0], span: [-1, .32, 0], chord: [-.45, -1, 0], long: .110, thick: .006, ribs: 26, notch: .012, edge: [[0, -.02, .06], [.3, -.02, .105], [.7, -.02, .110], [1, -.02, .060]] },
      { part: 1, fan: true, root: [-.470, -.020, 0], span: [0, 1, 0], chord: [-1, 0, 0], long: .044, thick: .006, ribs: 12, notch: .008, edge: [[0, -.03, .028], [.5, -.03, .064], [1, -.03, .028]] },
    ],
    skin: HIDE + `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float big=grain(p*vec3(6.,7.,7.)), mid=grain(p*24.), fine=grain(p*90.), on=1.-step(.5,s.part); float a=atan(p.y,abs(p.z)+1e-4)*.11; vec2 q=vec2(-p.x,a)*34.; q.x+=.5*step(.5,fract(floor(q.y)*.5)); vec2 f=fract(q)-.5; float scale=length(f*vec2(1.,1.05)+vec2(.12,0.));
  vec3 c=mix(ink(34.,52.,84.),ink(66.,90.,122.),smoothstep(.3,.72,big)); float body_=on*smoothstep(.25,.23,p.x); c*=1.-.30*smoothstep(.34,.56,scale)*body_;
  // White clouds, each fish with its own.
  vec3 g=plates(p*vec3(13.,15.,10.)+.7*big,.95); float cloud=(1.-smoothstep(.18,.34,g.y+.10*(mid-.5)))*step(.44,g.z); c=mix(c,ink(206.,212.,214.),.86*cloud); c=mix(c,ink(110.,128.,150.),.35*smoothstep(-.04,-.12,p.y)*on);
  if(on<.5){ float ray=rays(s,58.); c=mix(ink(40.,58.,88.),ink(104.,126.,150.),.6*ray)*(.8+.3*big); o.thin=.20*smoothstep(.3,1.,s.t); }
  c*=1.-.5*line(p.y+.032-.12*(.5-p.x),.004)*step(.36,p.x)*on; c*=.80+.22*mid+.16*fine; o.c=c; o.high=.0011*(1.-smoothstep(.2,.52,scale))*body_+.0004*fine;
}` };
}

/** The fish with wrists: a flat head like a crocodile's, eyes on top, and front fins that could already hold it up. */
export function tiktaalik(): Form {
  const body = trunk([[.01, .030, .012, .014, 0], [.04, .058, .018, .020, 0], [.10, .078, .026, .028, .002], [.17, .084, .036, .038, .004], [.24, .074, .042, .044, .004], [.32, .084, .052, .052, .004], [.44, .082, .056, .054, .004], [.58, .062, .048, .044, .002], [.72, .042, .036, .034, .002], [.86, .024, .024, .022, .002], [1, .008, .010, .010, .002]]);
  const lobes = all([limb([.195, -.018, .070], [.130, -.050, .128], .030, .019), limb([-.090, -.026, .046], [-.140, -.050, .082], .022, .014)], .001), brow = egg(.352, .030, .026, .024, .014, .015);
  const field: Field = (x, y, z) => { let d = melt(melt(body(x, y, z), lobes(x, y, z), .026), brow(x, y, z), .014); d += .0045 * crease(y + .004 - .02 * (.5 - x), .0032) * (x > .30 && z > .012 ? 1 : 0) + .0040 * crease(x - .262 - .3 * z * z, .007) * (y > -.02 ? 1 : 0); d += .003 * sin((x + .4) * 150) * exp(-((max(0, y - .02) / .03) ** 2)) * (x < .16 && y > 0 ? .5 : 0); return d + .005 * exp(-((hypot(x - .354, y - .034, z - .038) / .0125) ** 4)); };
  return {
    box: [-.51, .50, -.075, .075, .155], field, fine: 112,
    eye: { at: [.354, .034, .0310], r: .0105, look: [.2, .6, 1] }, iris: [.42, .32, .10],
    blades: [
      { part: 2, fan: true, root: [.158, -.030, .112], span: [-.55, -.45, .55], chord: [-.70, -.10, -.25], long: .105, thick: .006, ribs: 24, notch: .010, edge: [[0, -.03, .050], [.3, -.03, .088], [.7, -.03, .096], [1, -.03, .050]] },
      { part: 2, fan: true, root: [-.118, -.036, .068], span: [-.60, -.45, .50], chord: [-.70, -.10, -.25], long: .070, thick: .005, ribs: 18, notch: .008, edge: [[0, -.02, .036], [.4, -.02, .062], [1, -.02, .034]] },
      { part: 3, fan: true, root: [-.120, .040, 0], span: [-1, -.09, 0], chord: [-.25, 1, 0], long: .170, thick: .005, ribs: 28, notch: .008, edge: [[0, -.02, .012], [.35, -.02, .040], [.75, -.02, .036], [1, -.02, .012]] },
      { part: 1, fan: true, root: [-.330, .016, 0], span: [-1, -.10, 0], chord: [-.12, 1, 0], long: .235, thick: .005, ribs: 34, notch: .008, edge: [[0, -.02, .016], [.4, -.02, .052], [.8, -.02, .050], [1, -.03, .020]] },
      { part: 1, fan: true, root: [-.330, -.016, 0], span: [-1, .10, 0], chord: [-.12, -1, 0], long: .235, thick: .005, ribs: 34, notch: .008, edge: [[0, -.02, .016], [.4, -.02, .046], [.8, -.02, .042], [1, -.03, .020]] },
    ],
    skin: HIDE + `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float big=grain(p*vec3(6.,9.,9.)), mid=grain(p*30.), fine=grain(p*100.), on=1.-step(.5,s.part); float a=atan(p.y-.004,abs(p.z)+1e-4)*.07; vec2 q=vec2(-p.x+a*.5,a)*52.; q.x+=.5*step(.5,fract(floor(q.y)*.5)); float scale=length(fract(q)-.5), back=on*smoothstep(.255,.245,p.x);
  // Mud, moss and sand: it lies in the shallows and nobody sees it.
  vec3 c=mix(ink(76.,72.,44.),ink(134.,122.,78.),smoothstep(.28,.74,big)); c=mix(c,ink(48.,48.,32.),.70*smoothstep(.50,.66,grain(p*vec3(10.,16.,16.)+5.))); c=mix(c,ink(208.,194.,152.),on*smoothstep(.004,-.028,p.y+.010*(mid-.5))); c*=1.-.32*smoothstep(.32,.56,scale)*back;
  vec3 pit=plates(p*66.,.9); c*=mix(1.,.78+.30*smoothstep(.1,.4,pit.y),on-back); c*=1.-.45*line(p.y+.004-.02*(.5-p.x),.0034)*step(.30,p.x)*step(.012,abs(p.z));
  if(on<.5){ float ray=rays(s,62.); c=mix(ink(82.,78.,50.),ink(168.,154.,106.),.55*ray+.2*s.t)*(.8+.3*big); o.thin=.22*smoothstep(.3,1.,s.t); }
  c*=.80+.22*mid+.16*fine; o.c=c; o.high=.0010*(1.-smoothstep(.2,.5,scale))*back+.0004*fine;
}` };
}

/** A squid in a coiled house of ribs. It swims house first, and its arms come after it. */
export function ammonite(): Form {
  const cx = .105, cy = .070, R = .365, grow = .112, open = PI * 1.18; // The coil grows by the same share with every turn, as shells do.
  const at = (turn: number) => R * exp(-grow * turn);
  const shell: Field = (x, y, z) => {
    const X = x - cx, Y = y - cy, rho = hypot(X, Y); let turn = open - atan2(Y, X); turn = ((turn % (2 * PI)) + 2 * PI) % (2 * PI); let d = 9;
    for (let k = 0; k < 4; k++, turn += 2 * PI) { const outer = at(turn), tube = outer * .272, rib = 1 + .055 * cos(turn * 15) * (k < 2 ? 1 : 0); d = min(d, (hypot((rho - (outer - tube)) / tube, z / (tube * .92)) - rib) * tube * .92); }
    // The mouth of the house is cut open.
    return d;
  };
  const mx = cx + cos(open) * R * .728, my = cy + sin(open) * R * .728, soft = all([egg(mx - .045, my - .020, 0, .080, .078, .078), egg(mx - .112, my - .028, 0, .052, .056, .058)], .03), hood = egg(mx - .070, my + .040, 0, .070, .030, .056, .1);
  const field: Field = (x, y, z) => { let d = min(shell(x, y, z), melt(soft(x, y, z), hood(x, y, z), .02)); d += .006 * exp(-((hypot(x - mx + .092, y - my + .018, z - .066) / .020) ** 4)); return d; };
  return {
    box: [-.42, .50, -.33, .45, .150], field, fine: 104,
    eye: { at: [mx - .092, my - .018, .0505], r: .0185, look: [-.1, .05, 1] }, iris: [.50, .36, .14],
    blades: armRing([mx - .125, my - .028, 0], .032, EIGHT, (i) => [.26, .30, .32, .28][i], .0118),
    skin: HIDE + `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; vec2 d=p.xy-vec2(${cx.toFixed(3)},${cy.toFixed(3)}); float rho=length(d), turn=mod(${open.toFixed(4)}-atan(d.y,d.x),6.28318), mid=grain(p*26.), fine=grain(p*95.), big=grain(p*6.);
  float k=floor(max(0.,log(max(rho,.004)/${R.toFixed(3)})/-${grow.toFixed(3)}-turn)/6.28318+.0); turn+=6.28318*max(0.,k); bool house=s.part<.5&&!(p.x<${(mx + .012).toFixed(3)}&&length(p-vec3(${(mx - .07).toFixed(3)},${(my - .015).toFixed(3)},0.))<.125);
  if(house){
    // Mother of pearl under brown flames, every rib with its own light.
    float rib=.5+.5*cos(turn*15.), flame=smoothstep(.42,.62,.5+.32*sin(turn*3.75+5.*(rho-.2)+2.*big)+.35*(mid-.5)); vec3 c=mix(ink(232.,212.,172.),ink(206.,170.,118.),big); c=mix(c,ink(134.,70.,38.),.80*flame); c*=.70+.36*rib;
    c=mix(c,mix(ink(190.,212.,204.),ink(226.,176.,190.),.5+.5*sin(turn*9.+rho*40.)),.26*smoothstep(.5,.8,mid)); float inner=smoothstep(.10,.03,rho); c*=1.-.35*inner; c*=.84+.18*mid+.14*fine; o.c=c; o.high=.0010*rib+.0004*fine; return;
  }
  vec3 g=plates(p*60.,.9); vec3 c=mix(ink(178.,92.,66.),ink(228.,160.,126.),mid); c=mix(c,ink(112.,46.,40.),.55*(1.-smoothstep(.1,.36,g.y))*step(.4,g.z)); if(s.part>.5){ c=mix(c,ink(238.,192.,160.),.5*smoothstep(.2,1.,s.t)); o.thin=.22*smoothstep(.3,1.,s.t); } c*=.84+.24*fine; o.c=c; o.high=.0006*fine;
}` };
}

/** A reptile that became a dolphin long before there were dolphins: a long beak, an eye as large as a plate, a tail that stands upright. */
export function ichthyosaur(): Form {
  const body = trunk([[.155, .030, .034, .036, -.002], [.18, .046, .052, .050, 0], [.22, .066, .074, .070, .002], [.30, .086, .096, .092, .003], [.40, .092, .102, .100, .003], [.52, .080, .090, .088, .002], [.64, .058, .068, .066, .001], [.76, .036, .046, .044, 0], [.87, .020, .028, .028, -.002], [.95, .012, .018, .018, -.008], [1, .007, .010, .010, -.016]]);
  const top = limb([.500, -.012, 0], [.300, .002, 0], .0135, .037, .74), low = limb([.494, -.026, 0], [.290, -.030, 0], .0125, .033, .64);
  const field: Field = (x, y, z) => { let d = body(x, y, z); if (x > .2) { d = melt(d, melt(top(x, y, z), low(x, y, z), .005), .030); d += .0030 * crease(y + .0165 - .012 * max(0, .5 - x), .0022) * (x > .285 ? 1 : 0); d += .008 * exp(-((hypot(x - .300, y - .012, z - .046) / .023) ** 4)); } return d; };
  const paddle = (root: V3, long: number, k: number): Blade => ({ part: 2, root, span: [-.60, -.52, .62], long, thick: .10, curl: -.05, root2: .5, ribs: 20, edge: [[0, -.012, .056], [.3, -.018, .064], [.6, -.008, .062], [.85, .014, .056], [1, .042, .050]].map(([t, a, b]) => [t, a * k, b * k]) });
  return {
    box: [-.51, .52, -.110, .115, .105], field, fine: 118,
    eye: { at: [.300, .012, .0370], r: .0205, look: [.2, .05, 1] }, iris: [.46, .30, .08],
    blades: [
      { part: 3, root: [.080, .088, 0], span: [-.30, 1, 0], long: .120, thick: .09, root2: .5, ribs: 22, edge: [[0, -.03, .120], [.3, .012, .108], [.6, .048, .104], [.85, .084, .112], [1, .110, .120]] },
      paddle([.205, -.060, .052], .175, 1.1), paddle([-.115, -.056, .036], .100, .72),
      { part: 1, root: [-.452, .002, 0], span: [-.50, 1, 0], long: .215, thick: .08, root2: .45, ribs: 26, edge: scaled(SWEPT, .58, .50) }, { part: 1, root: [-.452, -.010, 0], span: [-.50, -1, 0], long: .215, thick: .08, root2: .45, ribs: 26, edge: scaled(SWEPT, .58, .50) },
    ],
    skin: HIDE + `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float up=s.n.y, big=grain(p*vec3(4.5,8.,8.)), mid=grain(p*vec3(16.,30.,30.)), fine=grain(p*vec3(70.,110.,110.)), on=1.-step(.5,s.part); float line_=p.y+.026*(big-.5)+.010*(mid-.5)+.014*up;
  vec3 back=mix(ink(44.,58.,66.),ink(80.,96.,100.),smoothstep(.3,.72,big)); vec3 c=mix(back,ink(214.,206.,182.),on*smoothstep(.002,-.045,line_));
  // Bars like light on a sandy floor, and an old gold edge between dark and pale.
  float bar=smoothstep(.55,.75,.5+.5*sin(p.x*52.+5.*big+3.*p.y*20.)); c=mix(c,ink(34.,46.,54.),.45*bar*on*smoothstep(-.02,.03,line_)*smoothstep(.22,.05,p.x)); c=mix(c,ink(196.,154.,86.),.42*exp(-pow((line_+.014)/.014,2.))*on);
  if(on<.5){ c=mix(back*.82,ink(110.,118.,114.),.3*smoothstep(.1,.5,s.c)*smoothstep(.9,.5,s.c)); if(s.part>1.5&&s.part<2.5) c=mix(c,ink(170.,164.,146.),.6*smoothstep(.1,-.5,up)); }
  else if(p.x>.285){ c*=1.-.5*line(p.y+.0165-.012*max(0.,.5-p.x),.0024); c=mix(c,ink(226.,216.,192.),.5*(1.-smoothstep(.0014,.0034,abs(abs(p.y+.0165)-.0030)))*step(.55,fract(p.x*150.))*step(.33,p.x)); }
  c=mix(c,ink(160.,168.,164.),.26*scars(p,9.,.25,on)); c*=.86+.16*mid+.12*fine; o.c=c; o.high=.0004*fine; o.thin=(1.-on)*.12*smoothstep(.65,1.,s.c);
}` };
}

/** A neck as long as the rest of it, a small head that looks around, and four wings to fly through the water. */
export function plesiosaur(): Form {
  const body = trunk([[.012, .012, .010, .012, 0], [.030, .022, .017, .018, .001], [.060, .027, .023, .020, .001], [.082, .020, .020, .018, 0], [.11, .0165, .018, .018, 0], [.20, .020, .021, .022, 0], [.30, .028, .029, .030, 0], [.37, .046, .042, .044, 0], [.43, .082, .062, .062, .001], [.50, .110, .078, .074, .002], [.58, .118, .084, .076, .002], [.67, .100, .074, .066, .002], [.76, .062, .050, .046, .001], [.85, .032, .029, .028, 0], [.94, .014, .014, .014, 0], [1, .005, .006, .006, 0]]), brow = egg(.446, .014, .013, .016, .008, .008);
  const field: Field = (x, y, z) => { let d = melt(body(x, y, z), brow(x, y, z), .008); d += .0028 * crease(y + .004 - .03 * (.5 - x), .0020) * (x > .436 ? 1 : 0); d += .0012 * sin(x * 230) * (x > .15 && x < .40 ? exp(-((max(0, y) / .02) ** 2)) : 0); return d + .004 * exp(-((hypot(x - .447, y - .0085, z - .0225) / .0075) ** 4)); };
  const wing = (root: V3, long: number, back: number): Blade => ({ part: 2, root, span: [-back, -.14, .92], long, thick: .10, curl: -.03, root2: .5, ribs: 28, edge: [[0, -.016, .070], [.2, -.018, .070], [.45, -.006, .068], [.7, .018, .070], [.88, .046, .076], [1, .072, .082]] });
  return {
    box: [-.51, .50, -.085, .095, .125], field, fine: 126,
    eye: { at: [.447, .0085, .0165], r: .0068, look: [.35, .1, 1] }, iris: [.40, .32, .10],
    blades: [wing([.040, -.026, .092], .300, .46), wing([-.200, -.022, .074], .265, .66), { part: 1, fan: true, root: [-.420, .008, 0], span: [-1, 0, 0], chord: [-.4, 1, 0], long: .072, thick: .006, ribs: 12, edge: [[0, -.012, .008], [.5, -.012, .030], [1, -.012, .010]] }],
    skin: HIDE + `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float up=s.n.y, big=grain(p*vec3(5.,8.,8.)), mid=grain(p*vec3(20.,30.,30.)), fine=grain(p*110.), on=1.-step(.5,s.part), y=p.y+.018*(big-.5)+.006*(mid-.5)+.010*up;
  vec3 back=mix(ink(52.,68.,60.),ink(96.,112.,92.),smoothstep(.3,.74,big)); vec3 c=mix(back,ink(212.,204.,176.),on*smoothstep(.0,-.040,y)); vec3 g=plates(p*vec3(18.,20.,20.)+.5*big,.95);
  // Dapples, larger on the back than along the neck.
  c=mix(c,ink(36.,48.,46.),.50*(1.-smoothstep(.20,.42,g.y))*step(.40,g.z)*smoothstep(-.02,.02,y+.02*(1.-on))); c=mix(c,ink(150.,158.,126.),.28*exp(-pow((y+.004)/.012,2.))*on);
  if(on<.5){ c=mix(back*.9,ink(60.,72.,66.),.5*s.t); c=mix(c,ink(178.,172.,146.),.6*smoothstep(.0,-.5,up)); c*=.92+.14*smoothstep(.0,.4,s.c); } c*=1.-.5*line(p.y+.004-.03*(.5-p.x),.0020)*step(.436,p.x)*on;
  vec3 hide=plates(p*90.,.8); c*=.88+.16*smoothstep(.02,.2,hide.x); c*=.84+.18*mid+.12*fine; o.c=c; o.high=.0005*smoothstep(.0,.2,hide.x)+.0003*fine; o.thin=(1.-on)*.12*smoothstep(.7,1.,s.c);
}` };
}

export const WILD: Record<string, () => Form> = Object.fromEntries(Object.entries({ hammerhead, mola, octopus, fireflySquid, freediver, anomalocaris, dunkleosteus, coelacanth, tiktaalik, ammonite, ichthyosaur, plesiosaur }).map(([id, make]) => [`wild-${id}`, make]));
