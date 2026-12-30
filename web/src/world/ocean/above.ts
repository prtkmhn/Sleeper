// Everything above the water: the sky with its sun or moon, the clouds you glide over, and the same sea seen from above. The clouds are
// those of the ride, but they lie where they lie: over a place in the one ocean, and wherever you go up or down they open for you. Each of the
// four worlds up here has a sky and a sea of its own (aloft.ts): only in Move do you glide among the clouds, elsewhere they stand far out. What is drawn here is only drawn while your eye is out of the water.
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
import { ALOFT, SKIES, VEIL } from './aloft';

/** The clouds, and how much of them lies between two points. `cloud`: how high the heaps tower, how much is open, the wind (below 0: mist), nothing.
 *  `gate`: around which point, as you see it, they open; how wide, and how softly. Metres everywhere, height 0 where you glide. */
const DECK = `uniform float cloudShape;uniform vec4 cloud,gate;const float CL=${CLOUDS.toFixed(1)};float lod=0.,cov=1.,heap=0.;
float deck(vec3 w){if(cloudShape>.5&&cloudShape<3.5){cov=0.;heap=0.;return -2.3;}
 vec2 q=place(w)+T*vec2(.21,.13);vec4 a=textureLod(N,q*.016,max(0.,lod-1.7)),m=textureLod(N,q.yx*.007+vec2(0.,.21),max(0.,lod-3.));float b=a.b*(2.-a.b),R=length(w.xz-gate.xy),free=smoothstep(gate.z+gate.w,gate.z,R),e=w.x-lamp.x,z=smoothstep(-2.6,-.2,w.z);
 // Move: towers that stand on low banks, and open valleys between them. Where you are they have always just parted.
 if(cloudShape>3.5){float k=textureLod(N,q*.004+vec2(.37,.11),max(0.,lod-3.)).r*.58+m.r*.30+a.r*.12-free*.9-.24*smoothstep(48.,12.,R);cov=smoothstep(.45,.52,k);heap=smoothstep(8.,30.,R)*smoothstep(.40,.52,k)*smoothstep(.45,.80,textureLod(N,q*.004+vec2(.21,.05),max(0.,lod-3.)).b);
  return -2.3+cov*(.5+1.7*b)+heap*(9.+10.*smoothstep(.34,.68,m.g))*(.62+.46*b);}
 cov=smoothstep(cloud.y-.13,cloud.y+.13,m.r*.62+a.r*.38-free*.9);float P=smoothstep(.40,.78,m.b);heap=smoothstep(5.,19.,R)*P*(2.-P)*(.35+.65*smoothstep(.36,.58,m.r))*cloud.x*(.42+.95*m.g)*(1.+.16*sin(T*.10+a.g*9.));
 return -2.3+cov*(.40+1.30*b+heap*(3.7+1.9*b))-cov*z*(.75*exp(-e*e*2.2)-.20*exp(-(abs(e)-1.15)*(abs(e)-1.15)*7.))*smoothstep(12.,4.,R);}
float seen(vec3 a,vec3 w){float s=1.;lod=1.;for(int i=0;i<6;i++){float f=1.-.018*exp2(float(i)*.95);if(w.y<CL-2.3&&i<3)f=(CL-2.1+.45*float(i)-a.y)/min(-.01,w.y-a.y);vec3 k=mix(a,w,clamp(f,0.,1.));float h=k.y-CL,d=min(deck(k)-h,(h+2.3)*1.6)-(1.-cov)*.7;s*=1.-.9*smoothstep(-.35,.45,d);}return s;}
`;
const LIGHT = `vec3 soften(vec3 c){float m=max(c.r,max(c.g,c.b));return m<.84?c:c*(.84+.18*(1.-exp(-(m-.84)/.18)))/m;}
float beams(vec3 r){vec3 a=normalize(cross(sun,vec3(0,1,0))),b=cross(a,sun);float k=atan(dot(r,a),dot(r,b))/6.28318;
 return smoothstep(.38,.92,textureLod(N,vec2(k*2.+T*.0019,T*.0011+.4),0.).r*.62+textureLod(N,vec2(k*5.-T*.0027,.7),0.).r*.38);}
vec3 haze(vec3 r,float d){return hor+sunc*(pow(d,5.)*.17+pow(d,40.)*.18+pow(d,7.)*.11*beams(r));}
`;
/** The sky, and under it the sea: to its edge, lit as the hour is, with the reef and the forest shining up through it. Behind what stands before it, over what lies under it. */
const dome = `${GLASS}${SEA}${LINE}${DECK}${LIGHT}uniform float through,disc_;uniform vec4 wake[3],feet[8];
${VEIL}
float crowns(vec2 q){vec2 j=(nz(q*.007).rg-.5)*46.,k=q+j;return nz(vec2(k.x*.019+k.y*.013,k.y*.019-k.x*.013)).r*.46+nz(vec2(k.x*.031-k.y*.022,k.y*.031+k.x*.022)).g*.30+nz(q*.005+.3).b*.24;}
vec3 air_(vec3 r,float d){float y=max(r.y,0.),g0=1.-exp(-y*(cloudShape==2.?2.2:cloudShape==3.?2.6:3.2));return mix(hor,top,g0)+lit*.22*g0*(1.-g0)*(1.-night);}
// Clouds that stand far out are painted. a: turns round the horizon, and height; above 0 it is in one of them.
float mass(vec2 a,float base,float tall,float s){float e=nb(vec2(a.x*s*.5+.13,.37)).r*.62+nb(vec2(a.x*s*1.5,.71)).g*.38,n=nb(vec2(a.x*s*1.5+.3,a.y*s*.24)).b,m=nb(vec2(a.x*s*4.+.6,a.y*s*.64+.2)).b;return (base+tall*smoothstep(.34,.74,e)-a.y)/tall+(n-.60)*.95+(m-.55)*.42;}
/** White to the side of the sun, blue-violet away from it, with a bright seam, and the haze of the distance over their feet. */
void cumuli(inout vec3 c,inout float over,vec2 a,vec2 to,float d,float base,float tall,float s,float far){float k=mass(a,base,tall,s),A=smoothstep(.0,.16,k);if(A<=0.)return;
 float l=clamp(.42+(k-mass(a+to*tall*.16,base,tall,s))*1.5,0.,1.),h=clamp((a.y-base)/tall,0.,1.),seam=exp(-k*7.)*(.30+.9*pow(d,4.));
 vec3 q=mix(mix(shade,top,.25)*1.06+hor*.10,lit*.96,smoothstep(.10,.95,l*.72+.42*h))+sunc*seam*.42;q=mix(q,hor,clamp(far+(1.-far)*.72*smoothstep(.55,.0,h),0.,1.));c=mix(c,q,A);over=max(over,A);}
/** Low banks at dawn, one behind the other, and the sun always stands in the open sky between them: their under sides burn where it comes in below. */
void banks(inout vec3 c,inout float over,vec2 a,float d){for(int i=3;i>=0;i--){float f=float(i),low=i<2?0.:1.,mid=sun.y+(i==0?-.150:i==1?-.078:i==2?.098:.190),w=nb(vec2(a.x*(4.+f)+f*.27+T*.00010*(1.+f),f*.31+.1)).r,u=nb(vec2(a.x*(11.+2.*f)+f*.4-T*.00016,a.y*1.5+f*.13)).g,v=nb(vec2(a.x*34.,a.y*6.+f*.3)).b;
 float th=(.014+.030*smoothstep(.36,.70,w))*(1.+.10*f),k=(a.y-mid-.05*(w-.5))/th+(u-.5)*1.5+(v-.55)*.55*smoothstep(-.6,.6,a.y-mid),A=smoothstep(1.05,.35,abs(k))*smoothstep(.40-.10*(1.-low),.54,w)*(.95-.13*low),l=smoothstep(.75,-.95,k);
 vec3 q=mix(mix(shade,top,.34)*1.05,mix(hor,sunc,.60)*1.12+.05,l*(.22+.78*pow(d,3.)))+sunc*pow(d,16.)*.35*l;q=mix(q,hor,i==0?.45:i==1?.22:.10);c=mix(c,q,A);over=max(over,A);}}
vec3 heaven(vec3 r,float d){float y=max(r.y,0.),win=max(cloud.z,0.);vec3 c=air_(r,d);vec2 k=abroad(r.xz)/(y+.14);float m=nb(k*vec2(.05,.028)+vec2(T*.0004,.1)).r,fi=texture(N,k*vec2(.31,.036)+vec2(m*.12,T*.0008*(1.+2.*win))).g*.6+texture(N,k*vec2(.83,.07)+vec2(m*.3,T*.0011)).r*.4;
 float ci=smoothstep(.40,.74,m)*smoothstep(.30,.72,fi)*smoothstep(.03,.24,y),over=0.;if(cloudShape>1.5&&cloudShape<3.5)ci*=.35;c+=(lit*.55+sunc*pow(d,6.)*.6)*ci*(1.-.75*night)*(1.08-c)*(.45+.35*win);
 c+=sunc*(1.-c*.55)*(pow(d,5.)*.15+pow(d,40.)*.24+pow(d,320.)*.42+pow(d,7.)*.10*beams(r));
 if(cloudShape>.5){vec2 e=abroad(r.xz),E=abroad(sun.xz),a=vec2(atan(e.x,-e.y)*.15915494,y),to=vec2(fract(atan(E.x,-E.y)*.15915494-a.x+.5)-.5,(sun.y+.14-y)*.16);to=normalize(to+1e-4)*vec2(.16,1.);
  if(cloudShape==1.){cumuli(c,over,a,to,d,.035,.115,6.,.52);cumuli(c,over,a+vec2(.31,0.),to,d,.004,.070,10.,.36);}
  if(cloudShape==2.)cumuli(c,over,a,to,d,.008,.055,8.,.66);
  if(cloudShape==3.)banks(c,over,a,d);
  if(cloudShape==4.){cumuli(c,over,a,to,d,.045,.15,6.,.44);cumuli(c,over,a+vec2(.17,0.),to,d,.0,.085,10.,.26);}}
 // The disc has a soft rim, thin cloud goes before it, and nearer the horizon it swims in the haze.
 float big=disc_*disc_,veil_=.5*ci+.5*smoothstep(.45,.8,nb(vec2(atan(r.x,-r.z)*1.3+T*.0010,r.y*7.)).r)*smoothstep(.62,.25,sun.y),disc=smoothstep(1.-.00128*big,1.-.00032*big,d)*(1.-.45*veil_)*(1.-.55*over),core=smoothstep(1.-.0011*big,1.,d);
 vec2 e=abroad(r.xz),g=vec2(atan(e.x,-e.y)*60.,r.y*70.),i=floor(g);float s=fract(sin(dot(i,vec2(127.1,311.7)))*43758.5);vec2 f=fract(g)-.5;c+=night*step(.93,s)*exp(-dot(f,f)*60.)*(.5+.5*sin(T*1.5+s*99.))*smoothstep(.04,.3,y)*(1.-ci*.6)*(1.-disc)*(1.-over);
 vec3 day_=mix(vec3(1.,.74,.44),vec3(1.,.985,.93),smoothstep(.45,.9,sunc.g))*(1.02+.10*core),moon=vec3(1.,.96,.88)*(.8+.25*nz(p*1.1).r);
 if(cloudShape==3.)day_=vec3(1.12,.95,.80);
 return mix(soften(c),mix(day_,moon,night),disc);}
// Four long waves that never run quite alike. Their numbers are whole turns in a thousand metres.
float waves(vec2 u,float far,out vec2 s){float n=nb(u*.012).r*7.;vec4 a=vec4(u.x*.238761+u.y*.691150,u.x*-.622035+u.y*1.130973,u.x*1.897522+u.y*1.759292,u.x*.094248-u.y*.389557)+n*vec4(.7,1.,1.5,.5)+T*vec4(.62,.83,1.2,.44),k=vec4(.24,.15,.09,.34)*vec4(1.,far,far*far,1.)*sqrt(far),D=cos(a)*k*(.55+.45*max(cloud.z,0.));
 s=vec2(dot(D,vec4(.2388,-.6220,1.8975,.0942)),dot(D,vec4(.6912,1.131,1.7593,-.3896)));return dot(sin(a),k);}
float h1(vec2 k){return fract(sin(dot(k,vec2(127.1,311.7)))*43758.5453);}
/** Something has just touched the still water, here and there: rings run out and are gone. */
void touches(vec2 q,inout vec2 s,inout float glint){for(int i=0;i<2;i++){float B=i==0?25.:40.,every=i==0?9.:13.;vec2 k=mod(floor(q/B),1000./B);float u=T/every+h1(k)*7.,n=floor(u);u-=n;if(h1(k+n*.37+3.)<.30)continue;vec2 v=(fract(q/B)-vec2(.3+.4*h1(k+n*.71),.3+.4*h1(k+n*.13+9.)))*B;
 float R=length(v),w=u*B*.30,h=R-w,a=exp(-h*h*1.3)*(1.-u)*smoothstep(0.,.06,u)*smoothstep(B*.30,B*.22,R);s+=v/max(R,.2)*sin(h*3.6)*a*.30;glint+=a*(.5+.5*cos(h*3.6));}}
vec4 sea(vec3 r,float d,float t,out float white){vec2 q=place(cam+r*t),s;float far=1./(1.+t*.016),win=max(cloud.z,0.),a=waves(q,far,s),long_=0.,crest=0.,glint=0.,still=cloudShape==2.?.035:cloudShape==3.?.14:cloudShape==4.?.55:1.;
 vec2 vM=inward(q-at)+vec2(0.,.72);
 s-=abroad(vM*vec2(.83,.39))*moundAt(q);
 s+=((texture(N,q*.09+T*vec2(.004,.010)).rg-.5)*.10+(texture(N,q*.32+T*vec2(-.011,.017),-.7).gr-.5)*.24+(texture(N,vec2(q.x*1.02+q.y*.43,q.y*1.02-q.x*.43)+T*vec2(.03,.05),.3).rg-.5)*.36)*(.35+.65*far);if(t<70.)s+=(texture(N,vec2(q.x*2.21-q.y*1.37,q.y*2.21+q.x*1.37)+T*vec2(-.05,.07),.3).gr-.5)*.30*(1.-t/70.)*step(cloudShape,.5);s*=.70+.30*win;s*=still;a*=still;
 // Ocean: a long swell from far away, sixty metres from one crest to the next, and a shorter one across it.
 if(cloudShape==1.){vec2 v=q+(nb(q*.006+vec2(0.,T*.0003)).rg-.5)*34.;float x=dot(v,vec2(.0251327,.1005310))-T*.42,y=dot(v,vec2(-.0753982,.1570796))-T*.60;long_=.62*(.5+.5*sin(x))*(.5+.5*sin(x))+.38*(.5+.5*sin(y))*(.5+.5*sin(y));
  s=s*.62+vec2(.0251327,.1005310)*cos(x)*1.05+vec2(-.0753982,.1570796)*cos(y)*.42;float n=nb(q*.017+vec2(T*.0006,0.)).r;crest=smoothstep(.60,.84,long_+.62*(n-.5));}
 if(cloudShape==2.)touches(q,s,glint);
 // Whatever stands in the water moves it a little: slow rings in the still lagoon, a white edge in the swell.
 float foot=0.;if(cloudShape>.5&&cloudShape<3.5)for(int i=0;i<8;i++){vec4 k=feet[i];if(k.w<=0.)continue;vec2 v=q-k.xy;float R=length(v),h=R-k.z;if(h>16.)continue;if(cloudShape==1.)foot=max(foot,exp(-max(0.,h-1.2*sin(T*.62+R*.2+k.x))*.34));else{s+=v/max(R,.2)*sin(h*1.9-T*1.15)*exp(-max(h,0.)*.34)*.034;foot=max(foot,exp(-max(0.,h)*.55));}}
 // Where somebody broke through, rings run out and white water lies for a while.
 white=0.;for(int i=0;i<3;i++){vec4 k=wake[i];if(k.w<=0.)continue;vec2 v=q-k.xy;float R=length(v),w=1.+k.z*2.1,h=R-w;s+=v/max(R,.2)*sin(h*5.)*exp(-h*h*1.6)*.5*k.w;float n=nz(q*.23+k.xy*.1).r*.55+nz(q*.61-T*.01).g*.45;white+=k.w*smoothstep(.36+.30*(1.-k.w),.62+.22*(1.-k.w),n+.34*exp(-R*R/(1.5+k.z*2.4))+.16*exp(-h*h*3.))*smoothstep(w*1.35,w*.5,R);}
 vec3 n=normalize(vec3(-s.x,1.,-s.y));n.xz=inward(n.xz);s=-n.xz/n.y;vec3 R=reflect(r,n);R.y=abs(R.y);float fr=min(.02+.98*pow(1.-clamp(dot(-r,n),0.,1.),5.),.75);
 // What lies under it: bright over the sand, deep blue where the floor falls away, golden green over the forest.
 vec3 under;
 if(cloudShape>.5){under=mix(shade,top,.62)*vec3(.36,.66,.76);float z=nb(q*.0052+.2).r*.62+nb(q*.021).g*.38;
  if(cloudShape==1.)under=mix(under*vec3(.70,.92,1.02),(top*.55+lit*.30)*vec3(.26,.86,.80),.78*long_*long_+.10*(z-.5));
  // A lagoon a few metres deep over cream-coloured sand.
  if(cloudShape==2.){under=mix((top*.62+lit*.24)*vec3(.66,1.02,.94),(lit*.72+top*.20)*vec3(.98,.99,.86),smoothstep(.36,.66,z));under*=.95+.10*(nz(q*.11).b-.5);}
  if(cloudShape==3.)under=mix(shade,top,.45)*vec3(.86,.88,1.);
  if(cloudShape==4.)under=mix(under*vec3(.72,.98,1.06),top*vec3(1.02,1.24,1.04)+lit*vec3(.0,.05,.05),.66+.7*(z-.5));}
 else{float deep_=UP-land(q),w=wood(q),l=lane(q);under=mix(shade,top,.55)*vec3(.34,.62,.70);vec3 shoal=(top*.65+lit*.25)*vec3(.34,.95,.92);
 under=mix(under,shoal,.62*exp(-max(0.,deep_-5.)*.16))*(1.-.22*l*(1.-w)*exp(-max(0.,deep_-7.)*.10));
 if(w>.02){under=mix(under,(top*.45+lit*.2)*vec3(.15,.46,.40),min(1.,w*1.6)*.92);vec2 z=q+vec2(surge(q).x*.55,0.);float fa=smoothstep(30.,140.,t),big=crowns(q),h=mix(L0(z*.21).g*.5+L0(z*.083).r*.35+L0(z*.6).r*.25,big*.8+L0(z*.21).g*.24,fa),k=smoothstep(mix(.46,.28,fa),mix(.62,.66,fa),h+mix(.16,.26,fa)*(l-.72))*w;under=mix(under,mix(under*vec3(.72,.98,.62),mix(vec3(.06,.13,.06),vec3(.46,.38,.13),L0(z*.43).b*L0(z*.43).b)*(lit*.7+sunc*.3),.42),k);}}
 under*=max(.6,.96+.39*a+.53*dot(s,vec2(-.35,.9)));
 // The still waters are mirrors: what stands in the sky lies in them once more.
 float mirror=cloudShape==2.?.40+.55*fr:cloudShape==3.?.44+.60*fr:fr;vec3 sky_=mirror>fr?heaven(normalize(vec3(R.x,max(R.y,.004),R.z)),min(.9985,max(dot(R,sun),0.))):mix(hor,top,1.-exp(-R.y*3.2));if(mirror>fr)mirror=min(mirror,.90);
 vec3 c=mix(under,sky_,mirror),hv=normalize(sun-r);vec2 h0=hv.xz/hv.y,g=s+h0;float q_=.0022+.00009*t,path=dot(h0,h0),wide=cloudShape==1.?.075:cloudShape==4.?.050:cloudShape==3.?.030:.018;
 // The clouds throw their shade on it.
 lod=2.;vec3 up=cam+r*t+sun*((CL-1.7-UP)/max(sun.y,.12));deck(up);float dark=1.-.5*cov*smoothstep(140.,40.,t);if(cloudShape==4.)dark=1.-.62*smoothstep(.47,.60,nb(q*.0042+T*.0005).r*.66+nb(q*.015+T*.0005).g*.34);c*=cloudShape==4.?.26+.74*dark:.55+.45*dark;
 float spark=exp(-dot(g,g)/q_),gold=0.;
 if(cloudShape<.5)c+=sunc*(1.7*spark+.30*exp(-path*13.))*dark*smoothstep(0.,.05,sun.y+.03);
 // A wide path of light: soft all over, and brighter where a wave leans the right way. It never crackles.
 else{vec2 b=h0*vec2(1.,.42)+s*.55;float w=exp(-dot(b,b)/wide);gold=w;c+=sunc*w*(cloudShape==1.?.40+.42*long_+.95*spark:cloudShape==2.?.16+.5*spark:cloudShape==3.?.30+.7*spark:.22+.62*spark)*dark*smoothstep(0.,.05,sun.y+.03);}
 float lace=smoothstep(.36,.76,texture(N,q*vec2(1.7,1.1)+T*.006,-1.).g*.55+texture(N,q*.47).r*.45);white=clamp(white*(.20+1.05*lace)+smoothstep(.30,.62,a*.7+(texture(N,q*.085+T*.003).g-.5)*.9-.06)*lace*.62*win*far*step(cloudShape,.5),0.,1.)*mix(.12,1.,smoothstep(1.2,7.,t));
 // Foam lies along the crests in long torn lines, and slides down their backs.
 if(cloudShape==1.){float w=nz(vec2(q.x*.060+q.y*.012,q.y*.19-q.x*.045)+vec2(0.,T*.0035)).r*.55+nz(vec2(q.x*.21,q.y*.52)-T*.002).g*.45,line_=1.-smoothstep(.0,.085,abs(w-.50));white=max(white,crest*(.16+.84*line_)*.62*smoothstep(330.,60.,t)*smoothstep(22.,80.,t));white=max(white,smoothstep(.28,.85,foot+.7*(w-.5))*(.45+.55*lace)*.92);}
 else if(cloudShape>1.5&&cloudShape<3.5){c*=1.-.30*foot;c+=lit*glint*.16;}
 c=mix(c,(lit*.80+shade*.30)*(.6+.4*dark),white*.92);
 float R1=length((cam+r*t).xz-song.xy),k=(R1-song.z)/(.35+song.z*.10);c+=sunc*exp(-k*k)*song.w*.35;
 float mi=max(-cloud.z,0.),fog=1.-(1.-veiled(t))*exp(-.007*mi*t);
 // Mist lies on the water at dawn, thin here and thick there, and wanders.
 if(cloudShape==3.){float m=nb(q*.0062+T*vec2(.00045,.0003)).r*.62+nb(q*.024-T*vec2(.0007,0.)).g*.38;fog=1.-(1.-fog)*(1.-.80*smoothstep(.44,.72,m)*smoothstep(30.,120.,t));return vec4(mix(c,mix(hor,lit,.22)+sunc*(pow(d,5.)*.17+pow(d,40.)*.18),fog)+sunc*gold*(.20+.16*nb(q*vec2(.05,.11)).r),fr);}
 return vec4(mix(c,haze(r,d),fog),fr);}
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
const heaps = `${GLASS}${SEA}${LINE}${DECK}${LIGHT}${VEIL}uniform sampler3D N3;
float puff(vec3 x){vec3 i=floor(x),f=x-i;f=f*f*(3.-2.*f);return abs(2.*texture(N3,(i+f+.5)/128.).r-1.);}
void main(){vec3 r=normalize(vec3(p/F,-1.))*V;o=vec4(0);if(line(p)<0.||cloudShape>.5&&cloudShape<3.5)return;bool tall=cloudShape>3.5;vec3 Ls=normalize(tall?vec3(sun.x*.8-.35,sun.y+.75,sun.z*.35):sun+vec3(0.,.35,0.));
 float sd=max(dot(r,sun),0.),j=texture(N,gl_FragCoord.xy/256.).a,A=0.,relief=.9,was=-9.,H=cam.y-CL,t=.5+.6*j,Z=1.,f=.6,mi=max(-cloud.z,0.),end=260.;int lit_=0;vec3 C=vec3(0),fog=haze(r,sd);
 // Only where the ray is among them: between their flat feet and the highest heads.
 if(abs(r.y)>1e-4){float lo=(-2.34-H)/r.y,TOP_=cloudShape>3.5?17.:7.,hi=(TOP_-H)/r.y;t=max(t,min(lo,hi)+.3*j);end=min(end,max(lo,hi));}else if(H>17.||H<-2.34)return;
 float st=.4+t*.02;
 for(int i=0;i<48;i++){if(t>end)break;vec3 w=cam+r*t,q=vec3(w.x,w.y-CL,w.z);lod=log2(max(1.,t*.075));
  float h=deck(w),d=min(h-q.y,(q.y+2.3)*1.6)-(1.-cov)*.7,amp=.55+(tall?2.1:.75)*min(heap,1.);
  if(d>-amp){vec2 u=place(w);vec3 v=vec3(u.x,q.y-T*.085,u.y);f=puff(v*.512)*.62+puff(v*1.28+7.)*.38;if(t<22.)f+=(puff(v*3.2)-.45)*.17*(1.-t/22.);if(tall)f=mix(f,puff(v*.150+3.)*.60+f*.40,min(heap*1.4,1.));f=mix(f,.46,smoothstep(tall?110.:34.,tall?250.:120.,t)*.8);d+=(f-.42)*amp*1.9;}
  if(d>0.){if(was<0.){float back=st*d/(d-was);t-=back;q-=r*back;d=.03;lit_=0;}was=1.;st=max(.07,t*.017)*(1.+2.*A);float a=1.-exp(-(d+.02)*st*24.);
   if(lit_==0||lit_==3){float e1=tall?2.2:1.2,e2=tall?8.:4.6,l1=deck(w+Ls*e1)-q.y-Ls.y*e1,l2=deck(w+Ls*e2)-q.y-Ls.y*e2;Z=exp(-max(0.,l1+.55)*(tall?.55:1.2)-max(0.,l2+.3)*(tall?.14:.35));if(tall){vec2 u=place(w);vec3 v=vec3(u.x,q.y-T*.085,u.y),o_=vec3(abroad(Ls.xz),0.);o_=vec3(o_.x,Ls.y,o_.y);float f1=puff(v*.150+3.)*.66+puff(v*.512)*.34,f2=puff((v+o_*1.9)*.150+3.)*.66+puff((v+o_*.7)*.512)*.34;relief=clamp(.50+(f1-f2)*2.7,0.,1.);}}lit_++;
   // Blue-violet where the light does not reach, never dark; white where it does, and silver along the edge that stands before the sun.
   float up=tall?clamp((q.y+2.3)/13.,0.,1.):clamp((q.y+2.3)/1.7,0.,1.),ao=tall?.62+.38*smoothstep(.10,.60,f):.72+.28*smoothstep(.05,.62,f),thin_=exp(-d*2.2)*(1.-A);vec3 c=mix(shade*.92+hor*.07,mix(shade,top,.22)*1.02+lit*.16,up)*ao+(lit*(tall?.62:.58)+sunc*.12)*Z*(.42+.58*ao)+sunc*thin_*pow(sd,4.)*.55;
   // A tower is made of a thousand round heads: every one of them is white above and blue below.
   if(tall)c=mix(shade*mix(.86,1.04,ao)+hor*.05,lit*1.02,clamp(relief*.62+.30*Z+.22*up-.17,0.,1.))+sunc*thin_*(.10+.70*pow(sd,4.));
   // From below their feet are lit by the sea.
   c+=mix(top,lit,.5)*.20*(1.-up)*smoothstep(1.,-6.,H);
   float R=length(q.xz-song.xy),k=(R-song.z)/(.35+song.z*.10);c+=mix(sunc,vec3(1.,.85,.6),.5)*exp(-k*k)*song.w*1.25;vec3 L=w-lamp;c+=vec3(1.,.62,.26)*night*1.1*exp(-dot(L,L)*.9);
   c=mix(c,fog,tall?veiled(t)*.9:1.-exp(-t*(.0088+.012*mi)));
   C+=(1.-A)*a*c;A+=(1.-A)*a;if(A>.985)break;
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
const PROGRAMS: Record<string, [string, string]> = { dome: [FULL, dome], heaps: [FULL, heaps], cover: [FULL, cover], drops, glass, ...ALOFT };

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
const SONGS = Object.keys(SKY.places), NOBODY = new Float32Array(32);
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
    const of = (s: string) => palette(light, SKIES[s]?.stops ?? SKY.places[s]?.stops ?? SKY.stops as Stops), a = of(this.song); if (this.blend >= 1) return a;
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
    const { gl, paint } = this, shape = com.cloudShape as number; if (!paint) return;
    const k = Math.min(1, short / Math.min(w, h)), W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k));
    if (this.small?.w !== W || this.small.h !== H) { this.free(); this.small = target(gl, W, H, this.half); }
    const s = this.small!; gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, s.fb); gl.viewport(0, 0, W, H);
    // Only in Move and over the reefs do clouds lie round you; elsewhere there is nothing to march through.
    if (shape < 1 || shape > 3) this.fill(paint.heaps, com);
  }
  private fill(q: Paint, ...vals: Record<string, Value>[]): void { const { gl } = this; use(gl, q, ...vals); gl.bindVertexArray(this.none); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  /** The sky and the sea, what stands in it (`things`), then the clouds before all of them. `through`: 0..1, how clearly the floor is seen through the water. */
  draw(com: Record<string, Value>, through: number, at: readonly [number, number], feet?: Float32Array, things?: (paint: Record<string, Paint>) => void): void {
    const { gl, paint, small } = this; if (!paint || !small) return;
    const wake = new Float32Array(12); this.hits.forEach((h, i) => { wake[i * 4] = at[0] + h.x; wake[i * 4 + 1] = at[1] + h.z; wake[i * 4 + 2] = h.t; wake[i * 4 + 3] = h.big * Math.max(0, 1 - h.t / 7) ** 1.5; });
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(true);
    const shape = com.cloudShape as number; this.fill(paint.dome, com, { through, wake, feet: feet ?? NOBODY, disc_: SKIES[this.song]?.disc ?? 1 }); things?.(paint); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); if (shape < 1 || shape > 3) this.fill(paint.cover, com, { I: small.tex }); gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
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
