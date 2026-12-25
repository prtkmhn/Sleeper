// The kelp forest: green and gold, tall plants on both sides, light between them.
import { GLASS, type Realm } from '../realm';
import type { Palette } from '../sky';
import { NET, SPECKS, waterAir, waterSky } from './water';

const LAND = `float land(vec2 q){vec2 w=q+vec2(0.,-go);return -2.75+.9*nb(w*.03).r+1.15*smoothstep(.45,.8,nb(w*.07+.3).b)*smoothstep(.5,1.8,abs(q.x))+.18*nz(w*.61).g;}`;
const ground = `${GLASS}${NET}${LAND}
void main(){vec3 r=normalize(vec3(p/F,-1.))*V;if(r.y>.03){o=vec4(0);return;}float t=r.y>-.03?3.:max(.4,(.2-cam.y)/r.y),hit=0.;vec3 q;
 for(int i=0;i<44;i++){q=cam+r*t;float h=q.y-land(q.xz);if(h<.006*t){hit=1.;break;}t+=max(.05,h*.6);if(t>40.)break;}
 if(hit<.5){o=vec4(0);return;}
 vec2 w=q.xz+vec2(0.,-go),e=vec2(.09,0.);float h=land(q.xz);vec3 g=normalize(vec3(h-land(q.xz+e.xy),e.x,h-land(q.xz+e.yx)));float f=nz(w*.61).b,k=nz(w*1.9).g;
 vec3 al=mix(vec3(.40,.38,.28),vec3(.40,.24,.26),smoothstep(.45,.7,f))*(.6+.8*k);float df=max(0.,dot(g,normalize(sun+vec3(0.,1.2,0.))));
 vec3 c=al*(shade*1.1+top*.3*g.y+mix(sunc,lit,.5)*df*(.35+net(w*.8)*1.2));float R=length(q.xz-song.xy),z=(R-song.z)/(.35+song.z*.1);c+=mix(sunc,vec3(1.,.85,.6),.5)*exp(-z*z)*song.w*.5;
 vec3 L=q-lamp;c+=al*vec3(1.,.62,.26)*night*1.5*exp(-dot(L,L)*.35);o=vec4(c,1.)*exp(-max(0.,t-3.)*.12);}`;

/** One plant is a ribbon that always faces you: a stem with floats and long leaves, all moving with the swell. */
const COUNT = 64, DEEP = 40;
const PLANT: [string, string] = [
  `uniform vec3 cam;uniform mat3 V;uniform float F,asp,go,T;out vec2 q;out float id,far;out vec3 w;float h(float n){return fract(sin(n*12.9898)*43758.5453);}
void main(){float n=${COUNT}.,L=${DEEP}.,k=go*n/L,i=float(gl_InstanceID);id=mod(i-floor(k),n*25.);float z=-L+4.2+(i+fract(k))/n*L,s=h(id)<.5?-1.:1.,x=s*(1.55+5.5*pow(h(id+.3),1.3)*(.35+.65*smoothstep(3.,-14.,z)));
 float v=float(gl_VertexID>>1)/16.,e=float(gl_VertexID&1)*2.-1.,y=-2.9+v*10.5;float b=(.22*sin(T*.5+y*.55+id)+.10*sin(T*.83+y*1.1+id*2.))*smoothstep(0.,.35,v);
 w=vec3(x+b+e*.62,y,z);q=vec2(e*.62,v*10.5);vec3 c=V*(w-cam);far=-c.z;gl_Position=vec4(c.x*F/asp,c.y*F,-c.z*1.002-.2002,-c.z);}`,
  `in vec2 q;in float id,far;in vec3 w;out vec4 o;uniform float T;uniform vec3 sun,sunc,lit,hor,shade,top,cam;float h(float n){return fract(sin(n*12.9898)*43758.5453);}
void main(){float a=0.,s=0.;for(int j=-1;j<=1;j++){float c=floor(q.y*2.1)+float(j),e=h(c+id*7.)<.5?-1.:1.,y=q.y-(c+.5)/2.1,x=q.x*e;float d=.14*sin(T*.9+c*1.7+id),l=.40+.18*h(c+id);
 float m=x/l,u=y+x*(.55+d)-.07*sin(m*5.+T+c);float k=m<0.||m>1.?0.:smoothstep(.085*sqrt(m)*(1.-m*m)+.004,.0,abs(u)-.0);k=smoothstep(.0,.45,k);if(k>a){a=k;s=m*.5+.5*smoothstep(.02,.0,abs(u));}
 float b=length(vec2((x-.035)*1.,y*.7))/.030;a=max(a,smoothstep(1.1,.8,b));}
 float st=smoothstep(.017,.010,abs(q.x));a=max(a,st);float near=smoothstep(1.2,2.6,far);a*=near;if(a<.01)discard;
 vec3 e=normalize(w-cam);float through=pow(max(0.,dot(e,sun)),3.);vec3 al=mix(vec3(.30,.28,.09),vec3(.50,.42,.13),s);vec3 c=al*(shade*1.2+top*.5+mix(sunc,lit,.4)*(.35+1.6*through)*smoothstep(-2.5,4.,w.y));
 c=mix(c,hor,1.-exp(-max(0.,far-3.)*.105));o=vec4(c,1.)*a;}`,
];
const stops: [number, Palette][] = [
  [0, { top: [.030, .090, .095], hor: [.014, .050, .058], sunc: [.32, .44, .42], lit: [.22, .36, .34], shade: [.012, .038, .044] }],
  [.30, { top: [.34, .30, .18], hor: [.14, .19, .15], sunc: [1, .60, .30], lit: [.82, .58, .34], shade: [.06, .11, .09] }],
  [.62, { top: [.62, .66, .32], hor: [.22, .38, .27], sunc: [1, .84, .44], lit: [.94, .90, .58], shade: [.10, .21, .16] }],
  [1, { top: [.66, .82, .52], hor: [.22, .47, .39], sunc: [1, .95, .68], lit: [.90, 1, .78], shade: [.10, .27, .23] }],
];
const FISH = [.20, 0, 6, .1] as const, SEAL = [.13, .16, 1.5, .06] as const;

export const realm: Realm = {
  id: 'kelp', sky: waterSky(.75, .75), ground, air: waterAir(.085, .7), more: { plant: PLANT, specks: SPECKS }, stops, veil: [.70, .95, .80],
  places: {
    study: {
      carrier: { id: 'seal', name: 'seal', size: 3.1, swim: SEAL, side: 1, seat: .06 },
      friends: [{ id: 'seal', name: 'pup', size: 1.15, swim: [.16, .2, 2.2, .06], side: 1, at: [1.05, .45, -1.5], part: 2 }],
      shoals: [{ id: 'garibaldi', count: 12, size: .26, at: [-1.05, .2, -1.9], spread: [.6, .5, .8], speed: .35, swim: FISH }],
      guest: { id: 'sardine', size: .45, way: 'dart', swim: FISH, side: 1 }, look: [0, 0, 0, 0],
    },
    relax: {
      carrier: { id: 'seaOtter', name: 'sea otter', size: 3.1, swim: [.15, .06, 1.4, .1], seat: .06 },
      friends: [{ id: 'seaOtter', name: 'little otter', size: 1.15, swim: [.2, .08, 2.1, .1], at: [1.05, .45, -1.5], part: 2 }],
      shoals: [{ id: 'silverside', count: 24, size: .24, at: [-1.1, .3, -2], spread: [.7, .5, .9], speed: .35, swim: FISH }],
      guest: { id: 'batRay', size: .9, way: 'dart', swim: [.04, .8, 2, .06] }, look: [0, 0, 0, 0],
    },
    rain: {
      carrier: { id: 'seal', name: 'seal', size: 3.1, swim: SEAL, side: 1, seat: .06 },
      friends: [{ id: 'seal', name: 'pup', size: 1.15, swim: [.16, .2, 2.2, .06], side: 1, at: [1.05, .45, -1.5], part: 2 }],
      shoals: [{ id: 'rockfish', count: 12, size: .27, at: [-1.05, 0, -1.9], spread: [.6, .5, .8], speed: .25, swim: FISH }],
      guest: { id: 'rockfish', size: .5, way: 'dart', swim: FISH, side: 1 }, look: [1, 0, 0, 0],
      stops: stops.map(([at, p]) => [at, { top: [p.top[0] * .55, p.top[1] * .72, p.top[2] * .95], hor: [p.hor[0] * .6, p.hor[1] * .76, p.hor[2] * 1.05], sunc: [p.sunc[0] * .5, p.sunc[1] * .62, p.sunc[2] * .8], lit: [p.lit[0] * .6, p.lit[1] * .72, p.lit[2] * .9], shade: [p.shade[0] * .7, p.shade[1] * .8, p.shade[2] * 1.05] }]),
    },
    nature: {
      carrier: { id: 'seaLion', name: 'sea lion', size: 3.1, swim: [.05, .62, 1.3, .08], seat: .04 },
      friends: [{ id: 'seaLion', name: 'little sea lion', size: 1.15, swim: [.06, .75, 1.9, .08], at: [1.05, .45, -1.5], part: 2 }],
      shoals: [{ id: 'silverside', count: 28, size: .24, at: [-1.1, .35, -2.1], spread: [.8, .5, 1], speed: .45, swim: FISH }],
      guest: { id: 'garibaldi', size: .5, way: 'dart', swim: FISH, side: 1 }, look: [0, 0, 0, 0],
    },
  },
  bodies(f) { f.over(); f.gl.depthMask(false); f.use(f.paint.plant, f.com); f.gl.bindVertexArray(f.none); f.gl.drawArraysInstanced(f.gl.TRIANGLE_STRIP, 0, 34, COUNT); f.gl.depthMask(true); },
  front(f) { f.add(); f.use(f.paint.specks, { ...f.com, px: f.gl.drawingBufferHeight, size: .012, fall: .03, c: [.40, .40, .26] }); f.gl.bindVertexArray(f.none); f.gl.drawArrays(f.gl.POINTS, 0, 170); },
};
