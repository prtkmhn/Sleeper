// The water of the one ocean, and all that is painted in it: the light, the floor, the skin of the sea from below and from above,
// the great plants, the stream you swim in. You look along -z whichever way you swim: the sea turns around you, so everything asks `place` where it is.
import { swap } from './swap';
import { COMMON, GLASS } from '../ride/realm';
import { realm as KELP } from '../ride/realms/kelp';
import { realm as REEF } from '../ride/realms/reef';
import { body } from '../ride/shaders';
import { ABYSS, BEDS, DUNE, EMBER, MEADOW } from './beds';
import { groundSource } from './ground';
import { FARAWAY, PEARL, STALK, VISTA } from './vista';
import { GUST, STIR } from './weather';

/** The ride sees a hundred metres far, the ocean to its edge: the same shaders with a depth that never ends. */
export const endless = (src: string) => src.replaceAll('-v.z*1.002-.2002', '-v.z-.2').replaceAll('-e.z*1.002-.2002', '-e.z-.2').replaceAll('-A.z*1.002-.2002', '-A.z-.2').replace('.2002/(2.002-2.*d)', '.2/max(1e-5,2.-2.*d)');
/** `at`: where you are, metres east and south. `face`: cosine and sine of the way you look. `kel`: how much of a forest it is where you are.
 *  `realm`: the depth the light is meant for, and how much of all this is the deep, the ice and the fire (below.ts).
 *  `thin`: 1 close by; less the further you have pulled back, or nothing would be left to see. `spin`: the angle itself. `flow`: how strong the stream is, 0..1. */
export const SEA = `uniform vec4 tideway;uniform float rise;uniform float dusk;uniform vec2 at,face,midst;uniform float kel,thin,spin,flow;uniform vec4 realm,shore[10];${groundSource('uniform float basin;')}
vec2 abroad(vec2 d){return vec2(face.x*d.x-face.y*d.y,face.y*d.x+face.x*d.y);}
vec2 inward(vec2 d){return vec2(face.x*d.x+face.y*d.y,face.x*d.y-face.y*d.x);}
vec2 place(vec3 w){return abroad(w.xz)+at;}
const float TAU=6.2831853;
// How far the slow swell has pushed the water here, and how fast it pushes now.
vec2 surge(vec2 q){float a=T*.80-q.x*.232478+q.y*.100531,b=T*1.13+q.x*.307876+q.y*.069115;return vec2(.74*sin(a)+.30*sin(b),.74*cos(a)+.30*cos(b));}
float roll(vec2 u){return sin(u.y*.496372+u.x*.169646-T*.78+3.*nz(u*.009).r)*.6+sin(u.y*.289027-u.x*.232478-T*.55)*.4;}
// The moving mound of water above the back just before it breaks through.
float moundAt(vec2 u){vec2 d=inward(u-at);d.y+=.72;return rise*exp(-.83*d.x*d.x-.39*d.y*d.y);}
float swell(vec2 u){vec2 v=u+2.6*(nz(u*.014+vec2(0.,T*.004)).rg-.5);return .48*moundAt(u)+roll(u)*.40+.16*sin(v.y*1.256637-v.x*.339292-T*1.25)+.10*sin(v.y*2.073451+v.x*.948761-T*1.62)+.80*(nz(v*vec2(.041,.070)+vec2(-T*.0090,T*.0230)).g-.5)+.74*(nz(v*vec2(.127,.211)+vec2(T*.0170,T*.0370)).r-.5);}
vec4 show(vec3 v,float F,float asp){return vec4(v.x*F/asp,v.y*F,-v.z-.2,-v.z);}
${STIR}`;
/** Where the glass itself dips into the sea there is a line across it: below it you still look through water. 1 above, -1 below. */
export const LINE = `float line(vec2 p){if(abs(cam.y-UP)>.62)return sign(cam.y-UP);vec3 w=cam+vec3(p/F,-1.)*V*.5;vec2 q=place(w);return w.y-UP-.115*rise*exp(-p.x*p.x*8.)-.045*sin(q.x*3.1+T*2.1)-.035*sin(q.y*4.3-T*1.7)-.05*(nz(q*.19+T*.02).r-.5);}
`;

const FALL = `normalize(sun+vec3(0.,1.15,.1))`;
/** Open water in a direction, the light that falls on something in it, and the water between you and it. */
export const AIR = `${SEA}${VISTA}
// Where the leaves on the surface let the light through.
float gap(vec2 q){vec2 s=q+vec2(surge(q).x*.55,0.);float m=L0(s*.037+vec2(T*.0008,0.)).b*.72+L0(s*.091+.3).r*.34;return smoothstep(.50,.72,m)*(.80+.20*sin(T+q.x*.36+q.y*.301593));}
float shafts(vec3 r,float t,vec3 from){vec3 b=${FALL};vec2 o=place(from+b/b.y*(UP-from.y)),d=abroad(r.xz-b.xz/b.y*r.y);float l=max(.04,length(d)),s=0.;d/=l;if(r.y>.01)t=min(t,(UP-from.y)/r.y);
 for(int i=0;i<3;i++){float R=i==0?4.:i==1?9.:17.,k=R/l;s+=clamp((t-k)*.25+.5,0.,1.)*exp(-k*.055)*smoothstep(.40,.66,L0((o+d*R)*.037+vec2(T*.0008,0.)).b);}float a=atan(d.x,-d.y);
 return s*(.18+.95*smoothstep(.36,.66,L0(vec2(a*.62+T*.0021,.37+T*.0017)).b*.6+L0(vec2(a*1.7-T*.003,.81+T*.002)).r*.4));}
vec3 water(vec3 r){if(vista.x>.5)return dream(r);float u=max(r.y,0.),d=max(dot(r,sun),0.),s=max(dot(normalize(vec3(r.x,0.,r.z)),normalize(vec3(sun.x,0.,sun.z))),0.);
 vec3 c=mix(hor,top,1.-exp(-u*u*6.-u*.45));c=mix(c,shade,smoothstep(.03,-.50,r.y)*.70);c*=mix(vec3(1.),vec3(.70,.92,1.10),dusk*(1.-s)*.8);return c+(sunc*(.055+.13*dusk)+lit*.045)*pow(s,6.)*(1.-.6*smoothstep(0.,-.4,r.y))+sunc*(pow(d,9.)*.13+pow(d,40.)*.12);}
vec3 water(vec3 r,float s){s*=s;return water(r)+mix(sunc,lit,.3)*s/(1.+2.2*s)*.60*kel*smoothstep(-.8,.30,r.y)*(.40+.60*max(0.,dot(r,sun)));}
float net(vec2 q){vec2 a=q*.11+vec2(T*.0060,T*.0043),b=q*.13-vec2(T*.0052,-T*.0061);float l=clamp(1.-abs(L0(a).b+L0(b+.37).b-1.)*5.,0.,1.);return l*l;}
// Light folded by the waves above: a fine web that drifts, never the same twice.
float web(vec2 q){vec2 j=vec2(nz(q*.09+vec2(T*.0090,0.)).r,nz(q*.09+vec2(.5,T*.0110)).g)*1.5;float a=nz((q+j)*.128+vec2(T*.0070,T*.0090)).r,b=nz((q.yx-j)*.157-vec2(T*.0080,-T*.0060)).g,l=abs(a-b);return exp(-l*l*320.)+.45*exp(-l*l*40.);}
float dapple(vec2 q,float far){vec2 j=vec2(nz(q*.09+vec2(T*.011,0.)).r,nz(q*.09+vec2(.5,T*.013)).g)*1.3;float a=nz((q+j)*.128+vec2(T*.0125,T*.0170)).r,b=nz((q.yx-j)*.157-vec2(T*.0150,-T*.0092)).g,l=abs(a-b);return (.60*exp(-l*l*150.)+.50*exp(-l*l*20.)+.85*web(q*1.31+3.)-.46)*exp(-max(0.,far-3.5)*.052);}
${GUST}// The light loses its red first, and then the rest, the deeper it falls.
vec3 sunk(float y){return exp(-max(0.,realm.x-y)*vec3(.125,.052,.034)+realm.y*clamp(y-realm.x,0.,12.)*vec3(.015,.028,.036));}
vec2 above(vec3 w){vec3 b=${FALL};return place(w+b/b.y*(UP-w.y));}
vec3 beam(vec3 w){vec2 q=above(w);float g=mix(.55,gap(q),kel);return mix(sunc,lit,.3)*vec3(1.10,1.,.90)*(.30+g*(.66+1.2*net(q*1.4))*smoothstep(-9.,3.,w.y))*sunk(w.y);}
vec3 soft(float y){float up=.5+.5*y;vec3 c=mix(shade,hor,.6)*(.45+.55*up)+top*.40*up*up;return mix(vec3(dot(c,vec3(.33))),c,.55);}
// Where the ground is warm round the fire.
float heat(vec2 q){return smoothstep(.40,.14,abs(nz(q*.013+.11).r-.5)*2.6+.35*(nz(q*.041+.53).g-.5));}
// In a world with a country of its own: a wide soft light that wraps round everything, pools of it that wander slowly, and the lamps.
vec3 softDay(vec3 w,vec3 g,float ao){float up=.5+.5*g.y;vec3 L=${FALL};vec2 q=above(w)-tideway.xy*.26;float df=clamp(dot(g,L)*.62+.38,0.,1.),pool=smoothstep(.34,.70,L0(q*.031+vec2(T*.0011,T*.0008)).r),n=web(q*.42)*smoothstep(0.,.8,g.y);
 vec3 amb=mix(mix(shade,hor,.38),mix(mix(top,hor,.5),lit,.34),up);return (amb*(.62+.30*up)*mix(.34,1.,ao)+mix(sunc,lit,.42)*df*(.34+.40*pool+.42*n*pool+(shore[4].z>0.?shore[4].z*web(q*.93)*smoothstep(.05,.85,g.y)*exp(-max(0.,length(w-cam)-7.)*.055):0.))*mix(.5,1.,ao))+warmth(w,g);}
vec3 day(vec3 w,vec3 g,float ao){if(vista.x>.5)return softDay(w,g,ao);float far=length(w-vec3(0.,1.9,5.1)),up=.5+.5*g.y;vec3 L=${FALL};float df=clamp(dot(g,L)*.82+.18,0.,1.);
 vec2 q=above(w)-tideway.xy*.26;float wave=roll(q),cloud=(.96+.20*wave)*mix(1.,.42+.85*gap(above(w)),kel),n=dapple(q,far)*smoothstep(-.1,.7,g.y)*(1.+.45*wave)*exp(min(0.,w.y+5.)*.13);
 // Down there the light falls in slow wide pools.
 if(realm.z>.01)cloud=mix(cloud,.40+1.15*(1.-floes(above(w))),realm.z);
 if(realm.y>0.)cloud=mix(cloud,.30+.95*smoothstep(.36,.68,L0(q*.031+vec2(T*.0013,T*.0009)).r),realm.y);
 vec3 sky_=mix(mix(top,lit,.72),vec3(dot(lit,vec3(.34,.33,.33))),.35)*.56,sea=mix(shade*1.15,sky_,up),low_=mix(vec3(.10,.09,.065)*lit,shade,.4)*(1.-up)*.9;
 return ((sea+low_)*mix(vec3(1.),vec3(.80,1.,1.22),dusk)*mix(.22,1.,ao)+mix(sunc,vec3(dot(sunc,vec3(.4,.4,.2))),.55-.35*dusk)*(1.+.25*dusk)*df*cloud*(vec3(1.12,1.08,1.02)+n*vec3(.80,.82,.76))*mix(.45,1.,ao))*sunk(w.y)*(1.+1.9*realm.y);}
#define DEEP (mix(hor,top,.6)*vec3(.35,.80,.95)+lit*vec3(.0,.05,.06))
// The nearest things are whole, the far ones are only a tone of the water, and what lies low goes first.
vec4 softAir(vec3 c,vec3 w,vec3 cam,float A){float hot=max(c.r,max(c.g,c.b));c/=1.+max(0.,hot-.78)*.75;vec3 v=w-cam;float t=length(v);v/=t;float f=max(0.,t-5.2)*thin;f*=.027+.026*vista.w*exp(-max(0.,w.y-bedY()-.6)*.42);return vec4(mix(dream(v),c,exp(-f-f*f*.10)),1.)*A;}
vec4 air(vec3 c,vec3 w,vec3 cam,float A){if(vista.x>.5)return softAir(c,w,cam,A);float hot=max(c.r,max(c.g,c.b));c/=1.+max(0.,hot-mix(.95,.34,realm.y))*mix(.70,.85,realm.y);vec3 v=w-cam;float t=length(v),wet=t;v/=t;
 // Only the water in between counts: from above you look through a few metres of it.
 if(cam.y>UP)wet=t*clamp((UP-w.y)/max(.01,cam.y-w.y),0.,1.);else if(w.y>UP)wet=t*clamp((UP-cam.y)/(w.y-cam.y),0.,1.);
 float f=max(0.,wet-4.6*step(cam.y,UP))*mix(thin,1.,step(UP,cam.y)*.55);c*=exp(-f*mix(mix(vec3(.050,.011,.009),vec3(.020,.007,.014),kel),vec3(.004),realm.w));
 vec3 b=cam.y>UP?DEEP:kel>.02?water(v,shafts(v,min(t,40.),cam)):water(v);return vec4(mix(b,c,exp(-f*(cam.y>UP?.052:mix(mix(.044,.050,kel),.030,realm.y)))),1.)*A;}
`;
/** For the parts of the reef and the forest that already exist: the same shaders, told to look where they are in the one sea. */
const FLOORS = swap(REEF.floor!, ['vec3 floor_(', 'vec3 sandy('], ['smoothstep(1.9,5.4,abs(q.x)+(a.r-.5)*3.6+(b.g-.5)*1.4)', 'smoothstep(.12,.62,lane(q)+(a.r-.5)*.45+(b.g-.5)*.2)'], ['q.x*1.3', 'q.x*1.300619'])
  + swap(KELP.floor!, ['vec3 floor_(', 'vec3 rocky(']) + BEDS + DUNE + MEADOW;

/** The floor in rings around you, each twice as coarse as the one inside it. Where two rings meet, the finer one lies down on the other. */
export const RING = 18;
/** Those rings, the finest first. `midst`: the middle of them. `steep`: at the walls of the canyon there is one more, twice as fine, so that a wall does not break into long strips before the eye. */
export function ringsOf(dist: number, tier: number, midst: readonly number[], steep: boolean): { ends: number; cell: number; hole: number[] }[] {
  const first = Math.max(0, Math.floor(Math.log2(dist / 14))), more = steep && !first ? 1 : 0, cell0 = .5 * 2 ** (first - more), n = (tier > 1 ? 4 : 5) + more;
  return Array.from({ length: n }, (_, i) => { const cell = cell0 * 2 ** i; return { ends: RING * cell0 * 2 ** (n - 1), cell, hole: i ? [Math.floor(midst[0] / cell) * cell, Math.floor(midst[1] / cell) * cell, RING * cell / 2, 0] : [0, 0, -1, 0] }; });
}
const floor: [string, string] = [`uniform vec3 cam;${COMMON}${SEA}uniform float asp,F,baseCell;uniform mat3 V;out vec3 w,n;out vec2 q;flat out vec3 hole;
void main(){const float R=${RING}.;int v=gl_VertexID;
 // One instanced draw, each group of 2R strips at double the spacing.
 float row=float(gl_InstanceID),band=floor(row/(2.*R)),cell=baseCell*exp2(band);
 hole=vec3(floor(midst/cell)*cell,band<.5?-1.:(R*.5-.08)*cell); // the two rings overlap by a hand, or the seam shows as a dotted line
 float u=mod(row,2.*R),k=float(v>>1);vec2 g=vec2(k,u+float(v&1))-R,m=abs(g);float e=max(m.x,m.y),t=smoothstep(.70,.96,e/R);
 vec2 o=floor(midst/(cell*2.))*2.;m=abs(o+g-midst/cell);t=smoothstep(.62,.90,max(m.x,m.y)/R);g-=fract(g*.5)*2.*sign(g+.001)*t;g=mix(g,floor(g*.5+.5)*2.,step(R-.5,e));q=(o+g)*cell;float h=land(q);float s=max(.18,cell*.5);n=vec3(h-land(q+vec2(s,0.)),s,h-land(q+vec2(0.,s)));
 n.xz=inward(n.xz);vec2 p=inward(q-at);w=vec3(p.x,h,p.y);gl_Position=show(V*(w-cam),F,asp);}`,
`in vec3 w,n;in vec2 q;out vec4 o;uniform vec3 cam;flat in vec3 hole;uniform float ends,fine,clearing;${COMMON}${AIR}${FLOORS}
void main(){vec2 c_=abs(q-hole.xy);if(max(c_.x,c_.y)<hole.z)discard;vec3 g=normalize(n);float far=length(w-cam),k=smoothstep(.30,.70,wood(q)+.5*(nz(q*.053).r-.5));vec3 a=vec3(0.),b=a,g1=vec3(abroad(g.xz),g.y).xzy,g2=g1;
 bool ashore=shore[5].w>.5;if(ashore){a=b=meadow(q,g1,far*thin);g2=g1;}else{
 if(k<.99)a=sandy(w,q,g1,far*thin);if(k>.01)b=rocky(w,q,g2,far*thin);a=max(vec3(0.),mix(vec3(dot(a,vec3(.33))),a,1.45))*1.40;a=mix(vec3(dot(a,vec3(.33))),a,.86);a.g-=.80*max(0.,a.g-max(a.r*.80,a.b));b.g-=.60*max(0.,b.g-max(b.r*.86,b.b));}vec3 al=mix(a,b,k);
 // Where it falls away, and what lies below: rock on the walls, silt on the bed, frost under the ice, lava round the fire.
 vec3 hot=vec3(0.);vec2 isle=isles(q);float wall=max(smoothstep(-7.,-12.,w.y+4.*(nz(q*.047).r-.5)),smoothstep(.86,.66,g.y)*smoothstep(-2.7,-4.1,w.y)),bed=smoothstep(-39.,-44.,w.y+3.*(nz(q*.063).g-.5))*smoothstep(.70,.86,g.y),cold=isle.x*(1.-wall);if(basin>3.5&&basin<4.5){wall=0.;cold=1.;}if(ashore)wall=0.;
 if(wall>.01){vec3 g3=g1,c3=vec3(0.);if(bed<.99)c3=cliff(w,q,g3,far*thin,k)*(1.-.45*isle.y);if(bed>.01){vec3 g4=g1,c4=vec3(0.);if(vista.x>.5)c4=dune(q,g4,far*thin);else if(isle.y<.99){c4=silty(w,q,g4,far*thin);c4=mix(vec3(dot(c4,vec3(.33))),c4,.55)*1.15;}if(isle.y>.01){vec3 g5=g1,c5=lava(w,q,g5,far*thin,isle.y,hot);c4=mix(c4,c5,isle.y);g4=mix(g4,g5,isle.y);hot*=isle.y*bed*wall;}c3=mix(c3,c4,bed);g3=mix(g3,g4,bed);}al=mix(al,c3,wall);g1=mix(g1,g3,wall);g2=mix(g2,g3,wall);}
 if(cold>.01){vec3 g3=vec3(abroad(g.xz),g.y).xzy;vec3 c4=frosty(w,q,g3,far*thin);if(vista.x>.5)c4*=mix(vec3(.50,.66,.78),vec3(.98,.80,.76),smoothstep(.44,.70,nz(q*.021+.3).r*.7+nz(q*.083).g*.3));al=mix(al,c4,cold);g1=mix(g1,g3,cold);g2=mix(g2,g3,cold);}
 if(fine>.5&&wall+cold<.9&&far<11.&&!ashore){vec3 g3=mix(g1,g2,k);close_(q,far,1.-smoothstep(.12,.62,lane(q)+(nz(q*.05).r-.5)*.5),k,al,g3);g1=g2=mix(g3,mix(g1,g2,k),wall);}
 // From high up it is a garden: the colours of what grows there, patch by patch, and the sand bright between them.
 float high=step(UP,cam.y)*smoothstep(12.,70.,far);if(high>0.){float s=smoothstep(.12,.62,lane(q)+(nz(q*.05).r-.5)*.5),h1=nz(q*.031).b,h2=nz(q*.011+.4).r;vec3 r_=mix(mix(vec3(.92,.30,.30),vec3(1.,.55,.16),smoothstep(.40,.60,h1)),vec3(.52,.26,.72),smoothstep(.52,.62,h2)*.85);r_=mix(r_,vec3(.16,.55,.38),smoothstep(.54,.64,nz(q*.047+.2).g)*.75);float heads=smoothstep(.44,.58,nz(q*.171).r*.55+nz(q*.41).g*.45);heads=mix(heads,smoothstep(.40,.62,nz(q*.067).r*.6+nz(q*.171).g*.4),smoothstep(60.,220.,far));r_=mix(vec3(.20,.34,.30),r_,heads);
  al=mix(al,mix(mix(vec3(.78,.90,.80)*(.85+.3*nz(q*.02).b),r_,s),vec3(.17,.17,.07)*(.6+.9*h1),k),high*.80*(1.-wall)*(1.-cold));}
 g=normalize(mix(g1,g2,k));g.xz=inward(g.xz);
 vec3 c=al*day(w,g,1.);float R=length(w.xz-song.xy),i=(R-song.z)/(.35+song.z*.1);c+=mix(sunc,vec3(1.,.85,.6),.5)*exp(-i*i)*song.w*.40;vec3 L=lamp-w;c+=al*vec3(1.,.62,.26)*(.2+1.6*night)*exp(-dot(L,L)*.22);c+=hot;
 if(realm.y>.01&&wall>.01){float s=smoothstep(.72,.55,g1.y),e=step(abs(g1.x),abs(g1.z)),k_=exp(-i*i)*song.w;vec2 u=s>.5?(e>.5?vec2(q.x,w.y):vec2(q.y,w.y)):q;vec3 l_=lights(u*.8,far,k_);if(soil[0].w>0.)l_=mix(l_,pearl.rgb*dot(l_,vec3(.9)),.8);c+=l_*realm.y*wall*(1.-isle.y);c+=al*vec3(1.,.46,.17)*isle.y*realm.y*exp(-max(0.,w.y+45.)*.13)*(.35+1.1*heat(q));}
 o=air(c,w,cam,1.);if(clearing<1.)o.rgb=mix(water(normalize(w-cam)),o.rgb,pow(clearing,1.+min(2.,.055*far)));if(cam.y>UP)o.rgb=mix(o.rgb,DEEP,smoothstep(.52,.94,max(abs(w.x),abs(w.z))/ends));}`];

/** What stands on the floor: where and how large comes with every single one. */
const prop: [string, string] = [`layout(location=0) in vec3 P;layout(location=1) in vec3 Q;layout(location=2) in vec2 U;layout(location=3) in vec3 X;layout(location=4) in vec4 A;layout(location=5) in vec4 B;uniform vec3 cam;${COMMON}${SEA}
uniform mat3 V;uniform float asp,F,sway;flat out float kin;out vec3 n,q,w,sx;out vec2 su;out mat3 ax;invariant gl_Position;
void main(){float c=cos(B.x),d=sin(B.x),ct=cos(B.y),st=sin(B.y),s=A.w;ax=mat3(c,0.,-d,0.,1.,0.,d,0.,c)*mat3(ct,st,0.,-st,ct,0.,0.,0.,1.);
 vec3 p=ax*P*s;float up=max(0.,P.y),bow=sway*up*sqrt(up),g=.54*surge(place(A.xyz)).x+flow*.23;vec2 b=inward(tideway.zw)*1.72*bow+inward(vec2(.62,.75))*bow*(g+.14*sin(T*2.1+B.z*30.+P.y*4.)+.07*sin(T*4.3+P.x*9.+B.z*9.));p.xz+=b;p.y-=bow*g*g*.22;
 // What can bend makes way for the animal, and for the eye behind it.
 vec2 e_=cam.xz,o_=A.xz-e_*(1.-clamp(dot(A.xz-e_,-e_)/max(.01,dot(e_,e_)),0.,1.));float l_=length(o_),m_=smoothstep(2.8,.3,l_)*min(1.,sway*9.)*min(s,3.6)*.62*up;p.xz+=o_/max(l_,.05)*m_;p.y-=m_*.30;
 kin=B.z;q=P;n=ax*Q;su=U;sx=X;w=A.xyz+p;gl_Position=show(V*(w-cam),F,asp);}`, swap(body(AIR, .2), ['void main(){', 'uniform float sway,stain;flat in float kin;void main(){'], ['if(dry<.5&&part<3.5)al=', STALK + 'if(dry<.5&&part<3.5)al='], ['if(lamps>0.){', EMBER + PEARL + 'if(lamps>0.&&vista.x<.5){'])];

/** The great plants of the forest. Their feet are handed over: x, height and z as you see them, and their number. */
export const PLANTS = 64;
// A leaf right before the eye, or between the eye and you, folds up: it opens like a curtain.
const VEIL = `uniform vec3 sat;float veil(vec3 w){vec3 v=w-cam,d=sat-cam;float t=length(v),l=length(d),a=length(cross(v,d/l));return smoothstep(1.4,2.9,t)*max(smoothstep(.40,1.35,a),smoothstep(l-.9,l-.2,t));}
`;
const HEAD = `uniform vec3 cam;${COMMON}${SEA}uniform mat3 V;uniform float asp,F,sight,salt;uniform vec4 plants[${PLANTS}];vec3 bend(vec3 w){return w;}
${VEIL}`;
const plant = (src: string): string => HEAD + src.slice(src.indexOf('float h1(float x)'))
  .replace(/vec3 root\(float n[^\n]*\n/, () => 'vec3 root(float n,out float id,out float side){vec4 p=plants[int(n)];id=floor(p.w*997.);side=p.x<0.?-1.:1.;return p.xyz;}\n')
  .replace(/vec4 show\(vec3 w\)\{[^\n]*\n/, () => 'vec4 show(vec3 w){return show(V*(w-cam),F,asp);}\n').replaceAll('*9.);vec3 p', '*13.);vec3 p').replaceAll('*9.),nodes', '*13.),nodes').replaceAll('*9.),h=', '*13.),h=').replaceAll('u=h/9.', 'u=h/13.').replaceAll('vec2(r.x,r.z-go)', 'place(r)').replaceAll('vec2(o.x,o.z-go)', 'place(o)');
const blade: [string, string] = [swap(plant(KELP.more!.blade[0]), ['float far=length(o-cam),', 'float vl=veil(o);L*=vl;W*=vl;float far=length(o-cam),'],
  // They keep their shape while you swim around them, and lean where the stream goes.
  ['a=k*2.39996+j*2.1+id+e2*.9', 'a=k*2.39996+j*2.1+id+e2*.9-spin'], ['a=h1(id+j*3.7+.5)*TAU', 'a=h1(id+j*3.7+.5)*TAU-spin'], ['vec2(1.,.45)*s*1.05', 'inward(vec2(1.,.45)*(s*.67+flow*.48)+tideway.zw*2.35)'],
  ['o=vec3(r.x+(e-.5)*4.2,UP-.05-.16*e2,r.z+(e3-.5)*3.6);o.x+=surge(place(r)).x*.75;', 'o=r;o.xz+=inward(vec2((e-.5)*4.2+surge(place(r)).x*.75,(e3-.5)*3.6));o.y=UP-.05-.16*e2;'], ['tone=c*mix(.8,1.12,e3);', 'if(shore[5].w>.5)c=mix(shore[5].rgb,shore[6].rgb,.25+.75*e);tone=c*mix(.8,1.12,e3);']),
`in vec3 n,w,tone;in vec2 b;in float ao;out vec4 o;uniform vec3 cam;uniform float weed;${COMMON}${AIR}${KELP.more!.blade[1].slice(KELP.more!.blade[1].indexOf('void main(){')).replaceAll('FALL', FALL).replace('o=air(c,w,cam,1.);', () => 'if(vista.x>.5)c=al*day(w,g,ao)+gold*mix(sunc,lit,.35)*(.10+.42*through+.40*toward)*mix(ao,1.,.4)*(1.-.35*rib);o=air(c,w,cam,1.);')}`];
const stem: [string, string] = [swap(plant(KELP.more!.stem[0]), ['a=h1(id+j*3.7+.5)*TAU', 'a=h1(id+j*3.7+.5)*TAU-spin'], ['vec2(1.,.45)*s*1.05', 'inward(vec2(1.,.45)*(s*.67+flow*.48)+tideway.zw*2.35)']),
`in vec3 w,n;in float t;out vec4 o;uniform vec3 cam;${COMMON}${AIR}${VEIL}void main(){if(veil(w)<.5)discard;${KELP.more!.stem[1].slice(KELP.more!.stem[1].indexOf('void main(){') + 12).replace('vec3(.42,.29,.09)*(day(w,g,.8)+beam(w)*.45)', '(vista.x>.5?mix(shore[5].rgb,shore[6].rgb,.35)*day(w,g,.8):vec3(.42,.29,.09)*(day(w,g,.8)+beam(w)*.45))')}`];

/** Everything behind what is solid. From below: the skin of the sea, a mirror that opens to the sky high up and around the sun, with leaves lying on it over the forest.
 *  What is above the water is above.ts. */
const sky = `${GLASS}${AIR}${LINE}${ABYSS}${FARAWAY}
void main(){vec3 r=normalize(vec3(p/F,-1.))*V;if(vista.x>.5){vec3 c=faraway(r,passer(r));c=c/(1.+max(0.,max(c.r,max(c.g,c.b))-.90)*.9);o=vec4(c+(texture(N,gl_FragCoord.xy/256.).a-.5)/150.,1);return;}if(line(p)>=0.&&r.y>=0.)discard;float y=r.y,d=max(dot(r,sun),0.);vec3 c=kel>.02?water(r,shafts(r,60.,cam)):water(r);
  if(y>.006){float t=max(.05,UP-cam.y)/(y+.02);vec2 w=place(cam+r*t);float f=exp(-t*.0125*thin+min(0.,cam.y+7.)*.085)*smoothstep(.006,.07,y),e=.55+t*.012,a=swell(w),kz=(a-swell(w+e*vec2(-face.y,face.x)))/e,kx=.9*(nz(w*vec2(.060,.090)+vec2(T*.0110,T*.0210)).r-.5);
   vec3 rr=normalize(r+vec3(kx*.30,kz*.10,0.)*f);float dd=max(dot(rr,sun),0.),win=smoothstep(.22,.50,y+.17*smoothstep(.86,1.,dd)+kz*.30*f+a*.035);
   float open=smoothstep(.12,.95,kz*1.55+a*.10),dark=smoothstep(.05,.95,-kz*1.45-a*.06);
   vec3 mir=c*mix(vec3(1.),vec3(.50,.66,.78),(.35+.65*dark)*f)+(lit*.26+top*.24)*open*f,air_=mix(top,lit,.42)*(.82+.14*a+.34*open-.20*dark)+sunc*.07;vec3 g=mix(mir,air_,win*f);
   g+=sunc*(pow(dd,22.)*.22+pow(dd,130.)*.42+pow(dd,700.)*.55)*(.45+.75*open+.3*a)*sqrt(f);
   float k=leaves(w);if(k>.02){vec2 z=w+vec2(surge(w).x*.55,0.)+vec2(kx,kz)*.35;float m=L0(vec2(z.x*.92+z.y*.13,z.y*.31-z.x*.10)).g*.55+L0(vec2(z.x*.34-z.y*.41,z.y*.72+z.x*.43)).r*.45+(L0(z*.083).g-.5)*.7-(gap(w)-.35)*.26+.20*(lane(w)-.6)-.10,q=smoothstep(.48,.60,m)*k;
    g=mix(g,vec3(.17,.125,.03)*(top*.5+lit*.5)+vec3(.86,.58,.12)*sunc*smoothstep(.72,.50,m)*(.12+.45*pow(dd,12.)),q*.88*f);}
   c=mix(c,g,sqrt(f));}
  c+=sunc*(pow(d,60.)*.10+pow(d,400.)*.16);
  vec3 s=V*sun;vec2 at_=s.xy/max(.2,-s.z)*F+vec2(.04,.75),k=p-at_;float a=atan(k.x,-k.y)+spin*.6,l=length(k),b=nb(vec2(a*.36+T*.0022+.010*sin(T*.78),.31+T*.0010)).b*.60+L0(vec2(a*1.02-T*.0036+.012*sin(T*.55+1.),.72)).r*.46;
  c+=mix(sunc,lit,.35)*smoothstep(.46,.86,b)*exp(-l*.60)*smoothstep(.15,1.,l)*smoothstep(1.3,.2,abs(a-spin*.6))*.30*(1.-.55*night)*(1.-.7*kel);if(realm.y>.01)c=mix(c,abyss(r,c),realm.y);
 c=c/(1.+max(0.,max(c.r,max(c.g,c.b))-.92)*.9);o=vec4(c+(texture(N,gl_FragCoord.xy/256.).a-.5)/150.,1);}`;

/** Small fish by the hundred, three triangles each, in one sheet that turns as one. `mid`: its middle. */
const fry: [string, string] = [`uniform vec3 cam;${COMMON}${SEA}uniform mat3 V;uniform float asp,F,salt,size,scare;uniform vec3 mid,wide,ahead;out vec3 w;out vec2 b;out float flash;
float h(float x){return fract(sin(x*91.7+salt*3.1)*43758.5453);}
const vec2 S[9]=vec2[9](vec2(.5,0.),vec2(.06,.17),vec2(.06,-.17),vec2(.06,.17),vec2(-.34,0.),vec2(.06,-.17),vec2(-.27,0.),vec2(-.5,.15),vec2(-.5,-.15));
void main(){float f=float(gl_InstanceID);vec3 e=vec3(h(f),h(f+31.),h(f+57.))*2.-1.;e*=(.55+.45*h(f+3.))*(1.+scare*1.6);
 // The turn runs through them like a wave, first one and then the next.
 float u=T*.32+e.x*1.1-e.z*.8;vec3 q=e*wide;q.y+=.42*sin(q.x*.9+T*.50)+.25*sin(q.z*1.3-T*.38);vec3 d=normalize(ahead+vec3(.45*sin(u),.16*sin(u*1.7),.35*cos(u*1.3))+e*scare);flash=pow(abs(sin(u*2.+q.x*.8)),6.);
 vec3 c=mid+vec3(inward(q.xz+tideway.xy*.71),q.y).xzy;d.xz=inward(d.xz);float s=size*(.8+.4*h(f+11.));vec2 v=S[gl_VertexID%9];b=v;float beat=sin(T*(7.+6.*flow+9.*scare)*(.8+.4*h(f))+f*5.+v.x*3.)*.12*smoothstep(.2,-.5,v.x);
 vec3 side_=normalize(cross(d,vec3(0.,1.,0.)));w=c+(d*v.x+vec3(0.,1.,0.)*v.y+side_*beat)*s;gl_Position=show(V*(w-cam),F,asp);}`,
`in vec3 w;in vec2 b;in float flash;out vec4 o;uniform vec3 cam,tone;${COMMON}${AIR}
void main(){vec3 al=mix(tone*.5,tone,smoothstep(.10,-.12,b.y));vec3 c=al*day(w,normalize(vec3(0.,.55+b.y*2.,.6)),1.)*.92+(lit*.5+sunc*.6)*flash*.7*tone;o=air(c,w,cam,1.);}`];

/** The stream. Specks that hang in the water when it is calm and draw long lines when it runs; between them slow ribbons of light. */
const stream: [string, string] = [`uniform vec3 cam;${COMMON}${SEA}uniform mat3 V;uniform float F,asp,focus,blur,least,size,run;out vec2 q;out float len,v;float h(float n){return fract(sin(n*78.233)*43758.5453);}
void main(){float i=float(gl_InstanceID),near=step(h(i+2.2),.16);vec2 B=vec2(mix(22.,8.,near)),o_=vec2(h(i),h(i+.7))*B;
 // It fills a box that goes with you; whoever drops out behind comes in again ahead.
 vec2 z=mod(o_-at+tideway.xy+vec2(.092*sin(T*.3+i),0.),B)-B*.5;z=inward(z)+vec2(0.,-B.x*.22);vec3 c=vec3(z.x,mod(h(i+.4)*13.+T*.02*(.5+h(i+3.))-.0,13.)-7.+cam.y*.5,z.y);c.y+=.10*sin(T*.41+i*2.);c.y+=cam.y*.5;
 vec3 a=V*(c-cam),b=V*(c-vec3(0.,0.,run)-cam);float d=max(.25,-a.z),s=size*(.45+h(i+9.));vec2 A=a.xy/d*F,E=b.xy/max(.25,-b.z)*F,dir=A-E;len=length(dir);dir=len>1e-4?dir/len:vec2(1.,0.);
 float r=max(least,s*F/d*(1.+near*.29)),R=r+blur*abs(1./d-1./focus);v=min(1.,r*r/(R*R)*1.6)*smoothstep(.35,1.1,d)*(1.-smoothstep(9.,17.,d))*(.4+.6*h(i+5.))*min(1.,1.6*R/(R+len)+.25*flow)*step(c.y,UP);
 vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vec2 o=dir*(k.x*(R+.5*len))+vec2(-dir.y,dir.x)*k.y*R;q=vec2(k.x*(1.+.5*len/R),k.y);len=.5*len/R;vec2 P=(A+E)*.5+o;gl_Position=vec4(P.x/asp,P.y,step(-.25,a.z)*4.,1.);}`,
`in vec2 q;in float len,v;out vec4 o;uniform vec3 c;void main(){float d=length(vec2(max(0.,abs(q.x)-len),q.y));o=vec4(c*v*smoothstep(1.,.45,d),0);}`];
/** Ribbons of the stream: long soft bands of light that run past you, wide and slow, or quick and many. */
const ribbon: [string, string] = [`uniform vec3 cam;${COMMON}${SEA}uniform mat3 V;uniform float F,asp,run;out vec2 q;out float v;float h(float n){return fract(sin(n*51.71)*43758.5453);}
void main(){float i=float(gl_InstanceID),u=float(gl_VertexID>>1)/20.,s=float(gl_VertexID&1)*2.-1.,a=h(i)*TAU,R=1.5+2.6*h(i+3.),L=5.+6.*h(i+5.),z=mod(h(i+7.)*30.+run*(1.+.5*h(i+9.)),30.)-24.-L*u;
 vec3 c=vec3(cos(a)*R*1.25+.22*sin(z*.22+i+T*.3),sin(a)*R*.8+.3+.14*sin(z*.3+i*2.+T*.4),z);vec3 w=c+vec3(-sin(a),cos(a),0.)*s*(.07+.16*h(i+11.))*sin(3.1416*u);vec3 e=V*(w-cam);q=vec2(u,s);v=sin(3.1416*u)*smoothstep(2.5,7.,-e.z)*(1.-smoothstep(14.,24.,-e.z))*(.3+.7*h(i+13.));gl_Position=show(e,F,asp);}`,
`in vec2 q;in float v;out vec4 o;uniform vec3 c;uniform float T;void main(){float e=1.-q.y*q.y;o=vec4(c*v*e*e,0);}`];

/** The sun or the moon, seen through the water: it is always there, and it is the clock. */
const orb: [string, string] = [`uniform vec4 box;uniform float asp,level;out vec2 q;out float high;void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;q=c;high=box.y+c.y*box.z-level;gl_Position=vec4((box.x+c.x*box.z)/asp,box.y+c.y*box.z,box.w,1);}`,
`in vec2 q;in float high;out vec4 o;uniform vec3 c;uniform vec4 vista;uniform float moon,burn;${COMMON}
// The waves over it break it: it has no edge of its own, its light is cut into slow bands, and stretches where a swell runs through.
// In a world with a country of its own it hangs quietly, round and whole, soft at its edge, with its old seas on it, and it never glares.
vec4 lullabyMoon(vec2 p){float R=length(p),a=nb(p*.030+vec2(T*.0040,-T*.0060)).r-.5,b=nb(p*.071-vec2(T*.0070,0.)+.4).g-.5;p+=vec2(a+.5*b,b-.4*a)*.16;float d=length(p),k=sqrt(max(0.,1.-d*d)),disc=smoothstep(1.05,.90,d);
 float sea=smoothstep(.40,.62,nb(p*.085+.21).r*.6+nb(p*.19+.63).b*.42)*disc,hal=exp(-R*1.15)*.50*smoothstep(4.2,1.8,R)+exp(-pow(max(0.,R-1.)*1.9,2.))*.13*(1.-disc);
 vec3 f=(mix(c,vec3(1.),.35)+vec3(.10,.07,.02))*(.84+.20*k)*mix(1.,mix(.95,.84,moon),sea);return vec4(f*disc+mix(c,vec3(1.,.93,.82),.3)*hal*mix(.62,.60,moon),disc*.97)*burn*smoothstep(-.03,.05,high);}
void main(){if(vista.x>.5){o=lullabyMoon(q*4.2);return;}vec2 p=q*4.2,u=p*.052;float a=nb(u*vec2(.55,1.25)+vec2(T*.0052,-T*.0085)).r-.5,b=nb(u*vec2(1.5,3.3)+vec2(-T*.0100,T*.0142)+.4).g-.5,R=length(p);
 p+=vec2(a*1.25+b*.75,a*.70+b*1.05)*mix(1.,.42,moon)*(.45+.35*min(R,2.));float d=length(p*vec2(.94,1.06)),band=.80+.75*(b*.8+a*.5);
 float core=mix(exp(-pow(d*.94,2.6)),smoothstep(1.10,.70,d),moon),hal=exp(-R*R*.30)*.42+exp(-R*.85)*.40*smoothstep(4.2,2.0,R),m=nb(q*.23+.31).b*.6+nb(q*.09+.7).r*.6;
 vec3 hot=mix(mix(c,vec3(1.,.985,.93),.55*smoothstep(1.1,.1,d)*smoothstep(.35,.85,c.g)),c*(.66+.55*smoothstep(.42,.72,m)),moon);
 float e=core*mix(clamp(band+.35*exp(-d*d*2.),.35,1.25),1.,moon),g=hal*mix(.52,.34,moon)*(.72+.56*(a+.5));o=vec4((hot*e*mix(1.18,.98,moon)+c*g)*burn,min(1.,e)*mix(.70,.86,moon)*burn)*smoothstep(-.03,.05,high);}`];

export const SHADERS: Record<string, [string, string]> = {
  sky: [`out vec2 uv;uniform float asp;out vec2 p;void main(){vec2 q=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=q;p=(q*2.-1.)*vec2(asp,1.);gl_Position=vec4(q*2.-1.,1,1);}`, sky],
  floor, prop, blade, stem, fry, stream, ribbon, orb,
};
