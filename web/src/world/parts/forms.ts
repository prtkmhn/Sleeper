import { BIRD_FORMS } from './forms-birds';
// The animals themselves: how each one is built and how its skin is painted.
import { PROPS } from './props';
import { type Blade, type Field, type Form, carve, egg, limb, melt, trunk } from './sculpt';
import type { V3 } from '../math';
import { angler, FISHES, shoalFish } from './forms-fish';
import { manta, eagleRay, batRay, whaleShark } from './forms-rays';
import { WILD } from './forms-wild';
import { orca, beluga, narwhal, seal, seaLion, seaOtter, dolphin, humpback, blueWhale, spermWhale } from './forms-mammals';

const { sin, cos, exp, max, min, hypot } = Math;
/** A soft bump: 1 in the middle, nothing beyond its edge. */
const near = (x: number, y: number, z: number, cx: number, cy: number, cz: number, r: number) => exp(-((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / (r * r));

function turtle(): Form {
  // The shell is two shallow bowls that meet in a thin rim, heart shaped from above.
  const wide = (x: number) => { const t = (x + .425) / .695; return t <= 0 || t >= 1 ? 0 : .292 * (t ** .62) * ((1 - t) ** .36) * 1.62; };
  const shell: Field = (x, y, z) => {
    const w = max(.004, wide(x)), t = (x + .425) / .695, r = z / w, out = t <= 0 ? -t * .7 : t >= 1 ? (t - 1) * .7 : -1;
    const rise = max(0, t) ** .5 * max(0, 1 - t) ** .42 * 1.56, k = 1 - r * r;
    // A low keel along the back, and shields that swell a little between their seams.
    const keel = .007 * exp(-((z / .022) ** 2)) * (.6 + .4 * cos(x * 46)) * rise;
    const top = .012 + .148 * rise * (k > 0 ? k ** .8 : k) + keel, low = -.012 - .062 * rise * (k > 0 ? min(1, k * 1.7) ** .7 : k);
    const d = carve(y - top, low - y, .012) * .62;
    return max(d, out, (z - w) * .5);
  };
  const flesh = [
    trunk([[0, .012, .02, .013, .012], [.02, .026, .034, .022, .013], [.05, .038, .043, .03, .018], [.09, .049, .044, .036, .022], [.13, .048, .036, .036, .02], [.17, .047, .034, .038, .012], [.24, .066, .038, .042, -.002], [.34, .1, .03, .04, -.01], [.5, .05, .02, .02, -.02]]),
    egg(.19, -.012, .135, .07, .042, .085, .3), egg(-.285, -.016, .135, .075, .036, .075, -.2),
    limb([-.36, -.016, 0], [-.468, -.022, 0], .026, .005, .8),
    // Heavy cheeks and the ridge over the eye.
    egg(.405, .016, .03, .034, .022, .022), egg(.436, .05, .026, .026, .009, .013, -.25),
  ];
  const field: Field = (x, y, z) => {
    let d = flesh[0](x, y, z);
    for (let i = 1; i < 4; i++) d = melt(d, flesh[i](x, y, z), .035);
    d = melt(melt(d, flesh[4](x, y, z), .02), flesh[5](x, y, z), .012);
    if (x > .3) {
      // Eye socket, nostril, and the hard line of the beak.
      d = carve(d, -(hypot(x - .436, y - .034, z - .046) - .0135), .008);
      const mouth = y - (.004 + .1 * (.5 - x) - .5 * max(0, x - .47));
      d += .0045 * exp(-((mouth / .0035) ** 2)) * (x > .405 ? 1 : exp(-(((x - .405) / .012) ** 2)));
      d += .003 * near(x, y, z, .493, .026, .007, .004);
    }
    // Loose folds of the neck.
    if (x > .17 && x < .37) d += .0028 * sin(x * 210 + z * 40 + y * 30) * exp(-(((x - .265) / .05) ** 2));
    return melt(d, shell(x, y, z), .008);
  };
  return {
    box: [-.48, .51, -.1, .185, .315], field, fine: 104,
    eye: { at: [.436, .034, .0385], r: .0142, look: [.35, .12, 1] }, iris: [.075, .045, .016],
    blades: [
      { part: 2, root: [.235, -.012, .15], span: [-.4, -.26, .86], long: .5, thick: .085, curl: -.05, root2: .32, ribs: 34, edge: [[0, -.02, .125], [.14, -.045, .12], [.3, -.055, .122], [.45, -.042, .134], [.62, -.006, .15], [.8, .055, .17], [.93, .115, .182], [1, .16, .18]] },
      { part: 2, root: [-.25, -.02, .15], span: [-.78, -.1, .55], long: .215, thick: .075, root2: .3, ribs: 18, edge: [[0, -.01, .075], [.25, -.02, .083], [.5, -.024, .098], [.75, -.014, .105], [.92, .012, .096], [1, .04, .07]] },
    ],
    skin: `
const vec3 cream=vec3(.42,.385,.27);
void paint(Spot s,inout Coat o){
  vec3 p=s.p; float up=s.n.y;
  float r0=(p.x+.425)/.695, w=.292*pow(max(r0,0.),.62)*pow(max(1.-r0,0.),.36)*1.62;
  bool shell=s.part<.5 && p.x>-.43 && p.x<.272 && abs(p.z)<=w+.012 && (p.y>.004 && (p.x<.18 || p.y>.036 || abs(p.z)>.085));
  float dust=grain(p*21.), fine=grain(p*95.);
  if(shell){
    // Shields down the middle, a row at each side, small ones round the rim.
    float x=(p.x+.0775)/.3475, z=abs(p.z)/max(w,.02), row=2.5*(x+1.);
    float mid=(.115+.03*abs(fract(row)-.5)*2.-.03*x*x)/max(w,.05);
    bool rim=z>.86;
    float band=rim?(x+1.)*5.6:z<mid?row:2.*(x+1.)+.42-.12*z;
    float seam=min(abs(z-mid)*w,.68*abs(fract(band+.5)-.5)*(z<mid?.139:.17));
    seam=rim?min(abs(fract(band)-.5)*.062,abs(z-.86)*w):min(seam,abs(z-.86)*w);
    float cell=rim?floor(band):floor(band+.5)*7.+(z<mid?0.:sign(p.z)*31.);
    vec2 q=vec2(fract(rim?band:band+.5)-.5,(rim?z-.93:z<mid?p.z/.13:(z-(mid+.86)*.5)*1.6));
    // Honey and dark brown rays burst from the oldest corner of every shield.
    vec2 ray=q+vec2(.62,z<mid?0.:-.3); float a=atan(ray.y,ray.x), len=length(ray);
    float burst=vnoise(vec3(a*8.,len*1.6,cell*3.1))*.34+vnoise(vec3(a*21.,len*2.4,cell*1.7+9.))*.30+.36*grain(p*vec3(26.,18.,34.)+cell);
    float streak=vnoise(vec3(a*34.,len*2.2,cell*2.3+4.)), honey=smoothstep(.30,.72,burst*.72+.22*streak+.10*dust);
    vec3 c=mix(ink(50.,40.,27.),ink(112.,86.,50.),honey);
    c=mix(c,ink(148.,116.,68.),smoothstep(.50,.80,burst*.6+.4*streak)*honey*.45);
    c=mix(c,ink(58.,46.,30.),.5*smoothstep(.34,.1,len)); c*=.66+.6*dust;
    // Old shells wear a green dust of algae, thickest toward the tail.
    float algae=smoothstep(.50,.74,grain(p*9.+7.)+.20*(.12-p.x));
    c=mix(c,ink(84.,86.,50.)*(.45+.95*fine),.55*algae);
    // The seams are soft and pale, with worn, lighter edges beside them.
    float edge=seam+.0016*(dust-.5), groove=1.-smoothstep(.0002,.0022,edge), soft=1.-smoothstep(.0012,.0062,edge), worn=smoothstep(.016,.004,seam)*smoothstep(.35,.7,dust);
    c=mix(c,ink(154.,128.,86.)*(.55+.7*dust),.42*worn+.34*soft); c=mix(c,ink(70.,54.,36.),.55*groove);
    float grow=sin((seam*340.)+3.*dust)*smoothstep(.004,.012,seam);
    // A few barnacles ride along.
    vec3 b=plates(p*31.+2.,.9); float barn=step(.955,b.z)*step(.08,z), cone=barn*(1.-smoothstep(.24,.34,b.y)), hole=barn*(1.-smoothstep(.06,.12,b.y));
    float scratch=smoothstep(.72,.9,ridge(vec3(p.x*26.,p.y*60.,p.z*130.)));
    c+=ink(140.,118.,82.)*.30*scratch*smoothstep(.5,.75,dust);
    c=mix(c,ink(158.,146.,120.)*(.55+.6*fine),cone*.75); c=mix(c,ink(50.,44.,36.),hole);
    o.c=c; o.high=-.0016*soft-.0008*groove+.00026*grow+.0012*dust+.0005*streak-.0005*scratch+.0010*algae*fine+.0042*cone-.003*hole;
    return;
  }
  // Skin: dark plates with cream cracks, fading to a pale underside.
  float blade=step(1.5,s.part);
  float under=smoothstep(.1,-.62,up);
  vec3 g=plates(p*(blade>.5?vec3(30.,22.,30.):vec3(p.x>.33?46.:34.))+.35*dust,.72);
  float crack=1.-smoothstep(.006,.062,g.x);
  vec3 dark=mix(ink(56.,46.,32.),ink(108.,86.,54.),g.z)*(.62+.42*fine+.30*dust); dark*=.82+.5*smoothstep(.30,.02,g.x);
  float edge=blade*(1.-smoothstep(.02,.2,s.c));
  // The front of a flipper carries a row of large scales, the blade behind it much smaller ones.
  if(blade>.5){ vec3 f=plates(p*vec3(62.,40.,62.),.8); float big=1.-smoothstep(.22,.42,s.c); g.x=mix(f.x,g.x,big); crack=mix((1.-smoothstep(.008,.085,f.x))*.8,crack,big); }
  vec3 c=mix(dark,mix(cream*(.72+.4*dust),ink(132.,116.,82.),.62*smoothstep(-.35,.25,up)),crack*.68);
  vec3 pale=cream*(1.06+.3*(dust-.5))*mix(vec3(1.),vec3(.9,.93,.95),fine);
  c=mix(c,mix(pale,dark*1.6,.12+.25*smoothstep(.5,.8,g.z)*blade),under*(blade>.5?.8:.92));
  float neck=smoothstep(.36,.27,p.x)*(1.-blade)*step(0.,p.x);
  c=mix(c,mix(ink(112.,100.,72.),pale,under)*(.7+.5*fine),neck*.75);
  // Plastron: broad pale plates.
  if(s.part<.5 && under>.5 && p.x<.2){ float j=min(abs(fract((p.x+.03)*6.6)-.5)/6.6,abs(p.z)); float l=1.-smoothstep(.0008,.004,j); c*=1.-.4*l; o.high-=.002*l; }
  // The horn of the beak.
  float beak=smoothstep(.462,.478,p.x)*(1.-smoothstep(.03,.042,p.y));
  c=mix(c,ink(120.,98.,62.)*(.7+.5*grain(p*vec3(60.,200.,200.))),beak);
  o.c=c; o.high+=(-.0021*crack+.0010*(1.-smoothstep(.0,.35,g.x))*0.+.0007*fine)*(1.-beak)*(1.-.6*under)+.0012*sin(p.x*300.)*neck*.4;
  o.thin=blade*smoothstep(.8,1.,s.c)*.25;
}` };
}

const makers: Record<string, () => Form> = { turtle, seal, seaLion, seaOtter: () => seaOtter(), divingOtter: () => seaOtter(true), dolphin, humpback: () => humpback(), babyHumpback: () => humpback(true), blueWhale, spermWhale, manta, eagleRay, batRay, whaleShark, orca, beluga, narwhal, angler, ...FISHES, ...PROPS, ...BIRD_FORMS, ...WILD };
const made = new Map<string, Form>();
export function formOf(id: string): Form | undefined {
  let f = made.get(id);
  if (!f && (f = makers[id]?.() ?? shoalFish(id))) made.set(id, f);
  return f;
}
export type { Blade, V3 };
