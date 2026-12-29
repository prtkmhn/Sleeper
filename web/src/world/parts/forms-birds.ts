import { egg, limb, melt, type Blade, type Form } from './sculpt';

type Solid = (x: number, y: number, z: number) => number;

// Lengths in the local frame of the body. Wing length is measured from
// the shoulder to the outermost primary. Tail fork is a fraction of tail.
interface Bird {
  span: number; chord: number; sweep: number; hand: number;
  neck: number; bill: number; tail: number; fork: number;
  back: string; chest: string; cap: string; beak: string;
}
const pearl = '226,223,208', cream = '246,236,205', soot = '34,38,48', silver = '139,156,169';
const gold = '224,154,60', rust = '150,72,43', slate = '59,81,98', brown = '103,77,60';
function bird(span: number, chord: number, sweep: number, hand: number,
  neck: number, bill: number, tail: number, fork: number,
  back: string, chest: string, cap: string, beak: string): Bird {
  return { span, chord, sweep, hand, neck, bill, tail, fork, back, chest, cap, beak };
}
export const BIRDS: Record<string, Bird> = {
  albatross: bird(1.41,.253,.18,.09, .115,.166,.204,.06, silver,cream,pearl,gold),
  swan:      bird(.97,.34,.23,.14, .53,.131,.15,0, pearl,cream,pearl,'213,99,40'),
  goose:     bird(.91,.288,.32,.16, .33,.113,.197,.04, brown,pearl,soot,soot),
  crane:     bird(.86,.31,.19,.21, .46,.207,.18,0, silver,pearl,'164,49,35',slate),
  tern:      bird(1.06,.18,.30,.007, .072,.175,.39,.68, silver,cream,soot,rust),
  starling:  bird(.73,.26,.36,.022, .054,.101,.138,.04, '47,58,85','55,79,77',soot,gold),
  swallow:   bird(.87,.166,.46,.01, .032,.058,.54,.79, '35,51,83',pearl,rust,soot),
  kite:      bird(1.16,.29,.33,.17, .066,.09,.426,.39, rust,'171,99,53',silver,gold),
  pelican:   bird(1.18,.39,.116,.11, .094,.391,.16,0, pearl,cream,cream,gold),
  eagle:     bird(1.14,.442,.067,.256, .097,.124,.298,.018, '65,48,41',brown,cream,gold),
  owl:       bird(.81,.394,.09,.27, .028,.057,.181,.02, brown,'200,172,132',cream,gold),
  songbird:  bird(.56,.245,.19,.12, .04,.077,.32,.08, '85,107,119','204,124,77',slate,soot),
};
const ink = (color: string) => 'ink(' + color.split(',').map(n => n + '.').join(',') + ')';
const decimal = (n: number) => n.toFixed(5);

const melted = (a: Solid, b: Solid): Solid => (x, y, z) => melt(a(x, y, z), b(x, y, z), .09);
function build(id: string, b: Bird): Form {
  const owl = id === 'owl', broad = b.hand > .17, albatross = id === 'albatross';
  const plump = owl ? 1.28 : b.chord < .20 ? .78 : 1;
  const neck = b.neck, hx = .266 + neck, hy = owl ? .101 : id === 'pelican' ? .131 : .057 + neck * .049;
  const head = owl ? .132 : .077 * plump, jaw = id === 'pelican' ? .057 : .024;
  const nose = hx + head + b.bill, root = hx + head * .66;
  const torso = albatross ? melted(egg(.05,.004,0,.25,.118,.112,.02), egg(-.17,-.002,0,.21,.066,.064,.01)) : egg(-.032,0,0,.334,.105*plump,.097*plump,.017);
  const keel = egg(.086,-.023,0,.19,.098*plump,.083*plump,-.07);
  const throat = limb([.149,.012,0],[hx,hy,0],.074*plump,.041*plump);
  const skull = egg(hx,hy,0,head*1.18,head,head*.93);
  const bill = limb([root,hy-.019,0],[nose,hy-.033,0],jaw,.008,.7);
  const hook = limb([nose-.023,hy-.026,0],[nose,hy-.06,0],.016,.007);
  const hooked = albatross || owl || id === 'eagle' || id === 'kite';
  const blades: Blade[] = [];
  const r = .036, chord = b.chord, fingers = id === 'eagle' ? 7 : owl ? 0 : broad ? 6 : albatross ? 5 : id === 'pelican' ? 4 : 0;
  const tip = b.sweep, width = b.hand, start = .14;
  // Continuous cambered wing from scapula to wrist and the outer vane.
  blades.push({ part: 2, flow: true, span: [0,.038,1], root: [start,.035,r],
    long: b.span, thick: .093, root2: .19, curl: -.046, ribs: albatross ? 46 : 31,
    notch: albatross ? .011 : .006, edge: albatross ? [[0,-.012,chord*1.06],[.14,-.046,chord*.94],[.31,-.092,chord*.68],[.47,-.122,chord*.45],
      [.60,-.108,chord*.40],[.74,-.052,chord*.47],[.87,.038,chord*.66],[.95,.118,chord*.80],[1,.196,.202]] : [[0,0,chord],[.18,-.025,chord*1.04],[.47,-.072,chord*.73],
      [.60,-.054,chord*.68],[.78,tip*.33,tip*.32+chord*(owl?.88:.61)],
      [.91,tip*.68,tip*.68+width*.28+chord*(owl?.50:.16)],[1,tip,tip+.005]] });
  // Each primary is a separate tapered airfoil. A spread hand has slots
  // between its feathers, including at phone silhouette scale.
  for (let i=1;i<=fingers;i++) {
    const u=i/fingers, x=start-tip*.54-chord*.07-u*chord*.29;
    const sweep=.032+width*u, span=b.span*(.317-(id==='eagle'?.061:.127)*u*u), length=Math.hypot(sweep,span);
    const w=.017+.023*(1-u);
    blades.push({part:2, flow:true, root:[x,.031+.003*u,r+.69*b.span], span:[-sweep,-.024,span],
      long:length, thick:.060, ribs:9, root2:.03,
      edge:[[0,-w,w],[.6,-w*.88,w*.71],[.86,-w*.49,w*.46],[1,0,.001]]});
  }
  // The tail has two halves. The outer rectrices carry the fork.
  const spread = albatross ? .098 : .066 + b.chord * (id === 'eagle' ? .30 : .21);
  blades.push({part:1,pair:true,root:[-.255,.009,0],span:[0,0,1],long:spread,
    thick:.05,curl:.017,root2:.06,ribs:14,notch:.005,
    edge:[[0,-.02,b.tail*(1-b.fork)],[.31,.002,b.tail*(1-b.fork*.92)],
      [.74,.036,b.tail*(1-b.fork*.48)],[1,b.tail*(.62+b.fork*.41),b.tail*(.82+b.fork*.24)]]});
  return {
    box:[-.389,nose+.029,-.184,hy+head+.031,.152],fine:albatross?107:82,least:28,
    field(x,y,z) {
      let d=melt(torso(x,y,z),keel(x,y,z),.05);
      if (x<.02) return d;
      d=melt(d,throat(x,y,z),.034);
      d=melt(d,skull(x,y,z),.022);
      d=melt(d,bill(x,y,z),.006);
      return hooked?melt(d,hook(x,y,z),.008):d;
    },
    eye:{at:[hx+head*.42,hy+head*.18,head*.82],r:owl?.023:.009,look:[.49,.05,1]},iris:[.11,.052,.016],
    blades,
    more: id === 'crane' ? tube => {
      for (const side of [-1,1]) tube([[-.18,-.054,.032*side],[-.37,-.105,.053*side],[-.72,-.10,.068*side],[-.86,-.117,.087*side]],t=>.014-.009*t,29,7);
    } : undefined,
    skin:`void paint(Spot s,inout Coat o){
 vec3 p=s.p;float n=grain(p*26.),barb=grain(p*vec3(61.,82.,18.));
 vec3 back=${ink(b.back)},chest=${ink(b.chest)},cap=${ink(b.cap)},dark=${ink(soot)};
 vec3 c=mix(chest,back,smoothstep(-.21,.42,s.n.y));
 if(s.part>.5){
  float t=abs(p.z)/${decimal(b.span)},angle=t*8.+.56*p.x;
  float barbule=abs(fract(angle*1.9)-.5);
  float shafts=smoothstep(.439,.5,barbule);
  float edge=smoothstep(.60,.99,s.c);
  float primary=smoothstep(.50,.96,t);
  float inked=${id==='swan' ? '.08':albatross?'1.':'.72'};
  c=mix(c,dark,inked*clamp(primary+.4*edge,0.,1.));
  ${albatross ? `// White at the shoulder, smoke along the arm, nearly black at the hand and along the trailing edge. The tail ends in a dark band.
  float arm=smoothstep(.05,.34,t+.05*n),over=smoothstep(-.1,.3,s.n.y);
  if(s.part>1.5)c=mix(chest*.97,mix(vec3(.13,.16,.20),dark,smoothstep(.42,.9,t)),over*arm);
  if(s.part>1.5)c=mix(c,dark,(1.-over)*clamp(smoothstep(.72,.97,t)+.75*edge,0.,1.));
  else c=mix(chest*.95,dark,smoothstep(.55,.78,s.c));` : ''}
  c*=.94+.086*n+.12*barb-.19*shafts*(.25+.75*edge);
  o.high=.0011*(barb-shafts);
  o.thin=.17*edge;
 }else{
  c=mix(c,cap,smoothstep(${decimal(hx-.114)},${decimal(hx-.043)},p.x)*smoothstep(-.38,.04,s.n.y));
  c=mix(c,${ink(b.beak)},smoothstep(${decimal(root)},${decimal(root+.028)},p.x));
  ${id==='goose' ? 'c=mix(c,dark,smoothstep(.16,.31,p.x)*(1.-smoothstep(.51,.58,p.x)));':''}
  ${id==='starling' ? 'c+=.21*smoothstep(.77,.90,barb);':''}
  c*=.89+.13*n+.12*barb;
  o.high=.0006*barb;
 }
 o.c=c;
}`,
  };
}
export const BIRD_FORMS = Object.fromEntries(Object.entries(BIRDS).map(([id, b]) => ['bird-' + id, () => build(id, b)]));
