// The dark deep: moonlight from far above, slow snow, living lights.
import { GLASS, type Realm } from '../realm';
import type { Palette } from '../sky';
import { SPECKS, waterAir, waterSky } from './water';

const LAND = `float land(vec2 q){vec2 w=q+vec2(0.,-go);return -3.1+1.5*nb(w*.022).r+1.0*nb(w*.07+.3).b*smoothstep(.4,2.,abs(q.x));}`;
const ground = `${GLASS}${LAND}
float h2(vec2 i){return fract(sin(dot(i,vec2(127.1,311.7)))*43758.5453);}
void main(){vec3 r=normalize(vec3(p/F,-1.))*V;if(r.y>.03){o=vec4(0);return;}float t=r.y>-.03?3.:max(.4,(.2-cam.y)/r.y),hit=0.;vec3 q;
 for(int i=0;i<40;i++){q=cam+r*t;float h=q.y-land(q.xz);if(h<.006*t){hit=1.;break;}t+=max(.05,h*.6);if(t>45.)break;}
 if(hit<.5){o=vec4(0);return;}
 vec2 w=q.xz+vec2(0.,-go),e=vec2(.12,0.);float h=land(q.xz);vec3 g=normalize(vec3(h-land(q.xz+e.xy),e.x,h-land(q.xz+e.yx)));
 vec3 c=vec3(.30,.34,.42)*(shade+lit*.55*max(0.,dot(g,normalize(sun+vec3(0.,.9,0.))))*(.6+.6*nz(w*.61).b));
 vec2 k=w*1.6,i=floor(k),f=fract(k)-.5-(vec2(h2(i+3.),h2(i+5.))-.5)*.6;float s=h2(mod(i,1600.)),b=step(.80,s)*exp(-dot(f,f)*70.)*(.35+.65*sin(T*.6+s*80.)*sin(T*.37+s*40.));c+=mix(vec3(.15,.75,.85),vec3(.55,.40,1.),step(.93,s))*max(0.,b)*(.7+1.1*snd.w);
 float R=length(q.xz-song.xy),z=(R-song.z)/(.35+song.z*.1);c+=vec3(.30,.75,.95)*exp(-z*z)*song.w*.8;vec3 L=q-lamp;c+=vec3(.5,.31,.14)*1.1*exp(-dot(L,L)*.35);
 o=vec4(c,1.)*exp(-max(0.,t-3.)*.085);}`;

/** Jellies: a clear bell that pulses, a frilled edge, long threads. */
const JELLY: [string, string] = [
  `uniform vec3 cam,C;uniform mat3 V;uniform float F,asp,S;out vec2 q;void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1);q=c*2.-1.;q.y=q.y*1.6-.7;vec3 e=V*(C-cam);e.xy+=q*S;gl_Position=vec4(e.x*F/asp,e.y*F,-e.z*1.002-.2002,-e.z);}`,
  `in vec2 q;out vec4 o;uniform float T,ph,on;uniform vec3 c,lit;void main(){float b=sin(ph),w=.62+.07*b,h=.52-.06*b,y=q.y,x=q.x/w;float a=0.,g=0.;
 float r=length(vec2(x,max(0.,y)/h)),in_=smoothstep(1.02,.97,r)*step(-.02,y)*1.;float rim=smoothstep(.55,1.,r)*in_;a=in_*.10+rim*.42;g=in_*(.10+.30*exp(-dot(vec2(x*2.2,y*3.-.55),vec2(x*2.2,y*3.-.55))));
 float ribs=pow(.5+.5*cos(asin(clamp(x/max(.05,sqrt(max(0.,1.-y*y/(h*h)))),-1.,1.))*13.),6.);a+=in_*ribs*.10;
 float d=-y;if(y<.03){for(int i=0;i<9;i++){float k=(float(i)-4.)/4.,s=k*.86*w*(1.-.12*d)+.045*sin(d*6.-ph*1.0+float(i)*1.9)*min(1.,d*2.5);float l=1.3+.5*sin(float(i)*2.3);a+=smoothstep(.012,.0,abs(q.x-s))*smoothstep(l,.1,d)*.42;}
  for(int i=0;i<3;i++){float k=float(i)-1.,s=k*.17+.07*sin(d*5.-ph+float(i)*2.);a+=smoothstep(.075*(1.-d),.0,abs(q.x-s))*smoothstep(.95,.0,d)*.30;}}
 a+=smoothstep(.035,.0,abs(y+.012*cos(x*26.)))*step(abs(x),1.)*.35;o=vec4(c*(a*(.75+.8*on)+g*(.7+1.2*on)),a*.16);}`,
];
/** One of the bells of the glowing chain you ride. */
const CHAIN: [string, string] = [
  `uniform vec3 cam,C;uniform mat3 V,M;uniform float F,asp,S,T;uniform vec4 lift;out vec2 q;out float u,k,hot;void main(){float n=90.;u=float(gl_InstanceID)/n;float x=.5-u*1.35,w=T*.8+u*7.;vec3 b=vec3(x,.045*sin(w)*(.3+u),.10*sin(w*.7+1.)*(.15+u*1.3)-.30*u*u);
 float s=float(gl_InstanceID&1)*2.-1.;b.z+=s*.028*(1.-.4*u);vec3 e=V*(M*(b*S)+C-cam);vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1);q=c*2.-1.;float r=S*(.062-.030*u)*(1.+.12*sin(T*2.+u*18.));e.xy+=q*r;
 vec4 d=(vec4(.36,.10,-.16,-.42)-x)/.17;hot=dot(exp(-d*d),lift);k=.6+.4*sin(T*1.6-u*22.);gl_Position=vec4(e.x*F/asp,e.y*F,-e.z*1.002-.2002,-e.z);}`,
  `in vec2 q;in float u,k,hot;out vec4 o;void main(){float r=length(q);if(r>1.)discard;float rim=smoothstep(.55,.92,r)*smoothstep(1.,.93,r),core=exp(-dot(q-vec2(0.,-.2),q-vec2(0.,-.2))*9.);
 vec3 a=mix(vec3(.25,.75,1.),vec3(.95,.45,.75),smoothstep(.0,1.,u));o=vec4(a*(rim*.10+.012*(1.-r))+mix(a,vec3(1.,.86,.62),.55)*core*(.05+.07*k+.30*hot),0.);}`,
];
const stops: [number, Palette][] = [
  [0, { top: [.020, .050, .120], hor: [.012, .032, .085], sunc: [.36, .52, .74], lit: [.20, .34, .56], shade: [.010, .022, .055] }],
  [1, { top: [.035, .085, .190], hor: [.016, .046, .115], sunc: [.46, .64, .86], lit: [.28, .44, .68], shade: [.014, .032, .078] }],
];
const FISH = [.20, 0, 4, .1] as const, jelly = (at: [number, number, number], size: number, part: number) => ({ id: 'jelly', own: true, name: 'jelly', size, swim: [0, 0, 1, 0] as const, at, part });

export const realm: Realm = {
  id: 'deep', sky: waterSky(.5, .35), ground, air: waterAir(.075, .25), more: { specks: SPECKS, jelly: JELLY, chain: CHAIN }, stops, veil: [.16, .26, .52], lamps: 1,
  places: {
    sleep: {
      carrier: { id: 'spermWhale', name: 'sperm whale', size: 4, swim: [.16, .10, .8, .1], seat: .14 },
      friends: [{ id: 'angler', name: 'lantern fish', size: .62, swim: [.12, .05, 1.8, .1], side: 1, at: [1.02, .5, -1.4], part: 2 }],
      shoals: [{ id: 'lantern', count: 16, size: .22, at: [-1.05, .3, -2], spread: [.7, .5, .9], speed: .2, swim: FISH }],
      guest: { id: 'lantern', size: .4, way: 'dart', swim: FISH, side: 1 }, night: true, look: [0, 0, 0, 0],
    },
    lullaby: {
      carrier: { id: 'babyHumpback', name: 'baby whale', size: 3.2, swim: [.18, .34, 1.1, .1], seat: .14 },
      friends: [jelly([1.0, .75, -1.4], .52, 2), jelly([-1.05, 1.0, -2.2], .60, 3), jelly([-.95, .15, -.9], .34, 1)],
      guest: { id: 'lantern', size: .4, way: 'dart', swim: FISH, side: 1 }, night: true, look: [0, 0, 0, 0],
    },
    hibernation: {
      carrier: { id: 'siphonophore', own: true, name: 'chain of lights', size: 4.6, swim: [0, 0, 1, 0], seat: .10, back: .05 },
      friends: [jelly([1.05, .8, -1.8], .44, 2)],
      shoals: [{ id: 'lantern', count: 14, size: .2, at: [-1.05, .4, -2.2], spread: [.7, .5, .9], speed: .18, swim: FISH }],
      guest: { id: 'lantern', size: .4, way: 'dart', swim: FISH, side: 1 }, night: true, look: [0, 0, 0, 0],
    },
    odyssey: {
      carrier: { id: 'blueWhale', name: 'blue whale', size: 5, swim: [.15, .12, .75, .1], seat: .10 },
      friends: [{ id: 'blueWhale', name: 'young blue whale', size: 1.9, swim: [.18, .14, 1.2, .1], at: [1.15, .5, -2], part: 2 }],
      shoals: [{ id: 'lantern', count: 18, size: .2, at: [-1.1, .4, -2.4], spread: [.8, .6, 1.1], speed: .2, swim: FISH }],
      guest: { id: 'lantern', size: .4, way: 'dart', swim: FISH, side: 1 }, night: true, look: [0, 0, 0, 0],
    },
  },
  bodies(f) {
    const { gl, com, place, paint } = f; if (f.under >= 1) return;
    f.add(); gl.depthMask(false); gl.bindVertexArray(f.none);
    if (place.carrier.own) { f.use(paint.chain, { ...com, C: f.body.C, M: f.body.M, S: f.body.S, lift: f.lift }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 90); }
    f.over(); place.friends.forEach((q, i) => { if (q.own) { f.use(paint.jelly, { ...com, C: f.friends[i].C, S: q.size, ph: f.time * 1.3 + i * 2, on: f.lift[q.part], c: i === 1 ? [.75, .45, .85] : [.40, .75, .95] }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } });
    gl.depthMask(true);
  },
  front(f) { f.add(); f.use(f.paint.specks, { ...f.com, px: f.gl.drawingBufferHeight, size: .014, fall: .10, c: [.24, .32, .44] }); f.gl.bindVertexArray(f.none); f.gl.drawArrays(f.gl.POINTS, 0, 260); },
};
