// The bright reef: white sand, coral gardens, sunlight in nets.
import { GLASS, type Realm } from '../realm';
import type { Palette } from '../sky';
import { NET, SPECKS, waterAir, waterSky } from './water';

const LAND = `float hills(vec2 w){return smoothstep(.46,.74,nb(w*.045+.2).b);}
float land(vec2 q){vec2 w=q+vec2(0.,-go);float r=length(q*vec2(.62,.10));float m=hills(w)*smoothstep(.55,1.6,r);return -2.55+.55*nb(w*.022).r+m*(1.15+1.1*nb(w*.16).b+.35*nz(w*.61).g);}`;
const ground = `${GLASS}${NET}${LAND}
void main(){vec3 r=normalize(vec3(p/F,-1.))*V;float t=max(.4,(.9-cam.y)/min(r.y,-.02)),hit=0.;if(r.y>.06){o=vec4(0);return;}if(r.y>-.02)t=3.;vec3 q;
 for(int i=0;i<52;i++){q=cam+r*t;float h=q.y-land(q.xz);if(h<.012*t*.4){hit=1.;break;}t+=max(.05,h*.55);if(t>60.)break;}
 if(hit<.5){o=vec4(0);return;}
 vec2 w=q.xz+vec2(0.,-go),e=vec2(.09,0.);float h=land(q.xz);vec3 g=normalize(vec3(h-land(q.xz+e.xy),e.x,h-land(q.xz+e.yx)));
 float coral=smoothstep(.10,.45,hills(w)*smoothstep(.55,1.6,length(q.xz*vec2(.62,.10)))),k=nz(w*.095+.4).r,m=nz(w*.61).b,f=nz(w*1.9).g;
 vec3 sand=vec3(.86,.80,.66)*(.86+.2*f),a=mix(vec3(.66,.42,.30),vec3(.72,.34,.44),smoothstep(.35,.6,k));a=mix(a,vec3(.42,.36,.62),smoothstep(.58,.75,k));a=mix(a,vec3(.80,.66,.32),smoothstep(.62,.8,m));a*=.55+.9*f;
 vec3 al=mix(sand,a,coral);float df=max(0.,dot(g,normalize(sun+vec3(0.,1.2,0.))));vec3 c=al*(shade*.9+top*.35*g.y+mix(sunc,lit,.5)*df*(.55+net(w*.9)*1.1*exp(-t*.05)));c*=mix(1.,.62+.6*m,coral);
 float R=length(q.xz-song.xy),z=(R-song.z)/(.35+song.z*.1);c+=mix(sunc,vec3(1.,.85,.6),.5)*exp(-z*z)*song.w*.55;vec3 L=q-lamp;c+=al*vec3(1.,.62,.26)*night*1.5*exp(-dot(L,L)*.35);
 o=vec4(c,1.)*exp(-max(0.,t-3.)*.085);}`;

const stops: [number, Palette][] = [
  [0, { top: [.020, .085, .160], hor: [.012, .055, .110], sunc: [.26, .42, .55], lit: [.20, .36, .50], shade: [.012, .045, .090] }],
  [.30, { top: [.22, .30, .42], hor: [.10, .20, .33], sunc: [1, .62, .42], lit: [.80, .56, .50], shade: [.06, .13, .24] }],
  [.62, { top: [.42, .72, .74], hor: [.12, .42, .56], sunc: [1, .84, .56], lit: [.86, .92, .80], shade: [.09, .28, .40] }],
  [1, { top: [.46, .84, .88], hor: [.10, .50, .66], sunc: [1, .96, .80], lit: [.84, 1, .96], shade: [.08, .34, .48] }],
];
const FISH = [.20, 0, 6, .1] as const;

export const realm: Realm = {
  id: 'reef', sky: waterSky(.55, 1), ground, air: waterAir(.075, .75), more: { specks: SPECKS }, stops, veil: [.55, .92, .98],
  places: {
    focus: {
      carrier: { id: 'manta', name: 'manta', size: 3, swim: [.05, .72, 1.15, .06], seat: .08 },
      friends: [{ id: 'manta', name: 'little manta', size: 1, swim: [.05, .85, 1.6, .06], at: [1.12, .55, -1.7], part: 2 }],
      shoals: [{ id: 'clownfish', count: 14, size: .22, at: [-1.05, -.35, -1.9], spread: [.6, .4, .8], speed: .4, swim: FISH }],
      guest: { id: 'parrotfish', size: .55, way: 'dart', swim: FISH, side: 1 }, look: [0, 0, 0, 0],
    },
    deeperfocus: {
      carrier: { id: 'whaleShark', name: 'whale shark', size: 4, swim: [.17, .06, 1.0, .1], side: 1, seat: .06 },
      friends: [{ id: 'whaleShark', name: 'little whale shark', size: 1.4, swim: [.2, .06, 1.5, .1], side: 1, at: [1.1, .40, -1.7], part: 2 }],
      shoals: [{ id: 'tang', count: 22, size: .24, at: [-1.15, .3, -2.2], spread: [.7, .5, 1], speed: .35, swim: FISH }],
      guest: { id: 'tang', size: .5, way: 'dart', swim: FISH, side: 1 }, look: [0, 0, 0, 0],
    },
    uplift: {
      carrier: { id: 'turtle', name: 'turtle', size: 3, swim: [0, 1.0, 1.25, .2], seat: .04 },
      friends: [{ id: 'turtle', name: 'little turtle', size: .92, swim: [0, 1.1, 1.8, .2], at: [1.12, .45, -1.5], part: 2 }],
      shoals: [{ id: 'butterflyfish', count: 20, size: .25, at: [-1.1, .25, -2.1], spread: [.7, .55, .9], speed: .45, swim: FISH }],
      guest: { id: 'wrasse', size: .5, way: 'dart', swim: FISH, side: 1 }, look: [0, 0, 0, 0],
    },
    recovery: {
      carrier: { id: 'eagleRay', name: 'eagle ray', size: 3.2, swim: [.04, .66, 1.15, .06], seat: .10 },
      friends: [{ id: 'eagleRay', name: 'little eagle ray', size: 1.1, swim: [.04, .8, 1.7, .06], at: [1.1, .5, -1.6], part: 2 }],
      shoals: [{ id: 'silverside', count: 28, size: .24, at: [-1.15, .4, -2.3], spread: [.8, .4, 1], speed: .4, swim: FISH }],
      guest: { id: 'butterflyfish', size: .5, way: 'dart', swim: FISH, side: 1 }, look: [0, 0, 0, 0],
    },
  },
  front(f) { f.add(); f.use(f.paint.specks, { ...f.com, px: f.gl.drawingBufferHeight, size: .012, fall: .03, c: [.35, .42, .42] }); f.gl.bindVertexArray(f.none); f.gl.drawArrays(f.gl.POINTS, 0, 150); },
};
