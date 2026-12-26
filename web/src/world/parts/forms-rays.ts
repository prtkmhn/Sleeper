// Rays and the whale shark.
import { type Field, type Form, carve, egg, trunk } from './sculpt';
import { SOFT } from './forms-mammals';

// Both wings share one painting, the body does not: near the wings its two sides grow alike, so no seam shows.
const meet = (slant: number, wide: number) => `float z=abs(s.p.z); vec3 p=vec3(s.p.x+(s.part<.5?${slant}*s.p.z*smoothstep(${wide},.01,z):0.),s.p.y,z);`;

const { exp, hypot, max, min, atan2 } = Math;

export function manta(): Form {
  // Seen from above it is one kite: the back is a low lens that thins out into the wings, without a step.
  const body = trunk([[.0, .098, .012, .016, .0, 2.4], [.03, .142, .027, .031, .001, 2], [.08, .178, .041, .041, .003, 1.5], [.16, .216, .052, .047, .004, 1.14], [.27, .228, .055, .046, .004, 1.08], [.39, .196, .047, .038, .002, 1.08], [.5, .116, .033, .026, 0, 1.25], [.57, .048, .022, .018, -.001, 1.7], [.63, .019, .013, .012, -.003, 2], [.69, .0095, .009, .009, -.003, 2], [.73, .006, .006, .006, -.003, 2]]);
  const mouth = egg(.505, -.006, 0, .05, .013, .094);
  const field: Field = (x, y, z) => {
    let d = body(x, y, z);
    if (x > .38) {
      // The wide mouth, always a little open.
      d = carve(d, -mouth(x, y, z), .012);
      const q = hypot(x - .437, y - .006, z - .152); d -= .008 * exp(-((q / .02) ** 2));
    }
    // Five gill slits on each side of the chest.
    if (y < 0 && x > .1 && x < .36) for (let i = 0; i < 5; i++) d += .0036 * exp(-(((x - .33 + i * .038 + .5 * (z - .07) ** 2 * 8) / .0036) ** 2)) * (z > .03 && z < .115 - i * .008 ? 1 : 0);
    // The long muscle on each side of the spine.
    if (y > 0 && x < .3) d -= .0035 * exp(-(((z - .034) / .018) ** 2)) * exp(-(((x - .06) / .16) ** 2));
    // Beside the body the wing keeps its own roundness.
    return d > 0 ? d * 1.3 : d;
  };
  return {
    box: [-.23, .52, -.07, .08, .236], field, fine: 92,
    eye: { at: [.437, .005, .1555], r: .0092, look: [.2, .05, 1] }, iris: [.03, .025, .02],
    blades: [
      // Twice and a bit as wide as it is long, swept back to a point.
      { part: 2, flow: true, root: [.415, .002, .03], span: [0, 0, 1], long: .715, thick: .105, root2: .13, ribs: 54, edge: [[0, -.004, .475], [.1, .0, .478], [.2, .03, .452], [.32, .076, .408], [.46, .136, .374], [.6, .198, .358], [.74, .264, .362], [.86, .326, .38], [.94, .372, .4], [1, .408, .414]] },
      { part: 2, flow: true, root: [.452, -.004, .118], span: [1, -.13, -.16], chord: [0, -1, 0], long: .135, thick: .17, root2: .4, ribs: 14, edge: [[0, -.026, .03], [.4, -.022, .03], [.7, -.016, .028], [.88, -.008, .022], [1, .004, .009]] },
      // Two small claspers of skin where the wings end, and a fin no larger than a hand.
      { part: 2, flow: true, root: [-.045, -.004, .03], span: [-.8, 0, .5], long: .062, thick: .12, ribs: 8, edge: [[0, -.02, .045], [.5, -.016, .042], [.85, -.006, .034], [1, .008, .02]] },
      { part: 3, root: [-.105, .012, 0], span: [-.7, 1, 0], long: .034, thick: .12, ribs: 8, edge: [[0, -.02, .04], [.6, .0, .032], [1, .012, .024]] },
    ],
    more: tube => tube([[-.13, -.003, 0], [-.2, -.003, 0], [-.28, -.004, 0], [-.38, -.006, 0], [-.52, -.01, 0]], t => .0112 * (1 - .88 * t), 28, 7),
    skin: SOFT + `
void paint(Spot s,inout Coat o){
  ${meet(.9, .15)} float big=grain(p*vec3(5.,5.,5.)), mid=grain(p*20.), fine=soft(p*90.); bool top=s.part<.5&&s.p.x>.3?p.y>-.004:s.n.y>(s.part>.5?-.35:.0);
  vec3 night=mix(ink(25.,28.,33.),ink(52.,56.,62.),smoothstep(.32,.72,.65*big+.35*mid)), milk=ink(214.,214.,208.); vec3 c;
  if(top){
    // A pale cape lies over each shoulder, frayed at its hind edge. Between them stays a black T.
    float rag=grain(p*vec3(9.,3.,14.)+5.), x=s.p.x+.11*(rag-.5)+.03*(mid-.5), a=.350-.40*z; float mist=smoothstep(a+.022,a-.030,x)*smoothstep(a-.150+.16*z,a-.050,x)*smoothstep(.040,.105,z)*smoothstep(.44,.17,z);
    c=mix(night,ink(138.,144.,147.),mist*(.25+.62*smoothstep(.30,.68,rag))); c=mix(c,ink(84.,90.,97.),.34*smoothstep(.45,.75,z+.3*(big-.5)));
    // Brown from the sun, brushed by the water, with thin old scratches and a few pale flecks.
    c=mix(c,ink(62.,55.,50.),.45*smoothstep(.45,.72,soft(p*vec3(7.,1.,7.)+9.))); float brush=soft(vec3(p.x*8.+z*3.,1.,p.z*34.)); c*=.86+.28*brush;
    c=mix(c,ink(132.,137.,139.),.22*freckles(p*vec3(1.,.2,1.),58.,.12)*smoothstep(.35,.65,mid)+.24*scars(p,8.,.22,0.)+.20*scars(p,19.,.20,0.)); o.high+=.0005*brush;
  } else {
    float rim=smoothstep(.40,.70,z+.24*(big-.5)-.3*(p.x-.05)); c=mix(milk*(.86+.2*mid),ink(74.,78.,85.),rim*.85);
    // Spots on the belly are its name tag: every manta has its own.
    vec3 g=plates(p*vec3(17.,1.,17.)+vec3(0.,.5,0.),.95); float dot_=(1.-smoothstep(.10+.2*g.z,.18+.22*g.z,g.y))*step(.52,g.z)*smoothstep(.2,.06,z)*smoothstep(-.12,-.02,p.x)*smoothstep(.22,.12,p.x); c=mix(c,ink(40.,42.,49.),dot_*.8);
    float slit=0.; for(int i=0;i<5;i++) slit=max(slit,1.-smoothstep(.002,.007,abs(s.p.x-.33+float(i)*.038+4.*(z-.07)*(z-.07)))); c*=1.-.7*slit*smoothstep(.028,.038,z)*smoothstep(.115,.1,z)*step(s.part,.5);
  }
  if(s.part<.5) c=mix(c,ink(30.,28.,30.),1.-smoothstep(.95,1.12,length((s.p-vec3(.505,-.006,0.))/vec3(.053,.016,.1))));
  // The muscle of the wing runs out to its tip in long strands.
  float strand=s.part>1.5?.5+.5*sin(s.c*52.+3.*big+2.*s.t):.5; c*=.95+.09*strand*smoothstep(.1,.35,s.t);
  c*=.84+.22*mid+.12*fine; o.c=c; o.high+=.0005*fine+.0005*strand*smoothstep(.12,.4,s.t)*smoothstep(1.,.6,s.t); o.thin=s.part>1.5?.10*smoothstep(.72,1.,s.c)+.10*smoothstep(.8,1.,s.t):0.;
}` };
}

function disc(bat: boolean): Form {
  const body = trunk(bat
    ? [[0, .05, .022, .022, .01, 2.4], [.03, .082, .042, .036, .012, 2.3], [.08, .102, .062, .046, .012, 2], [.15, .13, .076, .05, .01, 1.6], [.25, .15, .074, .048, .006, 1.42], [.36, .13, .054, .038, .001, 1.4], [.46, .082, .034, .026, -.004, 1.5], [.54, .034, .018, .014, -.007, 1.8], [.6, .012, .01, .009, -.008, 2]]
    : [[0, .03, .012, .012, -.014, 2.4], [.025, .052, .02, .018, -.012, 2.4], [.05, .062, .036, .026, -.004, 2.2], [.09, .073, .054, .036, .002, 2], [.15, .098, .064, .042, .003, 1.65], [.23, .112, .06, .042, .001, 1.45], [.32, .094, .044, .034, -.002, 1.45], [.4, .056, .027, .023, -.004, 1.6], [.46, .022, .015, .013, -.005, 1.9], [.5, .009, .008, .008, -.006, 2]]);
  const ex = bat ? .44 : .44, ez = bat ? .092 : .062, ey = bat ? .024 : .008;
  const field: Field = (x, y, z) => {
    let d = body(x, y, z); const q = hypot(x - ex, y - ey, z - ez);
    d -= .009 * exp(-((q / .022) ** 2)); d += .012 * exp(-((hypot(x - ex + .034, y - ey - .004, z - ez) / .013) ** 2));
    if (y < 0 && x > .15 && x < .36) for (let i = 0; i < 5; i++) d += .003 * exp(-(((x - .3 + i * .026) / .0032) ** 2)) * (z > .03 && z < .07 ? 1 : 0);
    if (y < 0) d += .004 * exp(-(((x - .425) / .005) ** 2)) * (z < .035 ? 1 : 0);
    return d > 0 ? d * 2.4 : d;
  };
  const tail = bat ? -.07 : .02;
  return {
    box: [bat ? -.1 : -.01, .52, -.06, .1, .13], field, fine: 100, props: bat,
    eye: { at: [ex, ey, ez + .004], r: .0095, look: [.15, .1, 1] }, iris: bat ? [.2, .14, .05] : [.12, .1, .05],
    blades: [
      bat ? { part: 2, flow: true, root: [.4, .002, .03], span: [0, 0, 1], long: .57, thick: .1, root2: .05, ribs: 46, edge: [[0, -.004, .45], [.1, .0, .444], [.22, .024, .424], [.4, .068, .39], [.58, .118, .358], [.74, .172, .33], [.88, .226, .314], [.96, .264, .31], [1, .286, .3]] }
        : { part: 2, flow: true, root: [.392, .0, .025], span: [0, 0, 1], long: .5, thick: .1, root2: .05, ribs: 46, edge: [[0, -.002, .322], [.12, .006, .314], [.26, .036, .288], [.42, .076, .258], [.58, .116, .238], [.74, .16, .23], [.87, .198, .234], [.95, .224, .242], [1, .242, .248]] },
      { part: 2, flow: true, root: [bat ? -.02 : .06, -.006, .022], span: [-.75, 0, .66], long: bat ? .085 : .062, thick: .1, ribs: 10, edge: [[0, -.02, .05], [.5, -.02, .05], [.85, -.01, .042], [1, .008, .026]] },
      { part: 3, root: [bat ? -.05 : .062, .008, 0], span: [-.6, 1, 0], long: .026, thick: .12, ribs: 8, edge: [[0, -.012, .034], [.6, 0, .028], [1, .008, .02]] },
    ],
    more: tube => tube(Array.from({ length: 12 }, (_, i) => { const t = i / 11; return [tail - (.5 + tail) * t, -.007 - .02 * t * t, 0]; }), t => (bat ? .0085 : .0075) * (1 - .84 * t), 28, 7),
    skin: `
void paint(Spot s,inout Coat o){
  ${meet(.45, .09)} float big=grain(p*6.), mid=grain(p*24.), fine=grain(p*95.); bool top=s.part<.5&&s.p.x>.3?p.y>${bat ? '.004' : '-.012'}:s.n.y>(s.part>.5?-.35:.0); vec3 milk=ink(216.,214.,202.), c;
  if(top){
    c=${bat ? 'mix(ink(46.,40.,37.),ink(86.,73.,62.),smoothstep(.34,.72,.7*big+.3*mid)); c=mix(c,ink(110.,95.,79.),.28*smoothstep(.55,.8,grain(p*13.+4.)))' : 'mix(ink(32.,35.,40.),ink(64.,66.,70.),smoothstep(.34,.72,.7*big+.3*mid)); c=mix(c,ink(76.,69.,60.),.45*smoothstep(.5,.74,grain(p*vec3(9.,1.,9.)+4.)))'};
    ${bat ? '' : `// White spots on every wing, small ones at the front, rings toward the tail.
    vec3 g=plates(vec3(p.x*40.,.5,p.z*38.)+.35*vec3(vnoise(p*30.),0.,vnoise(p*30.+7.)),.80); float r=.09+.15*fract(g.z*5.)+.05*smoothstep(.3,.1,p.x), ring=smoothstep(.26,.10,s.p.x+.1*(mid-.5)); float dot_=1.-smoothstep(r,r+.13,g.y+.10*(mid-.5)); dot_*=1.-.85*ring*step(.45,g.z)*(1.-smoothstep(r*.35,r*.72,g.y)); c=mix(c,ink(172.,178.,174.)*(.70+.4*mid),dot_*(.38+.40*g.z)*step(.10,g.z)*smoothstep(.47,.42,s.p.x));`}
  } else { c=milk*(.86+.2*mid); c=mix(c,ink(104.,100.,98.),smoothstep(.36,.62,z+.2*(big-.5))*.6); float slit=0.; for(int i=0;i<5;i++) slit=max(slit,1.-smoothstep(.002,.006,abs(s.p.x-.3+float(i)*.026))); c*=1.-.6*slit*smoothstep(.028,.036,z)*smoothstep(.072,.062,z)*step(s.part,.5); }
  // Muscle fibres fan out through the wing.
  float fan_=s.part>1.5?.5+.5*sin(s.c*54.+3.*big+2.*s.t):.5; c*=.95+.08*fan_*smoothstep(.1,.4,s.t); if(top){ c=mix(c,ink(136.,139.,138.),.20*scars(p,11.,.22,0.)); c*=.88+.22*grain(vec3(p.x*9.+z*3.,1.,p.z*32.)); }
  c*=.84+.22*mid+.12*fine; o.c=c; o.high=.0005*fine+.0004*fan_*smoothstep(.1,.4,s.t)*smoothstep(1.,.6,s.t); o.thin=s.part>1.5?.12*smoothstep(.72,1.,s.c):0.;
}` };
}
export const eagleRay = () => disc(false);
export const batRay = () => disc(true);

export function whaleShark(): Form {
  const body = trunk([[0, .066, .014, .018, -.008, 2.8], [.008, .088, .024, .03, -.008, 2.8], [.03, .1, .038, .044, -.007, 2.7], [.07, .108, .054, .06, -.003, 2.5], [.13, .113, .072, .076, 0, 2.3], [.2, .112, .086, .086, .001, 2.15], [.3, .106, .096, .09, .001, 2.05], [.42, .092, .09, .08, .001, 2], [.55, .073, .074, .064, 0, 2], [.67, .052, .056, .048, 0, 2], [.78, .035, .038, .034, 0, 2], [.88, .024, .024, .022, .001, 2], [.95, .015, .018, .016, .002, 2], [1, .008, .012, .01, .004, 2]]);
  const field: Field = (x, y, z) => {
    let d = body(x, y, z);
    const a = atan2(y, z + .0001), on = min(1, max(0, (.34 - x) * 6)) * min(1, max(0, (x + .46) * 6));
    // Three long keels down each side, one along the back.
    for (const [l, s] of [[.12, 1], [.52, .9], [.95, .8]]) d -= .0052 * s * exp(-(((a - l) / .055) ** 2)) * on * (hypot(y, z) > .01 ? 1 : 0);
    d -= .005 * exp(-((z / .008) ** 2)) * (y > 0 ? 1 : 0) * on;
    if (x > .44) d += .012 * exp(-(((y + .011 - .02 * (z / .1) ** 2) / .0062) ** 2)) * min(1, (x - .44) * 30);
    if (x > .19 && x < .33) for (let i = 0; i < 5; i++) d += .0055 * exp(-(((x - .3 + i * .021 - .06 * y) / .0036) ** 2)) * (y > -.05 && y < .045 && z > .03 ? 1 : 0);
    d -= .005 * exp(-((hypot(x - .447, y + .006, z - .104) / .012) ** 2));
    return d;
  };
  return {
    box: [-.51, .51, -.1, .11, .125], field, fine: 112,
    eye: { at: [.447, -.006, .1035], r: .0058, look: [.2, 0, 1] }, iris: [.06, .07, .07],
    blades: [
      { part: 3, root: [.02, .08, 0], span: [-.62, 1, 0], long: .125, thick: .1, root2: .5, ribs: 22, edge: [[0, -.025, .125], [.3, -.004, .098], [.6, .01, .082], [.85, .024, .076], [1, .04, .07]] },
      { part: 3, root: [-.245, .044, 0], span: [-.62, 1, 0], long: .05, thick: .1, ribs: 10, edge: [[0, -.015, .06], [.5, .002, .046], [1, .018, .036]] },
      { part: 3, root: [-.27, -.036, 0], span: [-.7, -1, 0], long: .04, thick: .1, ribs: 10, edge: [[0, -.012, .05], [.5, .002, .038], [1, .014, .028]] },
      { part: 2, root: [.235, -.05, .086], span: [-.5, -.3, .8], long: .23, thick: .1, curl: -.04, root2: .45, ribs: 26, edge: [[0, -.012, .1], [.2, -.012, .098], [.5, .006, .092], [.8, .034, .088], [.95, .056, .086], [1, .07, .08]] },
      { part: 2, root: [-.13, -.05, .032], span: [-.6, -.5, .6], long: .075, thick: .1, ribs: 12, edge: [[0, -.01, .055], [.5, -.004, .046], [.9, .01, .036], [1, .02, .03]] },
      { part: 1, root: [-.455, .006, 0], span: [-.62, 1, 0], long: .27, thick: .07, root2: .4, ribs: 28, edge: [[0, -.022, .06], [.12, -.012, .082], [.35, -.006, .084], [.65, .006, .074], [.88, .02, .062], [1, .036, .05]] },
      { part: 1, root: [-.455, -.004, 0], span: [-.45, -1, 0], long: .155, thick: .08, root2: .4, ribs: 18, edge: [[0, -.02, .06], [.3, -.008, .066], [.7, .008, .058], [1, .026, .036]] },
    ],
    skin: `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float up=s.n.y, big=grain(p*vec3(7.,10.,10.)), mid=grain(p*30.), fine=grain(p*vec3(110.,150.,150.)); float a=atan(p.y+.03,abs(p.z)+.0001);
  float belly=smoothstep(-.35,-.75,a+.18*(big-.5)); vec3 slate=mix(ink(44.,60.,73.),ink(70.,89.,101.),smoothstep(.36,.7,big)), pale=ink(204.,212.,212.);
  vec3 c=mix(slate,pale,s.part<.5?belly:0.);
  // Rows of pale spots between faint bars, small and close on the head, larger and wider on the back: a sky full of stars.
  float head=step(.26,p.x)*(1.-step(.5,s.part)); float hind=min(0.,p.x+.1); vec2 q=s.part>.5?p.xy*46.:vec2(p.x*mix(30.,52.,head)-34.*hind*hind,a*mix(3.8,6.4,head)); q+=.26*vec2(vnoise(p*16.)-.5,vnoise(p*16.+8.)-.5); q.y+=.5*step(.5,fract(floor(q.x)*.5));
  vec2 i=floor(q), f=fract(q)-.5; vec3 h=hash3(vec3(i,3.)), h2=hash3(vec3(i,8.)); f+=.30*(h.xy-.5); f*=mix(vec2(1.),vec2(.90,1.14),h2.x);
  float size=.12+.10*h.z+.03*h2.y, spot=(1.-smoothstep(size-.03,size+.12,length(f)+.12*(mid-.5)))*(.40+.36*h2.z)*step(.08,h2.y), wave=fract(q.x+.5+.06*sin(q.y*3.)+.10*(mid-.5))-.5, bar=(1.-smoothstep(.03,.17,abs(wave)))*(.25+.75*smoothstep(.3,.7,vnoise(p*vec3(20.,34.,34.)+6.)));
  float show=(1.-belly)*(s.part>.5?.42*smoothstep(.75,.25,s.t):1.); if(head<.5&&s.part<.5) c=mix(c,ink(132.,148.,155.),bar*.36*show*smoothstep(-.42,-.2,p.x)); c=mix(c,ink(162.,174.,172.),spot*show);
  // The back is darkest along its ridge, brushed by plankton and old scratches.
  c*=1.-.24*smoothstep(.9,1.5,a)*(1.-belly); c=mix(c,ink(110.,112.,98.),.22*smoothstep(.45,.75,grain(p*vec3(5.,14.,14.)+3.))*(1.-belly)); c=mix(c,ink(150.,162.,167.),.24*scars(p,9.,.20,1.-step(.5,s.part))*(1.-belly)); if(s.part>.5) c*=.66+.22*smoothstep(1.,.6,s.c);
  if(s.part<.5&&p.x>.19&&p.x<.33&&abs(p.y)<.045){ float slit=0.; for(int k=0;k<5;k++) slit=max(slit,1.-smoothstep(.0014,.0045,abs(p.x-.3+float(k)*.021-.06*p.y))); c*=1.-.6*slit; }
  if(p.x>.45) c*=1.-.65*(1.-smoothstep(.002,.01,abs(p.y+.011-2.*p.z*p.z)));
  float hide=ridge(vec3(p.x*52.,p.y*34.,p.z*34.)+2.*big); c*=.82+.20*mid+.12*fine+.08*hide; o.c=c; o.high=.0004*fine+.0004*hide+.0003*spot;
}` };
}
