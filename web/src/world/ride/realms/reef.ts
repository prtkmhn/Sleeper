// The bright reef: a channel of pale sand between gardens of coral, clear blue water, and the sun coming down through it.
import { GLASS, type Friend, type Prop, type Realm } from '../realm';
import type { Palette } from '../sky';

/** Open water as it looks in a direction: everything far away ends in this, so nothing ever has an edge against it. */
const WATER = `vec3 water(vec3 r){float u=max(r.y,0.),d=max(dot(r,sun),0.),s=max(dot(normalize(vec3(r.x,0.,r.z)),normalize(vec3(sun.x,0.,sun.z))),0.);
 vec3 c=mix(hor,top,1.-exp(-u*u*7.-u*.55));c=mix(c,shade,smoothstep(.02,-.55,r.y)*.75);
 return c+(sunc*.16+lit*.05)*pow(s,5.)*(1.-.5*smoothstep(0.,-.4,r.y))+sunc*pow(d,7.)*.16;}`;

const sky = `${GLASS}${WATER}
void main(){vec3 r=normalize(vec3(p/F,-1.))*V;float y=r.y;vec3 c=water(r);
 // The surface from below, almost edge on: a slow silver ceiling, never a pattern.
 if(y>.012){float t=8./(y+.03);vec2 w=r.xz*t+vec2(0.,-go);float f=exp(-t*.021),a=nb(w*.013+vec2(T*.0021,-T*.0013)).b,b=nb(vec2(w.x*.034,w.y*.022)+a*.21-vec2(T*.0032,T*.0024)).r,e=nb(vec2(w.x*.081,w.y*.052)+b*.17+vec2(T*.0045,T*.0061)).g;
  float s=smoothstep(.34,.86,a*.45+b*.34+e*.24);c+=(lit*.30+top*.16)*(s-.28)*f*smoothstep(.012,.20,y);c+=lit*pow(s,5.)*f*.22;}
 // The sun, seen through moving water: it wavers and never has a hard edge.
 vec2 q=vec2(r.x/max(.05,-r.z),y);vec2 j=vec2(nb(q*.55+vec2(T*.011,T*.007)).r,nb(q*.55+vec2(.4-T*.009,.7+T*.010)).g)-.5,j2=vec2(nz(q*1.7+vec2(-T*.021,T*.016)).r,nz(q*1.7+vec2(.3+T*.018,.1)).g)-.5;
 vec3 rr=normalize(r+vec3(j*.085+j2*.030,0.));float d=max(dot(rr,sun),0.),d0=max(dot(r,sun),0.);
 c+=sunc*(pow(d0,26.)*.17+pow(d,150.)*.30+pow(d,900.)*.42)+vec3(1.,.97,.90)*mix(sunc,vec3(1.),.4)*smoothstep(.9966,.9994,d)*.55;
 // Beams, broad and barely there, drifting with the swell.
 vec3 s=V*sun;vec2 at=s.xy/max(.01,-s.z)*F+vec2(.06,.95),k=p-at;float a=atan(k.x,-k.y),l=length(k),b=nb(vec2(a*.30+T*.0011,.31+T*.0007)).b*.62+nb(vec2(a*.83-T*.0016,.72)).r*.46;
 c+=mix(sunc,lit,.35)*smoothstep(.44,.86,b)*exp(-l*.72)*smoothstep(.10,.9,l)*smoothstep(1.35,.25,abs(a))*.34*(1.-.55*night);
 c=c/(1.+max(0.,max(c.r,max(c.g,c.b))-.90)*.85);o=vec4(c+(texture(N,gl_FragCoord.xy/256.).a-.5)/150.,1);}`;

/** Light and water around everything solid. The dapple is thin where the bottom is close, soft further down, gone in the distance. */
const air = `${WATER}
float dapple(vec2 q,float far){vec2 j=vec2(nz(q*.09+vec2(T*.006,0.)).r,nz(q*.09+vec2(.5,T*.005)).g)*1.9;float a=nz((q+j)*.170+vec2(T*.0105,T*.0060)).r,b=nz((q.yx-j)*.210-vec2(T*.0090,-T*.0072)).r;
 float l=min(1.,abs(a-b)*4.2),e=mix(5.,2.2,min(1.,far*.09));return (pow(1.-l,e)*1.55+.34*nz(q*.05-vec2(T*.004,0.)).b)*exp(-max(0.,far-3.)*.085);}
vec3 day(vec3 w,vec3 g,float ao){float far=length(w-vec3(0.,1.9,5.1)),up=.5+.5*g.y;vec3 L=normalize(sun+vec3(0.,1.25,.18));float df=clamp(dot(g,L)*.80+.20,0.,1.);
 vec2 q=vec2(w.x,w.z-go)-L.xz*w.y*.9;float cloud=.62+.62*smoothstep(.30,.72,nz(q*.031).b),net=dapple(q,far)*smoothstep(-.1,.7,g.y);
 vec3 sea=mix(shade*1.5,top*.62+lit*.10,up*up),low=mix(hor,shade,.4)*.55*(1.-up)+vec3(.045,.042,.030)*(1.-up)*(1.-night);
 return (sea+low)*mix(.30,1.,ao)+mix(sunc,lit,.30)*df*cloud*(.50+net*.95)*mix(.55,1.,ao);}
vec4 air(vec3 c,vec3 w,vec3 cam,float A){vec3 v=w-cam;float t=length(v),f=max(0.,t-3.6);c*=exp(-f*vec3(.085,.022,.012));return vec4(mix(water(v/t),c,exp(-f*.052)),1.)*A;}`;

const land = `float land(vec2 q){float x=abs(q.x),b=textureLod(N,q*.008+.13,0.).r,m=textureLod(N,q*.031+.2,0.).b;
 float side=smoothstep(1.5,6.5,x+(b-.5)*3.);return -3.05+.34*textureLod(N,q*.022,0.).r+side*(.35+1.25*m+.045*max(0.,x-6.))+.05*textureLod(N,q*.120+.4,0.).g;}`;

/** Sand as it lies between corals: ripples across the way of the swell, grains, shell grit, rubble at the edges, a film of green. */
const floor = `vec3 floor_(vec3 w,vec2 q,inout vec3 g,float far){vec4 a=nz(q*.050),b=nz(q*.211+.3),c=nz(q*.830),d=nz(q*2.310+.6);
 float side=smoothstep(1.7,5.2,abs(q.x)+(a.r-.5)*3.2),stir=smoothstep(.36,.60,a.g+.20*b.r)*(1.-side),k=q.y*13.96+(nz(q*.031).r*17.+b.r*3.4)+q.x*1.7,k2=q.y*22.62-q.x*3.1+b.g*7.;
 float near=exp(-max(0.,far-3.)*.085),rip=sin(k+.55*sin(k)),rip2=sin(k2);g=normalize(g+vec3(.10*cos(k2)*stir,0.,(cos(k+.55*sin(k))*.34+.10*cos(k2))*stir*near)+vec3(c.g-.5,0.,c.r-.5)*(.30+.9*side)*near);
 vec3 sand=mix(vec3(.74,.675,.545),vec3(.895,.845,.735),clamp(.30+.62*c.r+.35*(b.g-.5),0.,1.));sand*=1.+.085*rip*stir*near;
 // Grit gathers in the troughs, shells lie about.
 sand=mix(sand,vec3(.52,.455,.36),smoothstep(.25,-.9,rip)*stir*near*.30*(.4+d.b));sand*=1.-.22*smoothstep(.56,.80,d.g)*near;sand=mix(sand,vec3(.97,.94,.88),smoothstep(.80,.88,d.b)*near*.55);
 // Under and between the corals: rubble with green and pink films.
 vec3 rub=mix(vec3(.335,.315,.225),vec3(.60,.52,.43),smoothstep(.30,.72,c.b*.6+d.r*.4));rub=mix(rub,vec3(.55,.375,.375),smoothstep(.52,.66,b.r)*.55);rub=mix(rub,vec3(.285,.315,.185),smoothstep(.50,.68,b.b)*.60);rub*=.55+.72*smoothstep(.18,.62,c.b);
 float film=smoothstep(.54,.74,a.b*.5+b.g*.5)*.34;sand=mix(sand,vec3(.55,.53,.37),film);return mix(sand,rub,clamp(side*1.15-.28*(1.-smoothstep(.35,.6,c.b)),0.,1.)*.92);}`;

const stops: [number, Palette][] = [
  [0, { top: [.022, .080, .150], hor: [.010, .045, .092], sunc: [.26, .42, .56], lit: [.18, .33, .47], shade: [.010, .034, .070] }],
  [.30, { top: [.30, .31, .42], hor: [.085, .165, .285], sunc: [1, .60, .38], lit: [.78, .56, .50], shade: [.050, .100, .190] }],
  [.62, { top: [.33, .66, .76], hor: [.070, .340, .505], sunc: [1, .85, .60], lit: [.88, .92, .82], shade: [.050, .195, .310] }],
  [1, { top: [.34, .78, .90], hor: [.055, .395, .595], sunc: [1, .96, .82], lit: [.86, 1, .97], shade: [.045, .225, .370] }],
];

/** From the frame of the picture inwards: towers, then boulders and tables, then the small things, and sand where you fly. */
const props: Prop[] = [
  { id: 'arch', near: 1, far: 0, size: [15, 17], from: 0, to: 0, every: 200, face: .25, turn: 0, sink: .03, paint: 760 },
  { id: 'pinnacle', near: 1, far: 0, size: [4.6, 8], from: 7, to: 17, every: 10, turn: .10, sink: .05, paint: 760 },
  { id: 'boulder', near: 1, far: 0, size: [1.9, 4.2], from: 3.3, to: 12, every: 5, turn: .15, sink: .03, paint: 560 },
  { id: 'table', near: 1, far: 0, size: [1.5, 2.9], from: 2.9, to: 8.5, every: 4, turn: .12, sink: .04, paint: 460 },
  { id: 'mound', near: 1, far: 0, size: [1.0, 2.3], from: 2.7, to: 9, every: 5, turn: .15, sink: .05, paint: 480 },
  { id: 'staghorn', near: 1, far: 0, size: [1.1, 2.1], from: 2.3, to: 7.5, every: 2.5, turn: .15, sink: .03, paint: 380 },
  { id: 'brain', near: 1, far: 0, size: [.7, 1.6], from: 2.1, to: 7.5, every: 5, turn: .2, sink: .06, paint: 480 },
  { id: 'fan', near: 1, far: 0, size: [1.2, 2.1], from: 2.7, to: 7.5, every: 8, turn: .15, sink: .02, sway: .05, paint: 420 },
  { id: 'leather', near: 1, far: 0, size: [.8, 1.5], from: 2.0, to: 6.5, every: 5, turn: .15, sink: .03, sway: .03, paint: 400 },
  { id: 'sponge', near: 1, far: 0, size: [.9, 1.5], from: 2.4, to: 7, every: 8, turn: .12, sink: .02, sway: .02, paint: 360 },
  { id: 'anemone', near: 1, far: 0, size: [.6, 1.0], from: 1.7, to: 5.5, every: 10, turn: .1, sink: .02, sway: .10, paint: 280 },
  { id: 'rubble', near: 1, far: 0, size: [.8, 1.8], from: .5, to: 6, every: 2.5, turn: .1, sink: .01, paint: 300 },
];
const FISH = [.20, 0, 6, .1] as const;

const MANTA: Friend = { id: 'manta', name: 'manta', size: 1.05, swim: [.05, .85, 1.6, .06], voice: 'clarinet' };
const RAY: Friend = { id: 'eagleRay', name: 'eagle ray', size: 1.1, swim: [.04, .8, 1.7, .06], voice: 'clarinet' };
const TURTLE: Friend = { id: 'turtle', name: 'turtle', size: .95, swim: [0, 1.1, 1.7, .2], voice: 'piano' };
const SHARK: Friend = { id: 'whaleShark', name: 'young whale shark', size: 1.5, swim: [.2, .06, 1.5, .1], side: 1, voice: 'strings' };
const PARROT: Friend = { id: 'parrotfish', name: 'parrotfish', size: .72, swim: [.16, .3, 3.2, .1], side: 1, voice: 'flute' };
const TANG: Friend = { id: 'tang', name: 'blue tang', size: .62, swim: [.16, .3, 3.4, .1], side: 1, voice: 'flute' };
const BUTTERFLY: Friend = { id: 'butterflyfish', name: 'butterflyfish', size: .62, swim: [.14, .3, 3.4, .1], side: 1, voice: 'piano' };

export const realm: Realm = {
  id: 'reef', sky, land, floor, air, stops, props,
  lens: { near: 1, far: .7, glow: .55, shade: .5 }, dust: { c: [.34, .42, .42], size: .009, fall: .02, count: 130 }, veil: [.55, .92, .98],
  places: {
    focus: {
      carrier: { id: 'manta', name: 'manta', size: 3, swim: [.05, .72, 1.15, .06], seat: .08 },
      friends: [MANTA, PARROT, TURTLE, RAY, TANG],
      shoals: [{ id: 'clownfish', count: 14, size: .22, at: [1.6, -.35, -8], spread: [.6, .4, .8], speed: .4, swim: FISH }],
      guest: { id: 'parrotfish', size: .55, way: 'dart', swim: FISH, side: 1 }, look: [0, 0, 0, 0],
    },
    deeperfocus: {
      carrier: { id: 'whaleShark', name: 'whale shark', size: 4, swim: [.17, .06, 1.0, .1], side: 1, seat: .06 },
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
      carrier: { id: 'eagleRay', name: 'eagle ray', size: 3.2, swim: [.04, .66, 1.15, .06], seat: .10 },
      friends: [RAY, TURTLE, TANG, MANTA, BUTTERFLY],
      shoals: [{ id: 'silverside', count: 28, size: .24, at: [1.7, .4, -9], spread: [.8, .4, 1], speed: .4, swim: FISH }],
      guest: { id: 'butterflyfish', size: .5, way: 'dart', swim: FISH, side: 1 }, look: [0, 0, 0, 0],
    },
  },
};
