// The bright reef: a channel of pale sand between gardens of coral, clear blue water, and the sun coming down through it.
import { BEND, COMMON, GLASS, type Friend, type Prop, type Realm } from '../realm';
import { saltOf } from '../earth';
import type { Palette } from '../sky';

/** Open water as it looks in a direction: everything far away ends in this, so nothing ever has an edge against it. */
const WATER = `vec3 water(vec3 r){float u=max(r.y,0.),d=max(dot(r,sun),0.),s=max(dot(normalize(vec3(r.x,0.,r.z)),normalize(vec3(sun.x,0.,sun.z))),0.);
 vec3 c=mix(hor,top,1.-exp(-u*u*6.-u*.45));c=mix(c,shade,smoothstep(.03,-.50,r.y)*.70);
 return c+(sunc*.055+lit*.045)*pow(s,6.)*(1.-.6*smoothstep(0.,-.4,r.y))+sunc*(pow(d,9.)*.13+pow(d,40.)*.12);}`;

/** The sea above you, in metres along your way: one long swell every eight seconds, and smaller waves that ride on it.
 *  The ceiling, the shafts, the dapple on the sand and the current all follow this one. About -1..1. */
const SWELL = `float roll(vec2 u){return sin(u.y*.496372+u.x*.17-T*.78+3.*nz(u*.009).r)*.6+sin(u.y*.289027-u.x*.23-T*.55)*.4;}
float swell(vec2 u){vec2 v=u+2.6*(nz(u*.014+vec2(0.,T*.004)).rg-.5);return roll(u)*.40+.16*sin(v.y*1.256637-v.x*.34-T*1.25)+.10*sin(v.y*2.073451+v.x*.95-T*1.62)+.80*(nz(v*vec2(.041,.070)+vec2(-T*.0090,T*.0230)).g-.5)+.74*(nz(v*vec2(.127,.211)+vec2(T*.0170,T*.0370)).r-.5);}`;

/** The surface, eight metres up. Most of it is a dark mirror; high up, and around the sun, it opens to the sky. */
const sky = `${GLASS}${WATER}${SWELL}
void main(){vec3 r=normalize(vec3(p/F,-1.))*V;float y=r.y;vec3 c=water(r);float d=max(dot(r,sun),0.);
 if(y>.006){float t=8./(y+.022);vec2 w=r.xz*t+vec2(0.,-go);float f=exp(-t*.0125)*smoothstep(.006,.07,y),e=.55+t*.012,a=swell(w),kz=(a-swell(w+vec2(0.,e)))/e,kx=.9*(nz(w*vec2(.060,.090)+vec2(T*.0110,T*.0210)).r-.5);
  // A wave that leans towards you lets the sky in, one that leans away shows the deep.
  vec3 rr=normalize(r+vec3(kx*.30,kz*.10,0.)*f);float dd=max(dot(rr,sun),0.),win=smoothstep(.22,.50,y+.17*smoothstep(.86,1.,dd)+kz*.30*f+a*.035);
  float open=smoothstep(.12,.95,kz*1.55+a*.10),dark=smoothstep(.05,.95,-kz*1.45-a*.06);
  vec3 mir=c*mix(vec3(1.),vec3(.50,.66,.78),(.35+.65*dark)*f)+(lit*.26+top*.24)*open*f,air_=mix(top,lit,.42)*(.82+.14*a+.34*open-.20*dark)+sunc*.07;
  c=mix(mir,air_,win*f);c+=sunc*(pow(dd,22.)*.22+pow(dd,130.)*.42+pow(dd,700.)*.55)*(.45+.75*open+.3*a)*sqrt(f);}
 c+=sunc*(pow(d,60.)*.10+pow(d,400.)*.16);
 // Shafts, broad and soft. They wander and breathe with the swell.
 vec3 s=V*sun;vec2 at=s.xy/max(.01,-s.z)*F+vec2(.04,.75),k=p-at;float a=atan(k.x,-k.y),l=length(k),b=nb(vec2(a*.36+T*.0022+.010*sin(T*.78),.31+T*.0010)).b*.60+textureLod(N,vec2(a*1.02-T*.0036+.012*sin(T*.55+1.),.72),1.).r*.46+.05*sin(a*13.-T*.78);
 c+=mix(sunc,lit,.35)*smoothstep(.46,.86,b)*exp(-l*.60)*smoothstep(.15,1.,l)*smoothstep(1.3,.2,abs(a))*.30*(1.-.55*night);
 c=c/(1.+max(0.,max(c.r,max(c.g,c.b))-.92)*.9);o=vec4(c+(texture(N,gl_FragCoord.xy/256.).a-.5)/150.,1);}`;

/** Light and water around everything solid. The dapple is what the waves above gather: soft and wide, and gone in the distance. */
const air = `${WATER}${SWELL}
float dapple(vec2 q,float far){vec2 j=vec2(nz(q*.09+vec2(T*.011,0.)).r,nz(q*.09+vec2(.5,T*.013)).g)*1.3;float a=nz((q+j)*.128+vec2(T*.0125,T*.0170)).r,b=nz((q.yx-j)*.157-vec2(T*.0150,-T*.0092)).g,l=abs(a-b);
 return (.74*exp(-l*l*150.)+.54*exp(-l*l*20.)-.40)*exp(-max(0.,far-3.5)*.060);}
vec3 day(vec3 w,vec3 g,float ao){float far=length(w-vec3(0.,1.9,5.1)),up=.5+.5*g.y;vec3 L=normalize(sun+vec3(0.,1.25,.18));float df=clamp(dot(g,L)*.82+.18,0.,1.);
 vec2 q=vec2(w.x,w.z-go)-L.xz*w.y*.9;float wave=roll(q),cloud=.96+.20*wave,net=dapple(q,far)*smoothstep(-.1,.7,g.y)*(1.+.45*wave);
 vec3 sky_=mix(mix(top,lit,.72),vec3(dot(lit,vec3(.34,.33,.33))),.35)*.56,sea=mix(shade*1.15,sky_,up),low=mix(vec3(.10,.09,.065)*lit,shade,.4)*(1.-up)*.9;
 return (sea+low)*mix(.22,1.,ao)+mix(sunc,vec3(dot(sunc,vec3(.4,.4,.2))),.55)*df*cloud*(vec3(1.12,1.08,1.02)+net*vec3(.80,.82,.76))*mix(.45,1.,ao);}
vec4 air(vec3 c,vec3 w,vec3 cam,float A){float hot=max(c.r,max(c.g,c.b));c/=1.+max(0.,hot-.95)*.70;vec3 v=w-cam;float t=length(v),f=max(0.,t-4.6);c*=exp(-f*vec3(.050,.011,.009));return vec4(mix(water(v/t),c,exp(-f*.046)),1.)*A;}`;

const land = `float land(vec2 q){float x=abs(q.x),b=textureLod(N,q*.008+.13,0.).r,m=textureLod(N,q*.031+.2,0.).b,k=textureLod(N,q*.071+.6,0.).b;
 float side=smoothstep(1.7,6.5,x+(b-.5)*3.);return -3.05+.34*textureLod(N,q*.022,0.).r+side*(.25+1.05*m+.55*k+.050*max(0.,x-6.))+.05*textureLod(N,q*.120+.4,0.).g;}`;

/** Sand as it lies between corals: ripples across the way of the swell, grains, shell grit, rubble at the edges, a film of green.
 *  Every layer of noise is turned its own way, so that no eye finds the tile. */
const floor = `vec3 floor_(vec3 w,vec2 q,inout vec3 g,float far){vec4 a=nz(q*.050),b=nz(q*mat2(.182,.107,-.107,.182)+.3),c=nz(q*mat2(.431,-.290,.290,.431)),d=nz(q*mat2(.613,.771,-.771,.613)+.6);
 float near=exp(-max(0.,far-3.5)*.080),side=smoothstep(1.9,5.4,abs(q.x)+(a.r-.5)*3.6+(b.g-.5)*1.4),stir=smoothstep(.30,.62,a.g*.7+.4*b.r)*(1.-side);
 float k=q.y*6.2831853*1.710+nz(q*.031).r*15.+b.r*3.0+q.x*1.3,rip=sin(k+.5*sin(k)),dip=cos(k+.5*sin(k));
 g=normalize(g+vec3(.04*dip*stir,0.,.26*dip*stir)*near+vec3(c.g-.5+.5*(d.g-.5),0.,c.r-.5+.5*(d.r-.5))*(.34+1.0*side)*near);
 float grit=d.a*.55+c.a*.45;vec3 sand=mix(vec3(.79,.725,.62),vec3(.955,.915,.835),clamp(.36+.50*(c.r-.5)+.70*(b.g-.5)+.5*a.r*.6,0.,1.));sand*=1.+(.060*rip*stir+.20*(grit-.5))*near;
 // Dark grit gathers in the troughs, bits of shell and coral lie about.
 sand=mix(sand,vec3(.56,.49,.385),smoothstep(.15,-.95,rip)*stir*near*.30*(.3+grit));sand=mix(sand,vec3(.50,.43,.34),smoothstep(.62,.82,c.b)*smoothstep(.45,.62,b.b)*near*.55);sand=mix(sand,vec3(1.,.98,.94),smoothstep(.70,.86,d.b)*smoothstep(.45,.6,b.r)*near*.6);
 // Under and between the big corals: a carpet of small ones, each a round cushion with shadow at its foot, on turf and rubble.
 float edge=side+.45*(b.b-.45)+.30*(c.b-.45);if(edge<.22)return sand;
 vec4 e=nz(q*mat2(1.371,-.913,.913,1.371));float flat_=exp(-max(0.,far-4.)*.075),big=mix(.40,smoothstep(.40,.74,b.b),flat_),low=mix(.40,smoothstep(.40,.72,c.b),flat_),kin=fract(b.r*3.1+a.g*2.3),kin2=fract(c.r*2.7+b.g*3.7);
 vec3 rub=mix(vec3(.30,.265,.170),vec3(.60,.53,.41),smoothstep(.35,.75,d.b*.5+c.g*.5))*(1.+.40*(grit-.5)*near);rub=mix(rub,vec3(.60,.41,.41),smoothstep(.55,.68,b.r)*.5);
 vec3 one=kin<.34?vec3(.60,.46,.26):kin<.62?vec3(.42,.45,.24):kin<.82?vec3(.62,.44,.44):vec3(.70,.62,.44),two=kin2<.4?vec3(.66,.52,.30):kin2<.7?vec3(.50,.40,.46):vec3(.44,.48,.30);
 rub*=.40+.75*smoothstep(.10,.50,c.b);rub=mix(rub,two*(.55+.65*low)*(.85+.4*(d.g-.3)),low*.85);rub=mix(rub*(1.-.45*smoothstep(.16,.42,b.b)),one*(.52+.62*big)*(.80+.55*(d.b-.2)),big*.9);
 rub*=mix(1.,(.62+.62*smoothstep(.25,.75,e.b))*(.86+.28*e.a),near);g=normalize(g+vec3(e.r-.5,0.,e.g-.5)*1.1*near);
 return mix(sand,rub,smoothstep(.22,.36,edge));}`;

/** Small fish by the hundred, three triangles each: a silver sheet that turns as one out in the blue, and clouds that hover over the coral heads.
 *  `kind` 0: out in the open. 1: they stand where the props of that kind stand (the same dice as in earth.ts). */
const FISH_VS = `uniform mat3 V;uniform vec3 cam;uniform float asp,F,kind,many,every,salt;uniform vec2 size,span;${COMMON}${BEND}${land}
out vec3 w;out vec2 b;out float flash,tone;
float h1(float x){return fract(sin(x*127.1+salt*17.3)*43758.5453);}float h(float x){return fract(sin(x*91.7+3.1)*43758.5453);}
const vec2 S[9]=vec2[9](vec2(.5,0.),vec2(.06,.17),vec2(.06,-.17),vec2(.06,.17),vec2(-.34,0.),vec2(.06,-.17),vec2(-.27,0.),vec2(-.5,.15),vec2(-.5,-.15));
void main(){float i=float(gl_InstanceID),n=floor(i/many),f=mod(i,many),k=floor((go-4.)/every)+n,id=mod(k,1000./every),r=h1(id+.31),t=T*(.16+.10*h(id));
 vec3 e=vec3(h(f+id*7.),h(f+id*7.+31.),h(f+id*7.+57.))*2.-1.;e*=.55+.45*h(f+3.);vec3 c,d;float s;
 if(kind<.5){float side=mod(id,2.)*2.-1.,a=t*1.3+id*2.;c=vec3(side*(4.6+3.2*h(id+5.)),.25+1.3*h(id+9.)+.4*sin(t),go-(k+.5+.3*h(id))*every);
  // The turn runs through them like a wave, first one and then the next.
  float u=a+.9*sin(T*.32+e.x*1.1-e.z*.8);d=normalize(vec3(cos(u),.16*sin(u*1.7),sin(u)));vec3 q=e*vec3(2.5,.55,1.5);q.y+=.42*sin(q.x*.9+T*.50)+.25*sin(q.z*1.3-T*.38);c+=q+vec3(cos(a),0.,sin(a))*1.1;s=.19+.07*h(f+11.);flash=pow(abs(d.x),6.)*(.35+.65*pow(.5+.5*sin(u*2.+q.x*.8),4.));}
 else{float g=mix(size.x,size.y,h1(id+.57)*h1(id+.57)),side=mod(id+floor(h1(id+.77)*1.4),2.)*2.-1.,x=side*(span.x+(span.y-span.x)*r*r),z=go-(k+.8*h1(id))*every;
  float a=f*2.4+t*(1.+.4*h(f)),R=g*(.22+.40*h(f+2.));c=vec3(x+cos(a)*R,land(vec2(x,z-go))+g*(.55+.62*h(f+6.))+.10*sin(T*.9+f*1.3)+.12*sin(T*.78+z*.1),z+sin(a)*R);d=normalize(vec3(cos(T*.23+f*.4+id),.10*sin(f),-.8+.5*sin(T*.31+f)));s=.10+.06*h(f+11.);flash=.25;}
 tone=h(id+20.)+.12*h(f);vec2 v=S[gl_VertexID%9];b=v;float beat=sin(T*7.*(.8+.4*h(f))+f*5.+v.x*3.)*.10*smoothstep(.2,-.5,v.x);
 vec3 side_=normalize(cross(d,vec3(0.,1.,0.)));w=bend(c+(d*v.x+vec3(0.,1.,0.)*v.y+side_*beat)*s);vec3 g=V*(w-cam);gl_Position=vec4(g.x*F/asp,g.y*F,-g.z*1.002-.2002,-g.z);}`;
const FISH_FS = `in vec3 w;in vec2 b;in float flash,tone;out vec4 o;uniform vec3 cam;uniform float kind;${COMMON}${air}
void main(){vec3 al;if(kind<.5)al=mix(vec3(.30,.40,.44),vec3(.80,.86,.86),smoothstep(.10,-.12,b.y));else al=tone<.45?mix(vec3(.86,.47,.24),vec3(.90,.66,.46),smoothstep(.05,-.12,b.y)):tone<.8?vec3(.30,.55,.70):vec3(.70,.66,.40);
 vec3 c=al*day(w,normalize(vec3(0.,.55+b.y*2.,.6)),1.)*.92+(lit*.5+sunc*.6)*flash*(kind<.5?.85:.10);o=air(c,w,cam,1.);}`;

const stops: [number, Palette][] = [
  [0, { top: [.022, .080, .150], hor: [.010, .045, .092], sunc: [.26, .42, .56], lit: [.18, .33, .47], shade: [.010, .034, .070] }],
  [.30, { top: [.30, .31, .42], hor: [.085, .165, .285], sunc: [1, .60, .38], lit: [.78, .56, .50], shade: [.050, .100, .190] }],
  [.62, { top: [.32, .63, .79], hor: [.058, .318, .530], sunc: [1, .87, .66], lit: [.90, .92, .87], shade: [.044, .180, .320] }],
  [1, { top: [.34, .78, .90], hor: [.055, .395, .595], sunc: [1, .96, .82], lit: [.90, .98, .98], shade: [.045, .225, .370] }],
];

/** From the frame of the picture inwards: towers, then boulders and tables, then the small things, and sand where you fly. */
const N = { near: 1, far: 0 };
const props: Prop[] = [
  { id: 'arch', ...N, size: [15, 17], from: 0, to: 0, every: 200, face: .25, turn: 0, sink: .03, paint: 620 },
  { id: 'pinnacle', ...N, size: [4.4, 7.5], from: 6.5, to: 17, every: 10, turn: .10, sink: .05, paint: 560 },
  { id: 'garden', ...N, size: [1.7, 3.3], from: 2.6, to: 12, every: 1.25, turn: .12, sink: .02, paint: 420 },
  { id: 'boulder', ...N, size: [1.8, 4.0], from: 3.2, to: 11, every: 5, turn: .15, sink: .03, paint: 480 },
  { id: 'table', ...N, size: [1.5, 2.9], from: 2.7, to: 8.5, every: 4, turn: .12, sink: .04, paint: 400 },
  { id: 'mound', ...N, size: [1.0, 2.3], from: 2.6, to: 9, every: 5, turn: .15, sink: .05, paint: 400 },
  { id: 'staghorn', ...N, size: [1.1, 2.1], from: 2.2, to: 7.5, every: 2.5, turn: .15, sink: .03, paint: 340 },
  { id: 'brain', ...N, size: [.7, 1.6], from: 2.0, to: 7, every: 5, turn: .2, sink: .06, paint: 420 },
  { id: 'fan', ...N, size: [1.2, 2.1], from: 2.6, to: 7, every: 8, turn: .15, face: 1.6, sink: .02, sway: .16, paint: 300 },
  { id: 'leather', ...N, size: [.8, 1.5], from: 1.9, to: 6.5, every: 5, turn: .15, sink: .03, sway: .10, paint: 340 },
  { id: 'sponge', ...N, size: [.9, 1.5], from: 2.4, to: 7, every: 8, turn: .12, sink: .02, sway: .035, paint: 320 },
  { id: 'anemone', ...N, size: [.6, 1.0], from: 1.7, to: 5, every: 10, turn: .1, sink: .06, sway: .20, paint: 260 },
  { id: 'rubble', ...N, size: [.8, 1.8], from: .6, to: 6, every: 2.5, turn: .1, sink: .01, paint: 300 },
];
const FISH = [.20, 0, 6, .1] as const;

const MANTA: Friend = { id: 'manta', name: 'manta', size: 1.05, swim: [.04, .60, 1.6, .06], voice: 'clarinet' };
const RAY: Friend = { id: 'eagleRay', name: 'eagle ray', size: 1.1, swim: [.03, .60, 1.7, .06], voice: 'clarinet' };
const TURTLE: Friend = { id: 'turtle', name: 'turtle', size: .95, swim: [0, 1.1, 1.7, .2], voice: 'piano' };
const SHARK: Friend = { id: 'whaleShark', name: 'young whale shark', size: 1.5, swim: [.2, .06, 1.5, .1], side: 1, voice: 'strings' };
const PARROT: Friend = { id: 'parrotfish', name: 'parrotfish', size: .72, swim: [.16, .3, 3.2, .1], side: 1, voice: 'flute' };
const TANG: Friend = { id: 'tang', name: 'blue tang', size: .62, swim: [.16, .3, 3.4, .1], side: 1, voice: 'flute' };
const BUTTERFLY: Friend = { id: 'butterflyfish', name: 'butterflyfish', size: .62, swim: [.14, .3, 3.4, .1], side: 1, voice: 'piano' };

export const realm: Realm = {
  id: 'reef', sky, land, floor, air, stops, props, more: { fish: [FISH_VS, FISH_FS] },
  bodies(f) {
    const far = props.find((x) => x.id === 'pinnacle')!, heads = props.find((x) => x.id === 'boulder')!;
    for (const [kind, many, all, p] of [[0, 130, 390, { every: 20, size: [1, 1], from: 0, to: 0, id: 'x' }], [1, 26, 104, far], [1, 9, 63, heads]] as const) {
      f.use(f.paint.fish, { ...f.com, kind, many, every: p.every, salt: saltOf(p.id), size: p.size, span: [p.from, p.to] });
      f.gl.bindVertexArray(f.none); f.gl.drawArraysInstanced(f.gl.TRIANGLES, 0, 9, all);
    }
  },
  lens: { near: 1, far: .75, glow: .3, shade: .2 },
  trail: { bit: 'ring', c: [.86, .98, 1], size: .045, life: 2.6, rise: .42 }, stir: { bit: 'puff', c: [.62, .60, .52], size: .30, life: 3, rise: .06, solid: .55 },
  dust: { c: [.34, .42, .42], size: .009, fall: .02, count: 130 }, veil: [.55, .92, .98],
  places: {
    focus: {
      carrier: { id: 'manta', name: 'manta', size: 3, swim: [.04, .60, 1.15, .06], seat: .08 },
      friends: [MANTA, PARROT, TURTLE, RAY, TANG],
      shoals: [{ id: 'clownfish', count: 14, size: .22, at: [1.6, -.35, -8], spread: [.6, .4, .8], speed: .4, swim: FISH }],
      guest: { id: 'parrotfish', size: .55, way: 'dart', swim: FISH, side: 1 }, look: [0, 0, 0, 0],
    },
    deeperfocus: {
      carrier: { id: 'whaleShark', name: 'whale shark', size: 4, swim: [.17, .06, 1.0, .1], side: 1, seat: .15 },
      friends: [SHARK, MANTA, TURTLE, PARROT, RAY],
      shoals: [{ id: 'tang', count: 22, size: .24, at: [1.7, .3, -9], spread: [.7, .5, 1], speed: .35, swim: FISH }],
      guest: { id: 'tang', size: .5, way: 'dart', swim: FISH, side: 1 }, look: [0, 0, 0, 0],
    },
    uplift: {
      carrier: { id: 'turtle', name: 'turtle', size: 3, swim: [0, 1.0, 1.25, .2], seat: .04 },
      friends: [TURTLE, BUTTERFLY, MANTA, PARROT, RAY],
      shoals: [{ id: 'butterflyfish', count: 20, size: .25, at: [1.6, .25, -8], spread: [.7, .55, .9], speed: .45, swim: FISH }],
      guest: { id: 'wrasse', size: .5, way: 'dart', swim: FISH, side: 1 }, look: [0, 0, 0, 0],
    },
    recovery: {
      carrier: { id: 'eagleRay', name: 'eagle ray', size: 3.2, swim: [.03, .56, 1.15, .06], seat: .10 },
      friends: [RAY, TURTLE, TANG, MANTA, BUTTERFLY],
      shoals: [{ id: 'silverside', count: 28, size: .24, at: [1.7, .4, -9], spread: [.8, .4, 1], speed: .4, swim: FISH }],
      guest: { id: 'butterflyfish', size: .5, way: 'dart', swim: FISH, side: 1 }, look: [0, 0, 0, 0],
    },
  },
};
