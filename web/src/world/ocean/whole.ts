// The whole ocean in one picture: a cut through it, from the clouds down to the deep. The further the eye goes back, the more of it
// comes in, around the spot where you are: first the water about you, in the end everything. Forest to the left, reef to the right,
// under their edge the ice and the fire, below them the deep. Great animals cross it slowly, and a small light shows where you are.
import type { V3 } from '../math';
import { compile, type GL, type Paint, use, type Value } from '../ride/gl';
import { GLASS } from '../ride/realm';
import { realm as DEEP } from '../ride/realms/deep';
import { realm as KELP } from '../ride/realms/kelp';
import { realm as REEF } from '../ride/realms/reef';
import { realm as SKY } from '../ride/realms/clouds';
import { clamp, ease, mix, palette, type Palette } from '../ride/sky';
import { PLACES, wayTo } from './layers';
import { evening, moonlit } from './light';

/** Where each song is in the picture: from the left and from the top, 0..1. All names fit a phone, and the words below keep their room. */
export const SPOTS: Record<string, readonly [number, number]> = {
  wake: [.24, .085], ocean: [.69, .075], skipping: [.34, .150], move: [.78, .200],
  study: [.20, .315], relax: [.32, .375], rain: [.24, .437], nature: [.30, .500],
  focus: [.70, .305], uplift: [.80, .365], deeperfocus: [.68, .427], recovery: [.78, .490],
  ice: [.18, .570], fire: [.82, .575], sleep: [.29, .640], lullaby: [.71, .650], hibernation: [.38, .705], odyssey: [.72, .735],
};
/** How high the sea stands in the picture. */
const SEA = .262;
/** From where to where of `far` the picture comes in, and from where on it is all there is. */
const FROM = .22, FULL = .42;

/** How much of what you see is this picture, 0..1. */
export const share = (far: number): number => ease(clamp((far - FROM) / (FULL - FROM)));
/** Where a point of the ocean is in the picture. At a place it is the spot of that place, and between places it goes from one to the other. */
export function spotAt(x: number, y: number, z: number): [number, number] {
  let all = 0, u = 0, v = 0;
  for (const id in SPOTS) { const [dx, dz] = wayTo(id, x, z), k = 1 / (.02 + (dx * dx + dz * dz + ((PLACES[id].y - y) * 2.2) ** 2) ** 1.5); all += k; u += SPOTS[id][0] * k; v += SPOTS[id][1] * k; }
  return [u / all, v / all];
}
/** The way the eye goes: `c` your spot in the picture, `s` where it lies on the glass, `zoom` how much of the picture one glass holds. */
export interface Sight { c: readonly [number, number]; s: readonly [number, number]; zoom: number }
export function sightOf(far: number, c: readonly [number, number], from: readonly [number, number]): Sight {
  const t = ease(clamp((far - FROM) / (.92 - FROM))); return { c, s: [mix(from[0], c[0], t), mix(from[1], c[1], t)], zoom: mix(.34, 1, t) };
}
/** From the picture to the glass, -1..1 each way, up is more. */
export const onGlass = ({ c, s, zoom }: Sight, [x, y]: readonly [number, number]): [number, number] => [2 * (s[0] + (x - c[0]) / zoom) - 1, 1 - 2 * (s[1] + (y - c[1]) / zoom)];

const cut = `${GLASS}uniform vec3 Sk[5],Ke[5],Re[5],De[5];uniform vec4 view,disc;uniform float zoom,most;
float h1(float n){return fract(sin(n*91.7+3.1)*43758.5453);}
float h2(vec2 i){return fract(sin(dot(i,vec2(127.1,311.7)))*43758.5453);}
float fb(vec2 u){return nz(u).r*.50+nz(u*2.07+.31).g*.27+nz(u*4.3+.7).r*.15+nz(u*9.1+.2).g*.08;}
vec3 soften(vec3 c){float m=max(c.r,max(c.g,c.b));return m<.84?c:c*(.84+.18*(1.-exp(-(m-.84)/.18)))/m;}
// ---- the sky
/** How much of a heap of clouds is at u. \`b\`: where its flat foot is, \`t\`: how high it towers. */
float dome_(vec2 v,float n){float i=floor(v.x),d=0.;for(float k=-1.;k<=1.;k++){float r=h1(i+k+n),w=.62+.34*r;vec2 q=vec2(v.x-i-k-.5-(r-.5)*.5,v.y-(r-.6)*.5);d=max(d,1.-length(q/vec2(w,w*1.05)));}return d;}
float heap(vec2 u,float b,float t,float seed){float up=(b-u.y)/t,m=smoothstep(.36,.68,nb(vec2(u.x*.55+seed,seed*.7)).r*.8+nb(vec2(u.x*1.5+seed*2.,seed)).g*.2);vec2 v=vec2(u.x,b-u.y)/t+(nb(u*2.6+seed).rg-.5)*.34;
 float d=max(dome_(v*vec2(1.25,1.)+vec2(seed,-m*.42),seed),max(dome_(v*2.3+vec2(seed*2.,-m*1.45),seed+20.)*.62,dome_(v*4.1+vec2(seed*3.,-m*2.9),seed+40.)*.42))-(1.-m)*.75;
 d+=(nb(u*5.2+seed*3.).b-.5)*.20+(nb(u*11.+seed).b-.5)*.07;return min(d,(up+.03+(nb(u*2.2+seed).g-.5)*.16)*3.2);}
void clouds(inout vec3 c,vec2 u,vec2 S,float b,float t,float seed,float dim,float hazy){vec2 q=vec2(u.x+T*.0011*(1.+seed*.3),u.y);if(u.y<b-t*1.9||u.y>b+.03)return;float d=heap(q,b,t,seed);
 // Before the sun they are thin: it is always found.
 float near=exp(-dot(S-u,S-u)*16.),a=smoothstep(.0,.20,d)*(1.-.82*smoothstep(disc.w*2.3,disc.w*.9,length(S-u)));if(a<.004)return;
 vec2 l=normalize(S-u+vec2(0.,-.05));float d2=heap(q+l*t*.20,b,t,seed),up=clamp((b-u.y)/t,0.,1.),lit_=clamp(.50+(d-d2)*.62+up*.20,0.,1.);
 vec3 k=mix(mix(Sk[4]*.80+Sk[0]*.30,Sk[1],.30),Sk[3]*.76+Sk[2]*.36,smoothstep(.10,.95,lit_)*(.40+.60*smoothstep(0.,.8,up)));k+=Sk[2]*(.42*near+.10)*exp(-max(d,0.)*6.)*lit_;c=mix(c,mix(k*dim,Sk[1],hazy),a*(1.-hazy*.4));}
vec3 heaven(vec2 u,vec2 S){float v=clamp(u.y/${SEA.toFixed(3)},-.6,1.);vec3 c=mix(Sk[0],Sk[1],smoothstep(-.25,.92,v));float R=length((u-S)*vec2(1.,1.12));
 c+=Sk[2]*(1.-c*.6)*(.34*exp(-R*R*34.)+.24*exp(-R*7.));float ci=smoothstep(.42,.78,fb(u*vec2(.55,2.6)+vec2(T*.0006,.2)));c+=(Sk[3]*.5+Sk[2]*.25*exp(-R*5.))*ci*.30*(1.-c)*(1.-.7*night);
 if(night>.02){vec2 g=u*95.,i=floor(g),f=fract(g)-.5;float s=h2(i);f+=(vec2(h2(i+7.),h2(i+3.))-.5)*.6;c+=night*step(.93,s)*exp(-dot(f,f)*70.)*(.55+.45*sin(T*1.3+s*99.))*(1.-ci*.7)*smoothstep(1.,.5,v);}
 float r=length(u-S)/disc.w,on=smoothstep(1.,.80,r);vec3 day=mix(vec3(1.,.80,.50),vec3(1.,.97,.86),smoothstep(.45,.9,Sk[2].g));c=mix(soften(c),mix(day,vec3(.97,.95,.88)*(.82+.24*nz((u-S)*5.).r),disc.z),on*(1.-.35*ci));
 clouds(c,u,S,.250,.034,3.1,1.02,.46);clouds(c,u,S,.246,.058,1.7,1.,.22);clouds(c,u,S,.266,.074,5.3,.94,.0);return c;}
// ---- under water
/** The edge of the land under water, near and far, by how far it lies back. */
float shelf(float x,float X,float k){float h=abs(x-.5)*2.,side=step(.5,x),n=(nb(vec2(X*.9+k*3.7,k)).r-.5)*.075+(nb(vec2(X*2.9+k,k*2.)).g-.5)*.040+(nz(vec2(X*8.5,k+.4)).r-.5)*mix(.008,.018,side);return .552-.032*k+n+.58*pow(smoothstep(.74-.13*k,.02,h+n*1.6),1.7);}
/** The great plants: stems from the floor to the light, with a leaf to the left and one to the right all the way up. */
vec4 kelp(vec2 u,float x,float dp,float n,float seed,float soft,float low){vec4 all_=vec4(0);float id=floor(u.x*n+seed);
 for(float j=-1.;j<=1.;j++){float i=id+j,r=h1(i+seed*7.),at_=(i+.5+(r-.5)*.8-seed)/n;if(at_/asp>.50-.13*r||r<.10)continue;
  float X=u.x-at_-(sin(u.y*11.+T*.33+r*9.)*.0060+sin(u.y*27.-T*.41+r*4.)*.0016+(u.y-.4)*(r-.5)*.12),e=soft+.0005;
  for(float s=-1.;s<=1.;s+=2.){float y=u.y*n*(2.0+r*.8)+r*9.+s*.27,c=floor(y),k=fract(y),v=h1(c+i*3.+s),wl=(.22+.46*v)*step(.22,h1(c*3.+i+s*5.))/n*smoothstep(-.03,.06,dp),g=X*s,bend_=wl*(1.-pow(1.-k,2.4))*(.8+.2*sin(T*.8+c+r*7.)),th=.115*wl*pow(sin(3.14159*pow(k,.75)),.9)*(1.3-.5*k)+.0002;
   float leaf=smoothstep(e,-e*.6,abs(g-bend_)-th)*step(-e,g);if(leaf>all_.a*.8)all_=mix(all_,vec4(.35+.75*v*(1.-.5*k)+.25*s*(.5-r),k,r,1.),leaf);}
  float stem=smoothstep(e,-e*.6,abs(X)-.018/n);all_=mix(all_,vec4(.30,0.,r,1.),stem*.9*(1.-all_.a*.6));}
 all_.a*=smoothstep(low+.012,low-.004,u.y)*smoothstep(-.004,.010,dp);return all_;}
/** The land, lit from above: olive and gold where the forest stands, corals to the right. */
vec3 land_(vec2 u,float x,float e,float k){float side=smoothstep(.40,.60,x);vec4 a=nz(u*vec2(5.1,6.3)+k),b=nz(u*vec2(13.,15.)+k*2.);vec3 moss=mix(vec3(.16,.19,.07),vec3(.50,.40,.13),smoothstep(.35,.7,a.r*.6+b.g*.4));
 vec3 coral=mix(mix(vec3(.20,.24,.22),vec3(.86,.44,.38),smoothstep(.52,.70,a.g)),vec3(.90,.68,.32),smoothstep(.55,.72,b.r)*.7);coral=mix(coral,vec3(.52,.36,.62),smoothstep(.60,.75,a.b)*.6);
 vec3 L=exp(-max(0.,u.y-.60)*7.)*mix(Ke[3]*.85+Ke[2]*.55,Re[3]*.95+Re[2]*.45,side),A=mix(Ke[1],Re[1],side);return mix(moss,coral,side)*(L*(.95*exp(-e*34.)+.10)*(.55+.9*b.r)+A*.55*exp(-e*9.));}
vec3 deep_(vec2 u,float x){float v=clamp((u.y-.50)/.50,0.,1.);vec3 c=mix(De[1]*.95+De[0]*.15+vec3(.0,.010,.030),De[4]*.75+vec3(.002,.008,.022),smoothstep(.10,.85,v));c*=.86+.34*fb(u*vec2(.7,1.6)+vec2(T*.0009,-T*.0006));return c;}
vec3 water(vec2 u,float x,float dp,vec2 S,float line_){
 float w=(fb(vec2(u.x*.9+.3,u.y*1.4+T*.0008))-.5)*.34,b=smoothstep(.36,.64,x+w);
 vec3 K=mix(mix(Ke[0],Ke[3],.28)+Ke[2]*.10,Ke[1],smoothstep(.0,.13,dp)),B=mix(mix(Re[0],Re[3],.30)+Re[2]*.06,Re[1]*.95+Re[0]*.08,smoothstep(.0,.15,dp)),c=mix(K,B,b);
 // The light comes in from where the sun stands, in slow shafts that die away downwards.
 vec2 from=vec2(S.x,line_-.30);float an=(u.x-from.x)/(u.y-from.y),ra=smoothstep(.34,.80,nz(vec2(an*1.15+T*.0013,T*.0017)).r*.6+nz(vec2(an*3.1-T*.0021,.4)).g*.4),near=exp(-pow((u.x-S.x)*3.4,2.));
 c+=mix(Ke[3]*.35+Ke[2]*.60,Re[3]*.45+Re[2]*.35,b)*(ra*(.30+.45*near)+.16*near)*exp(-dp*7.5)*(1.-.5*night);
 // Just under the skin: the mirror, in long streaks.
 float m=smoothstep(.40,.74,nz(vec2(u.x*1.1/(dp*9.+.25)+T*.002,dp*17./(dp*5.+.2)-T*.006)).r);c+=mix(Ke[3]*.34+Ke[2]*.2,Re[3]*.42+Re[2]*.12,b)*m*exp(-dp*24.);
 vec3 far=c;
 // ---- the land lies back in the haze first, and then nearer
 float down=smoothstep(.19,.40,dp+w*.12),lx=((nb(vec2(u.y*1.35,.2+step(.5,x)*.4)).r-.5)*.34+(nb(vec2(u.y*4.3,.7+step(.5,x)*.2)).g-.5)*.10+(nz(vec2(u.y*12.,u.x)).b-.5)*.022)*smoothstep(.54,.64,u.y)*smoothstep(.03,.24,abs(x-.5)),X2=u.x+lx,x2=x+lx*2.,f2=shelf(x2,X2,2.),f1=shelf(x2,X2,1.),f0=shelf(x2,X2,0.);
 if(x<.60){vec4 p=kelp(u,x,dp,30.,.3,.0022,f2+.02);c=mix(c,mix(far*.62,vec3(.50,.36,.10)*Ke[3]+Ke[2]*vec3(.30,.18,.03)*p.x,.30*exp(-dp*6.)),p.a*.55);}
 c=mix(c,mix(far,land_(u,x,u.y-f2,.7),.30),smoothstep(-.003,.004,u.y-f2)*.85);
 if(x<.58){vec4 p=kelp(u+vec2(.013,0.),x,dp,19.,.8,.0013,f1+.02);c=mix(c,mix(far*.50,vec3(.62,.42,.10)*Ke[3]*.9+Ke[2]*vec3(.55,.33,.05)*p.x,.62*exp(-dp*4.5)),p.a*.80);}
 c=mix(c,mix(far*.8,land_(u,x,u.y-f1,.3),.60),smoothstep(-.002,.003,u.y-f1));
 // Small fish, a few hundred, that hold together and turn as one.
 for(float j=0.;j<2.;j++){vec2 o=vec2(asp*mix(.62,.86,j)+sin(T*.031+j*2.)*.05,mix(.415,.33,j)+sin(T*.047+j*4.)*.014),q=(u-o)*vec2(1.,1.9);float R=length(q);if(R>.07)continue;vec2 g=u*mix(118.,150.,j)+vec2(-T*.5+j*9.,sin(u.x*40.+T*.4)*.9),i=floor(g),f=fract(g)-.5;float r=h2(i+j*31.),t=.5*sin(T*.3+u.x*30.+j);f+=(vec2(r,h2(i+5.))-.5)*.62;f=vec2(f.x*cos(t)-f.y*sin(t),f.x*sin(t)+f.y*cos(t));
  c=mix(c,Re[3]*.62+Re[2]*.12,step(.34,r)*smoothstep(1.,.45,length(f*vec2(2.7,9.)))*smoothstep(.070,.030,R)*(.25+.55*h2(i+9.)));}
 c=mix(c,deep_(u,x),down);
 if(x<.52){vec4 p=kelp(u+vec2(.03,0.),x,dp,11.5,.1,.0010,f0+.02);c=mix(c,mix(far*.30,vec3(.78,.48,.10)*Ke[3]+Ke[2]*vec3(.80,.44,.06)*p.x,.85*exp(-dp*4.))*(1.-.8*down),p.a*.92*(1.-.55*down));}
 float e=u.y-f0,rock=smoothstep(-.0015,.002,e);vec3 g=land_(u,x,e,0.)*exp(-max(0.,u.y-.56)*8.5)*(1.-.25*down)+deep_(u,x)*(.30+.40*(1.-exp(-e*9.)));
 // ---- under the edge: to the left the ice, to the right the fire
 vec2 i0=(u-vec2(.035*asp/.462,.590))*vec2(1.,1.15),i1=(u-vec2(asp-.040,.612))*vec2(1.,1.1);float a0=length(i0),a1=length(i1),facet=abs(nz(u*vec2(7.,3.1)+vec2(u.y*2.,0.)).r-.5)*2.,vein=nz(u*vec2(4.3,6.1)).b;
 g+=vec3(.42,.78,.92)*(.16+.22*pow(1.-facet,5.)+.16*smoothstep(.5,.8,vein))*exp(-a0*a0*230.)*(.75+.25*sin(T*.3));
 float glow=(.82+.18*sin(T*.7+vein*9.)*sin(T*.43));g+=(vec3(1.,.42,.12)*(.50*exp(-a1*a1*330.)+.30*smoothstep(.60,.82,1.-abs(2.*nz(u*vec2(6.3,4.7)+vec2(0.,-T*.0012)).r-1.))*exp(-a1*a1*150.)))*glow;
 c=mix(c,g,rock);c+=(vec3(.20,.44,.56)*.42*exp(-a0*13.)+vec3(.62,.22,.06)*.46*exp(-a1*13.)*glow);
 // What drifts in the deep, each with a little light of its own.
 {vec2 q=u*46.+vec2(sin(T*.05)*.8,-T*.030),i=floor(q),f=fract(q)-.5;float r=h2(i+2.);f+=(vec2(h2(i+11.),h2(i+13.))-.5)*.7;c+=mix(vec3(.30,.60,.78),vec3(.55,.80,.70),h2(i+4.))*step(.80,r)*exp(-dot(f,f)*190.)*(.25+.55*pow(.5+.5*sin(T*.5+r*80.),3.))*smoothstep(.27,.42,dp);}
 return c;}
void main(){vec2 g=vec2(uv.x,1.-uv.y),m=view.xy+(g-view.zw)*zoom,u=vec2(m.x*asp,m.y),S=vec2(disc.x*asp,disc.y);
 float line_=${SEA.toFixed(3)}+.0026*sin(u.x*21.+T*.42)+.0014*sin(u.x*47.-T*.63)+(nz(vec2(u.x*1.3+T*.004,.3)).r-.5)*.006,dp=u.y-line_,e=.0012*zoom+.0004;vec3 c;
 if(dp<e){c=heaven(u,S);
  // Its skin seen from above, a narrow strip with the glitter of the sun.
  float back=smoothstep(-.020,-.016,dp);if(back>0.){float n=nz(vec2(u.x*1.6/(.45+30.*max(0.,dp+.020)),dp*46.+T*.012)).r,glit=exp(-pow((u.x-S.x)*(5.-60.*max(0.,dp+.018)),2.));vec3 s=mix(mix(Sk[1],Sk[0],.35)*.90,mix(Ke[0]+Ke[3]*.16,Re[0]+Re[3]*.16,smoothstep(.35,.65,m.x)),smoothstep(-.020,.002,dp)*.28);s+=Sk[2]*(glit*.75+.10)*smoothstep(.48,.66,n);c=mix(c,s,back);}
 }
 if(dp>-e){vec3 w=water(u,m.x,max(dp,0.),S,line_);c=mix(c,w,smoothstep(-e,e,dp));}
 c+=(Sk[3]*.42+Sk[2]*.20)*exp(-dp*dp/(e*e*2.6))*.40;
 // Down where the words are it is quiet.
 c*=1.-.30*smoothstep(.78,1.,g.y);c=soften(c);c+=(texture(N,gl_FragCoord.xy/256.).a-.5)/170.;o=vec4(c*most,most);}`;
const FILL = `out vec2 uv;uniform float asp;out vec2 p;void main(){vec2 q=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=q;p=(q*2.-1.)*vec2(asp,1.);gl_Position=vec4(q*2.-1.,1,1);}`;

/** Who crosses the picture: how long it is there in heights of the glass, how deep it goes, how fast (glasses a second) and from where. */
export interface Crosser { id: string; long: number; y: number; pace: number; from: number; swim: readonly [number, number, number, number]; side: number }
export const CROSS: readonly Crosser[] = [
  { id: 'humpback', long: .115, y: .118, pace: .0085, from: .30, swim: [.15, .12, .55, .1], side: 0 },
  { id: 'manta', long: .075, y: .345, pace: -.0125, from: .92, swim: [.03, .55, .9, .06], side: 0 },
  { id: 'spermWhale', long: .150, y: .612, pace: .0070, from: .34, swim: [.15, .10, .5, .1], side: 0 },
];
/** The kinds of a palette in the order the shader has them. */
const five = (p: Palette): Float32Array => new Float32Array([...p.top, ...p.hor, ...p.sunc, ...p.lit, ...p.shade]);

export class Whole {
  ready = false;
  private paint?: Record<'cut', Paint>; private from?: Promise<void>;
  constructor(private gl: GL, private none: WebGLVertexArrayObject) {}
  load(): Promise<void> { return this.from ??= compile(this.gl, { cut: [FILL, cut] }).then((p) => { this.paint = p; this.ready = true; }); }
  /** Where the sun or the moon stands in the picture: its height is the time, as everywhere. */
  sun(height: number): [number, number, number] { return [.565, mix(.178, .040, clamp(height)), .0195]; }
  /** Everything but the animals. `most`: how much of it covers what is there. */
  draw(com: Record<string, Value>, sight: Sight, light: number, awake: number, sun: number, moon: number, most: number): void {
    const { gl, paint } = this; if (!paint) return;
    const [x, y, r] = this.sun(sun), by = (p: Palette) => five(moonlit(p, light, awake));
    use(gl, paint.cut, com, { Sk: by(palette(light, SKY.places.ocean.stops ?? SKY.stops)), Ke: by(evening(palette(light, KELP.stops), light, 1)), Re: by(evening(palette(light, REEF.stops), light, 0)), De: by(palette(light, DEEP.stops)), view: [...sight.c, ...sight.s], zoom: sight.zoom, disc: [x, y, moon, r], most });
    gl.bindVertexArray(this.none); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /** The light an animal has at a height of the picture. */
  lightAt(light: number, [x, y]: readonly [number, number]): Palette {
    if (y < SEA) return palette(light, SKY.places.ocean.stops ?? SKY.stops);
    const a = palette(light, REEF.stops), b = palette(light, KELP.stops), d = palette(light, DEEP.stops), k = clamp((.62 - x) / .24), t = ease(clamp((y - .47) / .13));
    return Object.fromEntries((Object.keys(a) as (keyof Palette)[]).map((n) => [n, a[n].map((v, i) => mix(mix(v, b[n][i], k), d[n][i] * 1.25, t)) as V3])) as unknown as Palette;
  }
}
/** Once round the world is far: who swims out on one side comes back in on the other. */
export const crossing = (c: Crosser, time: number): number => { const w = 1.5, x = c.from + c.pace * time; return ((x + .25) % w + w) % w - .25; };
