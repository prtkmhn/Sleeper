// Rays and the whale shark.
import { type Field, type Form, carve, egg, trunk } from './sculpt';

const { exp, hypot, max, min, atan2 } = Math;

export function manta(): Form {
  const body = trunk([[.0, .1, .012, .016, .0, 2.6], [.03, .138, .028, .032, .002, 2.5], [.09, .158, .044, .042, .004, 2.3], [.18, .165, .056, .046, .006, 2.1], [.3, .15, .056, .044, .006, 2], [.42, .115, .044, .036, .003, 2], [.53, .07, .03, .026, 0, 2], [.62, .032, .018, .016, -.001, 2], [.68, .012, .01, .009, -.002, 2]]);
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
    return d;
  };
  return {
    box: [-.2, .52, -.07, .085, .19], field, fine: 92,
    eye: { at: [.437, .005, .1555], r: .0098, look: [.2, .05, 1] }, iris: [.03, .025, .02],
    blades: [
      { part: 2, flow: true, root: [.415, .003, .035], span: [0, 0, 1], long: .865, thick: .062, root2: .16, ribs: 54, edge: [[0, .0, .57], [.08, .0, .51], [.18, .045, .45], [.3, .09, .4], [.45, .148, .354], [.6, .208, .336], [.75, .27, .342], [.88, .326, .362], [.96, .362, .378], [1, .385, .392]] },
      { part: 2, flow: true, root: [.452, -.004, .118], span: [1, -.13, -.16], chord: [0, -1, 0], long: .135, thick: .17, root2: .4, ribs: 14, edge: [[0, -.026, .03], [.4, -.022, .03], [.7, -.016, .028], [.88, -.008, .022], [1, .004, .009]] },
      { part: 3, root: [-.085, .02, 0], span: [-.7, 1, 0], long: .04, thick: .12, ribs: 8, edge: [[0, -.02, .05], [.6, .0, .04], [1, .012, .03]] },
    ],
    more: tube => tube([[-.17, -.002, 0], [-.27, -.003, 0], [-.38, -.004, 0], [-.5, -.006, 0]], t => .0095 * (1 - .82 * t), 28, 7),
    skin: `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float z=abs(p.z), big=grain(p*vec3(5.,5.,5.)), mid=grain(p*22.), fine=grain(p*90.); bool top=s.part<.5&&p.x>.3?p.y>-.004:s.n.y>.0;
  vec3 night=mix(ink(22.,25.,32.),ink(44.,49.,58.),smoothstep(.35,.7,big)), milk=ink(218.,217.,210.); vec3 c;
  if(top){
    // Two pale wings of mist on the shoulders, a black T between them.
    float x=p.x-.02*(mid-.5), a=.32-.35*z+.08*(big-.5); float mist=smoothstep(a+.045,a+.01,x)*smoothstep(a-.2+.2*z,a-.02,x)*smoothstep(.035,.09,z)*smoothstep(.62,.3,z);
    c=mix(night,milk,mist*(.6+.35*mid)); c=mix(c,ink(90.,96.,104.),.3*smoothstep(.72,.9,z)); c=mix(c,milk*.7,.25*smoothstep(.62,.8,ridge(p*vec3(9.,1.,9.)))*mist);
  } else {
    float rim=smoothstep(.52,.86,z+.24*(big-.5)-.3*(p.x-.05)); c=mix(milk*(.86+.2*mid),ink(70.,74.,82.),rim*.85);
    // Spots on the belly are its name tag: every manta has its own.
    vec3 g=plates(p*vec3(17.,1.,17.)+vec3(0.,.5,0.),.95); float dot_=(1.-smoothstep(.12+.2*g.z,.18+.22*g.z,g.y))*step(.52,g.z)*smoothstep(.2,.06,z)*smoothstep(-.12,-.02,p.x)*smoothstep(.22,.12,p.x); c=mix(c,ink(34.,36.,44.),dot_*.85);
    float slit=0.; for(int i=0;i<5;i++) slit=max(slit,1.-smoothstep(.002,.007,abs(p.x-.33+float(i)*.038+4.*(z-.07)*(z-.07)))); c*=1.-.7*slit*smoothstep(.028,.038,z)*smoothstep(.115,.1,z)*step(s.part,.5);
  }
  if(s.part<.5) c=mix(c,ink(30.,28.,30.),1.-smoothstep(.95,1.12,length((p-vec3(.505,-.006,0.))/vec3(.053,.016,.1))));
  c*=.86+.16*mid+.14*fine; o.c=c; o.high=.0006*fine;
}` };
}

function disc(bat: boolean): Form {
  const body = trunk(bat
    ? [[0, .05, .022, .022, .01, 2.4], [.03, .082, .042, .036, .012, 2.3], [.08, .1, .062, .046, .012, 2.1], [.15, .108, .076, .05, .01, 2], [.25, .11, .074, .048, .006, 2], [.36, .092, .054, .038, .001, 2], [.46, .058, .034, .026, -.004, 2], [.54, .024, .018, .014, -.007, 2], [.58, .011, .01, .009, -.008, 2]]
    : [[0, .03, .012, .012, -.014, 2.4], [.025, .052, .02, .018, -.012, 2.4], [.05, .062, .036, .026, -.004, 2.2], [.09, .07, .054, .036, .002, 2.1], [.15, .082, .064, .042, .003, 2], [.23, .084, .062, .042, .001, 2], [.32, .068, .044, .034, -.002, 2], [.4, .04, .026, .022, -.004, 2], [.46, .016, .014, .012, -.005, 2], [.49, .009, .008, .008, -.006, 2]]);
  const ex = bat ? .44 : .44, ez = bat ? .092 : .062, ey = bat ? .024 : .008;
  const field: Field = (x, y, z) => {
    let d = body(x, y, z); const q = hypot(x - ex, y - ey, z - ez);
    d -= .009 * exp(-((q / .022) ** 2)); d += .012 * exp(-((hypot(x - ex + .034, y - ey - .004, z - ez) / .013) ** 2));
    if (y < 0 && x > .15 && x < .36) for (let i = 0; i < 5; i++) d += .003 * exp(-(((x - .3 + i * .026) / .0032) ** 2)) * (z > .03 && z < .07 ? 1 : 0);
    if (y < 0) d += .004 * exp(-(((x - .425) / .005) ** 2)) * (z < .035 ? 1 : 0);
    return d;
  };
  const tail = bat ? -.07 : .02;
  return {
    box: [bat ? -.1 : -.01, .52, -.06, .1, .13], field, fine: 100, props: bat,
    eye: { at: [ex, ey, ez + .004], r: .0095, look: [.15, .1, 1] }, iris: bat ? [.2, .14, .05] : [.12, .1, .05],
    blades: [
      bat ? { part: 2, flow: true, root: [.4, .002, .03], span: [0, 0, 1], long: .79, thick: .085, root2: .2, ribs: 46, edge: [[0, .0, .49], [.1, .004, .425], [.22, .036, .395], [.4, .082, .37], [.58, .134, .346], [.74, .19, .326], [.88, .242, .312], [.96, .276, .306], [1, .294, .3]] }
        : { part: 2, flow: true, root: [.392, .0, .025], span: [0, 0, 1], long: .605, thick: .085, root2: .22, ribs: 46, edge: [[0, .0, .355], [.12, .012, .304], [.28, .05, .268], [.45, .084, .24], [.62, .12, .226], [.78, .156, .224], [.9, .186, .226], [.97, .206, .226], [1, .216, .221]] },
      { part: 2, flow: true, root: [bat ? -.02 : .06, -.006, .022], span: [-.75, 0, .66], long: bat ? .085 : .062, thick: .1, ribs: 10, edge: [[0, -.02, .05], [.5, -.02, .05], [.85, -.01, .042], [1, .008, .026]] },
      { part: 3, root: [bat ? -.05 : .062, .008, 0], span: [-.6, 1, 0], long: .026, thick: .12, ribs: 8, edge: [[0, -.012, .034], [.6, 0, .028], [1, .008, .02]] },
    ],
    more: tube => tube(Array.from({ length: 12 }, (_, i) => { const t = i / 11; return [tail - (.5 + tail) * t, -.007 - .02 * t * t, 0]; }), t => (bat ? .0085 : .0075) * (1 - .84 * t), 28, 7),
    skin: `
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float z=abs(p.z), big=grain(p*6.), mid=grain(p*24.), fine=grain(p*95.); bool top=s.part<.5&&p.x>.3?p.y>${bat ? '.004' : '-.012'}:s.n.y>.0; vec3 milk=ink(216.,214.,202.), c;
  if(top){
    c=${bat ? 'mix(ink(48.,38.,34.),ink(88.,70.,56.),smoothstep(.34,.72,big)); c=mix(c,ink(118.,98.,78.),.35*smoothstep(.62,.8,grain(p*13.+4.)))' : 'mix(ink(32.,36.,50.),ink(54.,60.,78.),smoothstep(.34,.72,big))'};
    ${bat ? '' : `// White spots on every wing, small ones at the front, rings toward the tail.
    vec3 g=plates(vec3(p.x*21.,.5,p.z*21.),.62); float r=.17+.12*g.z, ring=smoothstep(.3,.08,p.x); float dot_=1.-smoothstep(r,r+.06,g.y); dot_*=1.-ring*step(.35,g.z)*(1.-smoothstep(r*.45,r*.6,g.y)); c=mix(c,milk,dot_*.92*step(.08,g.z)*smoothstep(.47,.42,p.x));`}
  } else { c=milk*(.86+.2*mid); c=mix(c,ink(104.,100.,98.),smoothstep(.36,.62,z+.2*(big-.5))*.6); float slit=0.; for(int i=0;i<5;i++) slit=max(slit,1.-smoothstep(.002,.006,abs(p.x-.3+float(i)*.026))); c*=1.-.6*slit*smoothstep(.028,.036,z)*smoothstep(.072,.062,z)*step(s.part,.5); }
  // Muscle fibres fan out through the wing.
  float fan_=s.part>1.5?.5+.5*sin(s.c*70.+2.*big):0.; c*=.95+.08*fan_;
  c*=.84+.18*mid+.14*fine; o.c=c; o.high=.0005*fine+.0006*fan_*smoothstep(.1,.4,s.t); o.thin=s.part>1.5?.12*smoothstep(.75,1.,s.c):0.;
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
  float belly=smoothstep(-.35,-.75,a+.18*(big-.5)); vec3 slate=mix(ink(46.,70.,88.),ink(74.,100.,116.),smoothstep(.36,.7,big)), pale=ink(204.,212.,212.);
  vec3 c=mix(slate,pale,s.part<.5?belly:0.);
  // Rows of pale spots between faint bars, tight on the head and wide on the back: a sky full of stars.
  vec2 q=s.part>.5?p.xy*24.:vec2(p.x*(p.x>.26?40.:21.),a*(p.x>.26?9.:5.4)); vec2 i=floor(q), f=fract(q)-.5; vec3 h=hash3(vec3(i,3.)); f+=.32*(h.xy-.5); if(s.part>.5||p.x>.26) f*=1.1;
  float spot=1.-smoothstep(.17+.08*h.z,.24+.09*h.z,length(f)); float bar=1.-smoothstep(.04,.11,abs(fract(q.x+.5)-.5-.03*sin(q.y*4.)));
  float show=(1.-belly)*(s.part>.5?.75*smoothstep(1.,.7,s.t):1.); if(p.x<.26&&s.part<.5) c=mix(c,pale*.8,bar*.42*show*smoothstep(-.42,-.2,p.x)); c=mix(c,ink(214.,224.,220.),spot*.88*show);
  if(s.part<.5&&p.x>.19&&p.x<.33&&abs(p.y)<.045){ float slit=0.; for(int k=0;k<5;k++) slit=max(slit,1.-smoothstep(.0014,.0045,abs(p.x-.3+float(k)*.021-.06*p.y))); c*=1.-.6*slit; }
  if(p.x>.45) c*=1.-.65*(1.-smoothstep(.002,.01,abs(p.y+.011-2.*p.z*p.z)));
  c*=.84+.16*mid+.16*fine; o.c=c; o.high=.0005*fine;
}` };
}
