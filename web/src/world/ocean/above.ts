// Everything above the water: the sky with its sun or moon, the clouds you glide over, and the same sea seen from above. The clouds are
// those of the ride (its shapes, its light, its four palettes), but they lie where they lie: over a place in the one ocean, and wherever
// you go up or down they open for you. What is drawn here is only drawn while your eye is out of the water.
import type { V3 } from '../math';
import { compile, type GL, type Paint, target, type Target, use, type Value } from '../ride/gl';
import { COMMON, GLASS } from '../ride/realm';
import { realm as SKY } from '../ride/realms/clouds';
import { clamp, ease, mix, palette, type Palette } from '../ride/sky';
import { body } from '../ride/shaders';
import { CLOUDS, UP } from './layers';
import { gaitOf } from './gaits';
import { swap } from './swap';
import { rained } from './weather';
import { AIR, LINE, SEA } from './water';

/** The clouds, and how much of them lies between two points. `cloud`: how high the heaps tower, how much is open, the wind (below 0: mist), nothing.
 *  `gate`: around which point, as you see it, they open; how wide, and how softly. Metres everywhere, height 0 where you glide. */
const DECK = `uniform float cloudShape;uniform vec4 cloud,gate;const float CL=${CLOUDS.toFixed(1)};float lod=0.,cov=1.,heap=0.;
float deck(vec3 w){vec2 q=place(w)+T*vec2(.21,.13);vec4 a=textureLod(N,q*.016,max(0.,lod-1.7)),m=textureLod(N,q.yx*.007+vec2(0.,.21),max(0.,lod-3.));float b=a.b*(2.-a.b),R=length(w.xz-gate.xy),free=smoothstep(gate.z+gate.w,gate.z,R),e=w.x-lamp.x,z=smoothstep(-2.6,-.2,w.z);
 cov=smoothstep(cloud.y-.13,cloud.y+.13,m.r*.62+a.r*.38-free*.9);float P=smoothstep(.40,.78,m.b);heap=smoothstep(5.,19.,R)*P*(2.-P)*(.35+.65*smoothstep(.36,.58,m.r))*cloud.x*(.42+.95*m.g)*(1.+.16*sin(T*.10+a.g*9.));
 // A passage between banks, stepping stones, a clearing, or long
 // parallel ridges. All wave vectors wrap on the kilometre chart.
 float g=sin(.05026548*q.x+.03141593*q.y+.48*a.g);
 float j=cos(.01884956*q.x-.06911504*q.y);
 if(cloudShape==1.)cov*=.12+.88*smoothstep(.05,.51,abs(g));
 if(cloudShape==2.){cov*=smoothstep(-.71,.52,g+j);heap*=1.21;}
 if(cloudShape==3.)cov*=1.-smoothstep(.70,1.72,g+j);
 if(cloudShape==4.)heap*=.42+.94*smoothstep(-.65,.78,j+.4*g);
 return -2.3+cov*(.40+1.30*b+heap*(3.7+1.9*b))-cov*z*(.75*exp(-e*e*2.2)-.20*exp(-(abs(e)-1.15)*(abs(e)-1.15)*7.))*smoothstep(12.,4.,R);}
float seen(vec3 a,vec3 w){float s=1.;lod=1.;for(int i=0;i<6;i++){float f=1.-.018*exp2(float(i)*.95);if(w.y<CL-2.3&&i<3)f=(CL-2.1+.45*float(i)-a.y)/min(-.01,w.y-a.y);vec3 k=mix(a,w,clamp(f,0.,1.));float h=k.y-CL,d=min(deck(k)-h,(h+2.3)*1.6)-(1.-cov)*.7;s*=1.-.9*smoothstep(-.35,.45,d);}return s;}
`;
const LIGHT = `vec3 soften(vec3 c){float m=max(c.r,max(c.g,c.b));return m<.84?c:c*(.84+.18*(1.-exp(-(m-.84)/.18)))/m;}
float beams(vec3 r){vec3 a=normalize(cross(sun,vec3(0,1,0))),b=cross(a,sun);float k=atan(dot(r,a),dot(r,b))/6.28318;
 return smoothstep(.38,.92,textureLod(N,vec2(k*2.+T*.0019,T*.0011+.4),0.).r*.62+textureLod(N,vec2(k*5.-T*.0027,.7),0.).r*.38);}
vec3 haze(vec3 r,float d){return hor+sunc*(pow(d,5.)*.17+pow(d,40.)*.18+pow(d,7.)*.11*beams(r));}
`;
/** The sky, and under it the sea: to its edge, lit as the hour is, with the reef and the forest shining up through it. Behind what stands before it, over what lies under it. */
const dome = `${GLASS}${SEA}${LINE}${DECK}${LIGHT}uniform float through;uniform vec4 wake[3];
float crowns(vec2 q){vec2 j=(nz(q*.007).rg-.5)*46.,k=q+j;return nz(vec2(k.x*.019+k.y*.013,k.y*.019-k.x*.013)).r*.46+nz(vec2(k.x*.031-k.y*.022,k.y*.031+k.x*.022)).g*.30+nz(q*.005+.3).b*.24;}
vec3 air_(vec3 r,float d){float y=max(r.y,0.),g0=1.-exp(-y*3.2);return mix(hor,top,g0)+lit*.22*g0*(1.-g0)*(1.-night);}
vec3 heaven(vec3 r,float d){float y=max(r.y,0.),win=max(cloud.z,0.);vec3 c=air_(r,d);vec2 k=abroad(r.xz)/(y+.14);float m=nb(k*vec2(.05,.028)+vec2(T*.0004,.1)).r,fi=texture(N,k*vec2(.31,.036)+vec2(m*.12,T*.0008*(1.+2.*win))).g*.6+texture(N,k*vec2(.83,.07)+vec2(m*.3,T*.0011)).r*.4;
 float ci=smoothstep(.40,.74,m)*smoothstep(.30,.72,fi)*smoothstep(.03,.24,y);c+=(lit*.55+sunc*pow(d,6.)*.6)*ci*(1.-.75*night)*(1.08-c)*(.45+.35*win);
 c+=sunc*(1.-c*.55)*(pow(d,5.)*.15+pow(d,40.)*.24+pow(d,320.)*.42+pow(d,7.)*.10*beams(r));
 // The disc has a soft rim, thin cloud goes before it, and nearer the horizon it swims in the haze.
 float veil_=.5*ci+.5*smoothstep(.45,.8,nb(vec2(atan(r.x,-r.z)*1.3+T*.0010,r.y*7.)).r)*smoothstep(.62,.25,sun.y),disc=smoothstep(.99872,.99968,d)*(1.-.45*veil_),core=smoothstep(.9989,1.,d);
 vec2 e=abroad(r.xz),g=vec2(atan(e.x,-e.y)*60.,r.y*70.),i=floor(g);float s=fract(sin(dot(i,vec2(127.1,311.7)))*43758.5);vec2 f=fract(g)-.5;c+=night*step(.93,s)*exp(-dot(f,f)*60.)*(.5+.5*sin(T*1.5+s*99.))*smoothstep(.04,.3,y)*(1.-ci*.6)*(1.-disc);
 vec3 day_=mix(vec3(1.,.74,.44),vec3(1.,.985,.93),smoothstep(.45,.9,sunc.g))*(1.02+.10*core),moon=vec3(1.,.96,.88)*(.8+.25*nz(p*1.1).r);
 return mix(soften(c),mix(day_,moon,night),disc);}
// Four long waves that never run quite alike. Their numbers are whole turns in a thousand metres.
float waves(vec2 u,float far,out vec2 s){float n=nb(u*.012).r*7.;vec4 a=vec4(u.x*.238761+u.y*.691150,u.x*-.622035+u.y*1.130973,u.x*1.897522+u.y*1.759292,u.x*.094248-u.y*.389557)+n*vec4(.7,1.,1.5,.5)+T*vec4(.62,.83,1.2,.44),k=vec4(.24,.15,.09,.34)*vec4(1.,far,far*far,1.)*sqrt(far),D=cos(a)*k*(.55+.45*max(cloud.z,0.));
 s=vec2(dot(D,vec4(.2388,-.6220,1.8975,.0942)),dot(D,vec4(.6912,1.131,1.7593,-.3896)));return dot(sin(a),k);}
vec4 sea(vec3 r,float d,float t,out float white){vec2 q=place(cam+r*t),s;float far=1./(1.+t*.016),win=max(cloud.z,0.),a=waves(q,far,s);
 vec2 vM=inward(q-at)+vec2(0.,.72);
 s-=abroad(vM*vec2(.83,.39))*moundAt(q);
 s+=((texture(N,q*.09+T*vec2(.004,.010)).rg-.5)*.10+(texture(N,q*.32+T*vec2(-.011,.017),-.7).gr-.5)*.24+(texture(N,vec2(q.x*1.02+q.y*.43,q.y*1.02-q.x*.43)+T*vec2(.03,.05),.3).rg-.5)*.36)*(.35+.65*far);if(t<70.)s+=(texture(N,vec2(q.x*2.21-q.y*1.37,q.y*2.21+q.x*1.37)+T*vec2(-.05,.07),.3).gr-.5)*.30*(1.-t/70.);s*=.70+.30*win;
 // Where somebody broke through, rings run out and white water lies for a while.
 white=0.;for(int i=0;i<3;i++){vec4 k=wake[i];if(k.w<=0.)continue;vec2 v=q-k.xy;float R=length(v),w=1.+k.z*2.1,h=R-w;s+=v/max(R,.2)*sin(h*5.)*exp(-h*h*1.6)*.5*k.w;float n=nz(q*.23+k.xy*.1).r*.55+nz(q*.61-T*.01).g*.45;white+=k.w*smoothstep(.36+.30*(1.-k.w),.62+.22*(1.-k.w),n+.34*exp(-R*R/(1.5+k.z*2.4))+.16*exp(-h*h*3.))*smoothstep(w*1.35,w*.5,R);}
 vec3 n=normalize(vec3(-s.x,1.,-s.y));n.xz=inward(n.xz);s=-n.xz/n.y;vec3 R=reflect(r,n);R.y=abs(R.y);float fr=min(.02+.98*pow(1.-clamp(dot(-r,n),0.,1.),5.),.75);
 // What lies under it: bright over the sand, deep blue where the floor falls away, golden green over the forest.
 float deep_=UP-land(q),w=wood(q),l=lane(q);vec3 under=mix(shade,top,.55)*vec3(.34,.62,.70),shoal=(top*.65+lit*.25)*vec3(.34,.95,.92);
 under=mix(under,shoal,.62*exp(-max(0.,deep_-5.)*.16))*(1.-.22*l*(1.-w)*exp(-max(0.,deep_-7.)*.10));
 if(w>.02){under=mix(under,(top*.45+lit*.2)*vec3(.15,.46,.40),min(1.,w*1.6)*.92);vec2 z=q+vec2(surge(q).x*.55,0.);float fa=smoothstep(30.,140.,t),big=crowns(q),h=mix(L0(z*.21).g*.5+L0(z*.083).r*.35+L0(z*.6).r*.25,big*.8+L0(z*.21).g*.24,fa),k=smoothstep(mix(.46,.28,fa),mix(.62,.66,fa),h+mix(.16,.26,fa)*(l-.72))*w;under=mix(under,mix(under*vec3(.72,.98,.62),mix(vec3(.06,.13,.06),vec3(.46,.38,.13),L0(z*.43).b*L0(z*.43).b)*(lit*.7+sunc*.3),.42),k);}
 under*=max(.6,.96+.39*a+.53*dot(s,vec2(-.35,.9)));
 vec3 c=mix(under,mix(hor,top,1.-exp(-R.y*3.2)),fr),hv=normalize(sun-r);vec2 g=s+hv.xz/hv.y;float q_=.0022+.00009*t,path=dot(hv.xz/hv.y,hv.xz/hv.y);
 // The clouds throw their shade on it.
 lod=2.;vec3 up=cam+r*t+sun*((CL-1.7-UP)/max(sun.y,.12));deck(up);float dark=1.-.5*cov*smoothstep(140.,40.,t);c*=.55+.45*dark;
 c+=sunc*(1.7*exp(-dot(g,g)/q_)+.30*exp(-path*13.))*dark*smoothstep(0.,.05,sun.y+.03);
 float lace=smoothstep(.36,.76,texture(N,q*vec2(1.7,1.1)+T*.006,-1.).g*.55+texture(N,q*.47).r*.45);white=clamp(white*(.20+1.05*lace)+smoothstep(.30,.62,a*.7+(texture(N,q*.085+T*.003).g-.5)*.9-.06)*lace*.62*win*far,0.,1.)*mix(.12,1.,smoothstep(1.2,7.,t));
 c=mix(c,(lit*.80+shade*.30)*(.6+.4*dark),white*.92);
 float R1=length((cam+r*t).xz-song.xy),k=(R1-song.z)/(.35+song.z*.10);c+=sunc*exp(-k*k)*song.w*.35;
 float mi=max(-cloud.z,0.);return vec4(mix(c,haze(r,d),1.-exp(-t*(.0058+.007*mi)-t*t*.000006)),fr);}
void main(){float side=line(p);if(side<0.)discard;vec3 r=normalize(vec3(p/F,-1.))*V;float d=max(dot(r,sun),0.);gl_FragDepth=1.;vec3 c;float A=1.;
 if(r.y<-.0012){float t=min(max(.02,cam.y-UP)/-r.y,1500.),white;vec4 s=sea(r,d,t,white);c=soften(s.rgb);
  // Close by you look through it at what is really there.
  A=mix(1.,max(clamp(s.a*1.5+.10,0.,1.)*mix(.35,1.,smoothstep(.1,1.6,cam.y-UP)),white*.72),through*smoothstep(46.,16.,t));
  // The skin so near the eye never blurs or hides what swims right behind it.
  gl_FragDepth=clamp(1.-.1*sqrt(dot(p/F,p/F)+1.)/max(t,7.*through),0.,1.);}
 else c=heaven(r,d);
 if(side<.05&&abs(cam.y-UP)<.62){float k=side/.05;c=mix(c+lit*.35*exp(-k*k*5.),shade*.6+top*.3,exp(-k*k*60.)*.5);A=max(A,1.-k);gl_FragDepth=min(gl_FragDepth,.98);}
 c+=(texture(N,gl_FragCoord.xy/256.).a-.5)/170.;o=vec4(c*A,A);}`;

/** The clouds, marched through and drawn small. */
const heaps = `${GLASS}${SEA}${LINE}${DECK}${LIGHT}uniform sampler3D N3;
float puff(vec3 x){vec3 i=floor(x),f=x-i;f=f*f*(3.-2.*f);return abs(2.*texture(N3,(i+f+.5)/128.).r-1.);}
void main(){vec3 r=normalize(vec3(p/F,-1.))*V;o=vec4(0);if(line(p)<0.)return;
 float sd=max(dot(r,sun),0.),j=texture(N,gl_FragCoord.xy/256.).a,A=0.,was=-9.,H=cam.y-CL,t=.5+.6*j,Z=1.,f=.6,mi=max(-cloud.z,0.),end=260.;int lit_=0;vec3 C=vec3(0),fog=haze(r,sd);
 // Only where the ray is among them: between their flat feet and the highest heads.
 if(abs(r.y)>1e-4){float lo=(-2.34-H)/r.y,hi=(7.-H)/r.y;t=max(t,min(lo,hi)+.3*j);end=min(end,max(lo,hi));}else if(H>7.||H<-2.34)return;
 float st=.4+t*.02;
 for(int i=0;i<48;i++){if(t>end)break;vec3 w=cam+r*t,q=vec3(w.x,w.y-CL,w.z);lod=log2(max(1.,t*.075));
  float h=deck(w),d=min(h-q.y,(q.y+2.3)*1.6)-(1.-cov)*.7,amp=.55+.75*min(heap,1.);
  if(d>-amp){vec2 u=place(w);vec3 v=vec3(u.x,q.y-T*.085,u.y);f=puff(v*.512)*.62+puff(v*1.28+7.)*.38;if(t<22.)f+=(puff(v*3.2)-.45)*.17*(1.-t/22.);f=mix(f,.46,smoothstep(34.,120.,t)*.8);d+=(f-.42)*amp*1.9;}
  if(d>0.){if(was<0.){float back=st*d/(d-was);t-=back;q-=r*back;d=.03;lit_=0;}was=1.;st=max(.07,t*.017)*(1.+2.*A);float a=1.-exp(-(d+.02)*st*24.);
   if(lit_==0||lit_==3){float l1=deck(w+sun*1.2)-q.y-sun.y*1.2,l2=deck(w+sun*4.6)-q.y-sun.y*4.6;Z=exp(-max(0.,l1+.55)*1.7-max(0.,l2+.3)*.5);}lit_++;
   float up=clamp((q.y+2.3)/1.7,0.,1.),ao=.50+.50*smoothstep(.05,.62,f);vec3 c=mix(shade*.66,shade*1.02+top*.26,up)*ao+(lit*.62+sunc*(.18+1.2*pow(sd,5.)))*Z*(.30+.70*ao);
   // From below their feet are lit by the sea.
   c+=mix(top,lit,.5)*.20*(1.-up)*smoothstep(1.,-6.,H);
   float R=length(q.xz-song.xy),k=(R-song.z)/(.35+song.z*.10);c+=mix(sunc,vec3(1.,.85,.6),.5)*exp(-k*k)*song.w*1.25;vec3 L=w-lamp;c+=vec3(1.,.62,.26)*night*1.1*exp(-dot(L,L)*.9);
   c=mix(c,fog,1.-exp(-t*(.0088+.012*mi)));
   // By day they keep a quiet light, so that a white bird is always the brightest thing before them.
   float m_=max(c.r,max(c.g,c.b));c*=mix(1.,(min(m_,.46)+max(0.,m_-.46)*.46)/max(m_,.01),(1.-night)*smoothstep(150.,60.,t));C+=(1.-A)*a*c;A+=(1.-A)*a;if(A>.985)break;
  }else{st=clamp(-d*.55,.07+.028*t,.5+.11*t);was=d;}
  t+=st;}
 // The clock is never lost: before the sun or the moon they are thin.
 float k=1.-.72*smoothstep(.9955,.9990,sd);o=vec4(soften(C),A)*k;}`;
/** Laid softly over the sky and the sea. `most`: the brightest a picture can hold here. */
const cover = `in vec2 uv,p;out vec4 o;uniform sampler2D I;uniform float most;void main(){vec2 e=1./vec2(textureSize(I,0));vec4 c=texture(I,uv)*.28;
 for(int i=0;i<4;i++){float a=float(i)*1.5708+.5;c+=texture(I,uv+vec2(cos(a),sin(a))*e*.85)*.10+texture(I,uv+vec2(cos(a+.8),sin(a+.8))*e*1.8)*.08;}o=vec4(min(c.rgb,vec3(most)),c.a);}`;

/** Water that has been thrown up: every drop flies its own arc, worked out from the moment it began. `from`: where, and seconds ago. `kick`: up, wide, how much of it, and the way it goes on. */
const drops: [string, string] = [`uniform vec3 cam;uniform mat3 V;uniform float F,asp,least;uniform vec4 from,kick;uniform vec2 along;out vec2 q;out float v,mist;float h(float n){return fract(sin(n*78.233)*43758.5453);}
void main(){float i=float(gl_InstanceID),t=from.w-.10*h(i+4.),a=h(i)*6.2832,m=step(h(i+2.),.24),far=mix(h(i+1.),pow(h(i+12.),2.),.4);vec3 out_=vec3(cos(a)*far*kick.y,kick.x*(.30+.70*h(i+3.))*(1.-.45*far*far),sin(a)*far*kick.y)+vec3(along.x,0.,along.y)*(.2+.6*h(i+6.));out_*=mix(1.,.62,m);
 float g=mix(6.6,3.4,m);vec3 w=from.xyz+vec3(cos(a),0.,sin(a))*(.35+.5*far)*kick.z+out_*t-vec3(0.,.5*g*t*t,0.),go_=out_-vec3(0.,g*t,0.);mist=m;
 float life=smoothstep(0.,.05,t)*smoothstep(mix(1.9,1.35,m),mix(.8,.35,m),t)*step(${UP.toFixed(1)}-.12,w.y);
 vec3 b=V*(w-cam),e=V*go_;float z=max(.3,-b.z),s=mix(.007+.020*pow(h(i+8.),5.),.30+.75*t+.30*h(i+9.),m)*(.7+.3*kick.z),r=max(least,s*F/z);vec2 l=e.xy/z*F;float n=length(l);l=n>1e-3?l/n:vec2(0.,1.);
 // A drop that flies fast is drawn as the eye sees it: long and thin.
 float stretch=mix(1.+min(5.,n*.017*F/r*.5),1.,m);v=life*min(1.,s*F/z/r*1.3)*smoothstep(1.,4.,-b.z)*mix(.46,.13*kick.z,m);vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;q=k;vec2 P=b.xy/z*F+l*k.x*r*stretch+vec2(-l.y,l.x)*k.y*r;
 gl_Position=v>.004?vec4(P.x/asp*z,P.y*z,z-.2,z):vec4(2.,2.,2.,1.);}`,
`in vec2 q;in float v,mist;out vec4 o;uniform vec3 c,glint;${COMMON}
void main(){float d=length(q);if(d>1.)discard;float n=mist>.5?texture(N,q*.13+vec2(v*.3,T*.01)).r:1.,s=mist>.5?pow(1.-d,2.2)*smoothstep(.25,.75,n+.25*(1.-d)):smoothstep(1.,.55,d);float A=s*v;o=vec4((c+glint*(mist>.5?.12:.35))*A,A*(mist>.5?.8:.6));}`];

/** Drops that run down the glass after it came out of the water. `wet`: seconds since. */
const glass: [string, string] = [`uniform float asp,wet;out vec2 q;out float v;float h(float n){return fract(sin(n*47.31)*43758.5453);}
void main(){float i=float(gl_InstanceID),r=.0039+.018*pow(h(i+3.),4.),s=h(i+5.),run=wet*wet*(.10+.9*s*s)*(r*22.);vec2 c=vec2((h(i)*2.-1.)*asp,h(i+1.)*2.1-.85-run),k=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;q=k;q.x+=.15*q.y*q.y*sin(i*1.9);q.y*=1.-.12*k.x;
 v=smoothstep(0.,.11,wet)*smoothstep(2.1,.43,wet+.72*h(i+7.))*(.36+.54*min(1.,abs(c.x)/asp*2.));c+=k*r*vec2(1.,1.+min(.9,run*1.4));gl_Position=vec4(c.x/asp,c.y,0.,1.);}`,
`in vec2 q;in float v;out vec4 o;uniform vec3 c,glint;void main(){float d=length(q);if(d>1.)discard;float e=smoothstep(1.,.70,d),g=smoothstep(-.9,.8,q.y);o=vec4(mix(glint,c*.7,g)*e*v*.34+glint*e*v*.7*smoothstep(.34,.0,length(q-vec2(-.30,.40))),e*v*.34);}`];

const FULL = `out vec2 uv;uniform float asp;out vec2 p;void main(){vec2 q=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=q;p=(q*2.-1.)*vec2(asp,1.);gl_Position=vec4(q*2.-1.,1,1);}`;
const PROGRAMS: Record<string, [string, string]> = { dome: [FULL, dome], heaps: [FULL, heaps], cover: [FULL, cover], drops, glass };

/** For the animals and for you, wherever they are: the light and the air above the water, and below it the water as it was. */
export const BOTH = `${AIR.replace('vec3 day(', 'vec3 dayWet(').replace('vec4 air(', 'vec4 airWet(')}${DECK}
vec3 day(vec3 w,vec3 g,float ao){float k=smoothstep(UP-.10,UP+.30,w.y);vec3 a=vec3(0.),b=a;if(k<1.)a=dayWet(w,g,ao);if(k>0.){float df=max(0.,dot(g,sun)*.75+.25),up=.5+.5*g.y;vec3 below=mix(shade,lit,.42)*(.55+.45*max(0.,g.z));b=(mix(shade,top,.4)*1.2*up+below*(1.-up)*.85+below*.38+sunc*df*.95)*mix(.45,1.,ao);}return mix(a,b,k);}
vec4 air(vec3 c,vec3 w,vec3 cam,float A){if(w.y<UP||cam.y<UP){vec4 o=airWet(c,w,cam,A);
  // Where it breaks the surface there is a white edge around it.
  if(cam.y>UP){float e=(w.y-UP)*7.;o.rgb=mix(o.rgb,(lit*.8+shade*.3)*o.a,.55*exp(-e*e)*smoothstep(.35,.6,nz(place(w)*.9+T*.03).r));}return o;}
 float d=length(w-cam),up=1.;if(w.y>CL-9.||cam.y>CL-9.){float h=w.y-CL;if(d<9.){float k=max(h-deck(w),(-2.3-h)*1.6)+(nz(place(w)*.26).b-.55)*.38;up=smoothstep(-.28,.16,k+3.*(1.-cov));c=mix(mix(shade,lit,.5),c,.25+.75*up);}else up=seen(cam,w);}
 c=mix(c,hor,1.-exp(-d*.0065-d*d*.00006));return vec4(c,1.)*up*A;}
`;
/** The skin of the animals. The threads of light that the waves throw on it end where the water ends. */
// Keep an individual's pattern in body coordinates so the light, but
// never the markings, travels along its back. Reduce unresolved detail.
const hide = `
 if(dry<.5 && part<3.5){
  float seed=gaze.z;
  float dorsal=smoothstep(-.12,.10,q.y);
  al*=mix(vec3(1.13,1.09,1.04),vec3(.78,.86,.90),dorsal);
  al*=vec3(.96+.10*seed,1.,1.03-.07*seed);
  vec2 pos=vec2(q.x,q.y+abs(q.z)*.39);
  float spots=nz(pos*1.7+seed*7.).r;
  float marks=smoothstep(.60,.76,spots);
  al*=1.+(.26*marks-.044)*dorsal;
  float closeUp=1.-smoothstep(.008,.035,fwidth(q.x)+fwidth(q.y));
  if(closeUp>.001 && part<.5){
   vec2 k=pos*vec2(53.,62.);
   k.x+=.5*mod(floor(k.y),2.);
   vec2 cell=fract(k)-.5;
   float scales=smoothstep(.33,.48,length(cell+vec2(.14,0.)))*(1.-smoothstep(.45,.5,abs(cell.y)));
   float scratch=abs(q.y+.018*sin(q.x*13.+seed*11.)-.04+.08*seed);
   float scar=(1.-smoothstep(.001,.004,scratch))*(1.-smoothstep(.012,.054,abs(q.x+.16-.34*seed)));
   al*=1.+closeUp*(stride.z*.096*(scales-.4)+scar*.31);
   g=normalize(g+ax*vec3(.028*scales,.015*cell.y,0.)*closeUp);
  }
  thin=max(thin,.29*step(.5,part));
 }`;
export const PELT = swap(body(BOTH, .2),
  ['uniform vec4 lift,eye;', 'flat in vec4 bright;uniform vec4 eye;'],
  ['exp(-d4*d4)*lift', 'exp(-d4*d4)*bright'],
  ['uniform vec3 cam,look3,iris;', 'uniform vec3 cam,look3,iris;flat in vec3 gaze;flat in vec4 stride;uniform float gait;'],
  ['l=normalize(look3*vec3(1.,1.,sign(q.z)))', 'l=normalize(look3*vec3(1.,1.,sign(q.z))+vec3(gaze.xy,0.))'],
  ['if(dry<.5&&dot(u,u)<9.)', `if((dry<.5||gait==${gaitOf('flight')}.0)&&dot(u,u)<9.)`],
  ['vec3 L=lamp-w;', `if(gait==${gaitOf('flight')}.0){
    // Matte coverts. Keep a narrow, translucent edge even in backlight.
    float span=abs(q.z);
    float vane=span*(67.-span*6.)+(.4+span*6.)*q.x;
    float barbs=smoothstep(.72,.99,cos(vane));
    float edge=step(1.5,part)*(1.-step(2.5,part));
    c=c/(1.+mix(.54,.84,night)*c);c+=(sunc*.6+lit*.4)*(1.-night)*pow(1.-nv,2.5)*.16*ao;
    float crisp=1.-smoothstep(.014,.058,fwidth(q.z));
    c*=1.-edge*.092*barbs*crisp*(1.-smoothstep(-.13,.11,q.x));
    c*=1.-edge*.41*smoothstep(.81,1.24,span);
    c+=al*thin*fr*.12;
  }
  vec3 L=lamp-w;`],
  // Use the same projected patch of moving sunlight on the
  // creature and the sand underneath it, including through a turn.
  ['vec2 z=w.xz*1.9+vec2(w.y*.8,go*-.55);vec3 k=fine>.5?vec3(threads(z),threads(z+.05),threads(z+.10)):vec3(threads(z+.05));',
    'vec2 z=above(w)-tideway.xy*.26;vec3 k=vec3(.59*dapple(z,reach_));'],
  // Nobody is lost against the dark: the water behind them lights the edge of everyone, in the garden of Lullaby most of all.
  ['float fr=pow(1.-nv,3.2);', 'float fr=pow(1.-nv,3.2);if(w.y<UP&&dry<.5){c+=mix(hor,lit,.45)*(pow(1.-nv,2.1)*(.24*night+.52*vista.x)+.06*vista.x)*(.55+.45*g.y)*mix(.4,1.,ao);}'],
  ['float nv=max(.02,dot(g,e));', hide + 'float nv=max(.02,dot(g,e));'],
  ['*smoothstep(16.,5.,reach_);}', '*smoothstep(16.,5.,reach_)*step(w.y,UP);}']);

type Stops = [number, Palette][];
const SONGS = Object.keys(SKY.places);
interface Hit { x: number; z: number; t: number; up: number; wide: number; big: number; way: readonly [number, number] }

export class Above {
  /** The picture can be drawn: until then the sea has a plain sky. */
  ready = false;
  private paint?: Record<string, Paint>; private small?: Target; private from?: Promise<void>;
  /** Whose sky it is, and the one before it. */
  private song = ''; private old = ''; private blend = 1; private cloud = [1, .61, .25, 0];
  /** How far the eye is out of the water, 0..1 in half a second; seconds since the glass came out. */
  airy = 0; private wet = 9; private hole = 0;
  /** Where somebody went through the surface, metres east and south. */
  private hits: Hit[] = [];
  constructor(private gl: GL, private none: WebGLVertexArrayObject, private half: boolean) {}

  /** Its shaders are made while you still swim. */
  load(): Promise<void> { return this.from ??= compile(this.gl, rained(PROGRAMS)).then((p) => { this.paint = p; this.ready = true; }); }
  /** The song whose clouds these are: the nearest one in the sky. */
  over(song: string, now = false): void { if (song === this.song || !SONGS.includes(song)) return; this.old = this.song || song; this.song = song; this.blend = now ? 1 : 0; if (now) this.cloud = [...SKY.places[song].look]; }
  /** Something goes through the skin of the sea. `up`: metres a second. */
  hit(x: number, z: number, up: number, size: number, way: number, speed: number): void {
    const k = clamp(Math.abs(up) / 6) * clamp(size / 3, .2, 1.2); if (this.hits.length > 2) this.hits.shift();
    this.hits.push({ x, z, t: 0, up: 2 + 4.6 * k, wide: 1 + 2.1 * k, big: k, way: [Math.sin(way) * speed * .45, -Math.cos(way) * speed * .45] });
  }
  /** `eye`: how high the eye is; `you`: how high you are; `rush`: metres a second up or down. */
  step(dt: number, eye: number, you: number, rush: number): void {
    const out = eye > UP; if (out && this.airy < .02 && this.wet > .6) this.wet = 0; this.wet += dt;
    this.airy = clamp(this.airy + (out ? dt * 5 : -dt * 1.8)); this.blend = Math.min(1, this.blend + dt / 4);
    const go = SKY.places[this.song]?.look; if (go) this.cloud = this.cloud.map((v, i) => i === 3 ? 0 : v + (go[i] - v) * Math.min(1, dt * .8));
    // They open where you come up or go down through them, and close softly behind you.
    const low = clamp((CLOUDS - .4 - Math.min(you, eye - 1.2)) / 3), want = Math.max(low, clamp(Math.abs(rush) * .5 - .9) * clamp((CLOUDS + 5 - you) / 3));
    this.hole += (want - this.hole) * Math.min(1, dt * (want > this.hole ? 2.6 : .55));
    for (const h of this.hits) h.t += dt; if (this.hits.length && this.hits[0].t > 8) this.hits.shift();
  }
  /** Coming out of the water the light is strong for a moment. */
  get dazzle(): number { return 1 + .28 * Math.exp(-this.wet * 3.2) * this.airy; }
  /** The light up here at a height of the sun. */
  colours(light: number): Palette {
    const of = (s: string) => palette(light, SKY.places[s]?.stops ?? SKY.stops as Stops), a = of(this.song); if (this.blend >= 1) return a;
    const b = of(this.old), t = ease(this.blend); return Object.fromEntries((Object.keys(a) as (keyof Palette)[]).map((k) => [k, a[k].map((v, i) => mix(b[k][i], v, t)) as V3])) as unknown as Palette;
  }
  /** What the shaders of the bodies ask too. */
  common(eye: V3, x: number): Record<string, Value> {
    // Low over the water the sky is open around you and the clouds stand far out; the higher you come, the closer they are.
    const low = clamp((CLOUDS - 4 - eye[1]) / (CLOUDS - 4 - UP)), h = ease(this.hole);
    return { cloud: this.cloud, gate: [x * .5, eye[2] * .45, h * (6 + 42 * low) - .01, h * (7 + 40 * low) + .01] };
  }

  /** The clouds first, small, into a picture of their own: before the lens opens. */
  prepare(com: Record<string, Value>, w: number, h: number, short: number): void {
    const { gl, paint } = this; if (!paint) return;
    const k = Math.min(1, short / Math.min(w, h)), W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k));
    if (this.small?.w !== W || this.small.h !== H) { this.free(); this.small = target(gl, W, H, this.half); }
    const s = this.small!; gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, s.fb); gl.viewport(0, 0, W, H); this.fill(paint.heaps, com);
  }
  private fill(q: Paint, ...vals: Record<string, Value>[]): void { const { gl } = this; use(gl, q, ...vals); gl.bindVertexArray(this.none); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  /** The sky and the sea, then the clouds before both. `through`: 0..1, how clearly the floor is seen through the water. */
  draw(com: Record<string, Value>, through: number, at: readonly [number, number]): void {
    const { gl, paint, small } = this; if (!paint || !small) return;
    const wake = new Float32Array(12); this.hits.forEach((h, i) => { wake[i * 4] = at[0] + h.x; wake[i * 4 + 1] = at[1] + h.z; wake[i * 4 + 2] = h.t; wake[i * 4 + 3] = h.big * Math.max(0, 1 - h.t / 7) ** 1.5; });
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(true);
    this.fill(paint.dome, com, { through, wake });
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); this.fill(paint.cover, com, { I: small.tex }); gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
  }
  /** Drops and white water in the air. */
  splash(com: Record<string, Value>, P: Palette, n: number, least: number, seen: (p: V3) => V3, turned: (d: readonly [number, number]) => [number, number]): void {
    const { gl, paint } = this; if (!paint) return;
    for (const h of this.hits) if (h.t < 2.1) { use(gl, paint.drops, com, { least, from: [...seen([h.x, UP - .1, h.z]), h.t], kick: [h.up, h.wide, h.big, 0], along: turned(h.way), c: P.lit.map((v, i) => (v * .6 + .3 * (P.lit[0] + P.lit[1] + P.lit[2]) / 3) * .8 + P.hor[i] * .1), glint: P.sunc.map((v) => v * .4) }); gl.bindVertexArray(this.none); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.round(n * (.4 + .6 * h.big))); }
  }
  /** What is left on the glass for a moment. */
  glass(asp: number, P: Palette): void {
    const { gl, paint } = this; if (!paint || this.wet > 2.1) return;
    use(gl, paint.glass, { asp, wet: this.wet, c: P.top.map((v, i) => v * .4 + P.hor[i] * .5), glint: P.lit.map((v) => v * .8) }); gl.bindVertexArray(this.none); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 40);
  }
  free(): void { if (this.small) { this.gl.deleteTexture(this.small.tex); this.gl.deleteFramebuffer(this.small.fb); this.small = undefined; } }
}
