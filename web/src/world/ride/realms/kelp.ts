// The kelp forest: great golden plants from the rocks to the surface, one slow swell running through all of it,
// and light falling between the leaves. Nothing is stored: every plant, leaf and fish knows its place from its number.
import type { V3 } from '../../math';
import { BEND, COMMON, GLASS, type Frame, type Friend, type Realm } from '../realm';
import type { Palette } from '../sky';

/** How high the surface lies. */
const TOP = 6.3;
/** One slow swell moves everything: the stems, the weeds, the surface, and the light that comes through it. q: place in the forest, repeating within 1000. */
const SWELL = `const float UP=${TOP.toFixed(2)};const float TAU=6.2831853;
// x: how far the water has pushed, y: how fast it pushes now.
vec2 surge(vec2 q){float a=T*.80-q.x*.23+q.y*${(16 * Math.PI / 500).toFixed(6)},b=T*1.13+q.x*.31+q.y*${(11 * Math.PI / 500).toFixed(6)};return vec2(.74*sin(a)+.30*sin(b),.74*cos(a)+.30*cos(b));}
// How steep the waves of the surface are.
vec2 steep(vec2 q){float a=T*1.0+dot(q,vec2(.36,${(48 * Math.PI / 500).toFixed(6)})),b=T*1.35+dot(q,vec2(-.52,${(84 * Math.PI / 500).toFixed(6)})),c=T*1.9+dot(q,vec2(1.05,${(130 * Math.PI / 500).toFixed(6)}));return vec2(.36,.30)*cos(a)*.42+vec2(-.52,.53)*cos(b)*.30+vec2(.72,.56)*cos(c)*.20;}
#define FALL normalize(sun+vec3(0.,1.05,0.))
// Where the leaves on the surface let the light through, 0..1.
float gap(vec2 q){vec2 s=q+vec2(surge(q).x*.55,0.);float m=textureLod(N,s*.037+vec2(T*.0008,0.),0.).b*.72+textureLod(N,s*.091+.3,0.).r*.34;return smoothstep(.50,.72,m)*(.80+.20*sin(T*1.0+dot(q,vec2(.36,${(48 * Math.PI / 500).toFixed(6)}))));}
vec2 above(vec3 w){vec3 b=FALL;return w.xz+b.xz/b.y*(UP-w.y)-vec2(0.,go);}
`;
/** Open water in any direction, and the shafts of light that stand in it. Everything far away drowns in exactly this. */
const WATER = `
float shafts(vec3 r,float t,vec3 from){vec3 b=FALL;vec2 o=above(from),d=r.xz-b.xz/b.y*r.y;float l=max(.04,length(d)),s=0.;d/=l;if(r.y>.01)t=min(t,(UP-from.y)/r.y);
 for(int i=0;i<3;i++){float R=i==0?4.:i==1?9.:17.,k=R/l;s+=clamp((t-k)*.25+.5,0.,1.)*exp(-k*.055)*smoothstep(.40,.66,textureLod(N,(o+d*R)*.037+vec2(T*.0008,0.),0.).b);}float a=atan(d.x,-d.y);
 return s*(.18+.95*smoothstep(.36,.66,textureLod(N,vec2(a*.62+T*.0021,.37+T*.0017),0.).b*.6+textureLod(N,vec2(a*1.7-T*.003,.81+T*.002),0.).r*.4));}
vec3 water(vec3 r,float s){float y=r.y;vec3 c=mix(hor,top,smoothstep(-.04,.50,y)*.72);c=mix(c,shade,smoothstep(.02,-.62,y)*.85);float d=max(dot(r,normalize(sun+vec3(0.,.25,0.))),0.);
 c+=sunc*(pow(d,5.)*.20+pow(d,26.)*.22);s*=s;return c+mix(sunc,lit,.3)*s/(1.+2.2*s)*.60*smoothstep(-.8,.30,y)*(.40+.60*d);}
`;
const AIR = `${SWELL}${WATER}
float net(vec2 q){vec2 a=q*.11+vec2(T*.0060,T*.0043),b=q*.13-vec2(T*.0052,-T*.0061);float l=1.-abs(textureLod(N,a,0.).b+textureLod(N,b+.37,0.).b-1.)*5.;l=clamp(l,0.,1.);return l*l;}
vec3 beam(vec3 w){vec2 q=above(w);float g=gap(q);return mix(sunc,lit,.3)*vec3(1.10,1.,.90)*(.30+g*(.66+1.2*net((q+steep(q)*.9)*1.4))*smoothstep(-6.,3.,w.y));}
vec3 soft(float y){float up=.5+.5*y;vec3 c=mix(shade,hor,.6)*(.45+.55*up)+top*.40*up*up;return mix(vec3(dot(c,vec3(.33))),c,.55);}
vec3 day(vec3 w,vec3 g,float ao){return (soft(g.y)+beam(w)*(max(0.,dot(g,FALL))*1.02+.10))*mix(.45,1.,ao);}
vec4 air(vec3 c,vec3 w,vec3 cam,float A){vec3 v=w-cam;float t=length(v);v/=t;c*=exp(-t*vec3(.017,.006,.014));float f=1.-exp(-max(0.,t-3.6)*.062);f=mix(f,1.,smoothstep(23.,37.,t));return vec4(mix(c,water(v,shafts(v,t,cam)),f),1.)*A;}`;

const sky = `${GLASS}${SWELL}${WATER}
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
// Rain on the surface, from below: rings that open, and a bright dent where a drop fell.
vec3 rings(vec2 q){vec3 s=vec3(0.);for(int k=0;k<2;k++){vec2 p=q*${(.8).toFixed(1)}+vec2(k)*.5,i=floor(p);i.y=mod(i.y,800.);float a=h(i+float(k)*17.),n=T*.75+a*9.,e=fract(n),R=e*.46;vec2 c=vec2(h(i+floor(n)),h(i+floor(n)+5.))*.3-.15,d=fract(p)-.5-c;float l=length(d),w=exp(-pow((l-R)/.035,2.))*(1.-e);s+=vec3(d/max(l,.01)*w,exp(-l*l*160.)*smoothstep(.22,.0,e));}return s;}
void main(){vec3 r=normalize(vec3(p/F,-1.))*V;vec3 c=water(r,shafts(r,60.,cam));
 if(r.y>.012){float t=(UP-cam.y)/r.y,f=exp(-max(0.,t-6.)*.056)*smoothstep(.012,.07,r.y);vec2 q=cam.xz+r.xz*t-vec2(0.,go),a=normalize(r.xz);
  vec2 s=steep(q)+(vec2(nb(q*.061+vec2(T*.006,0.)).g,nb(q*.053-vec2(0.,T*.007)).g)-.5)*1.7+(vec2(textureLod(N,q*.23+T*.011,1.).r,textureLod(N,q*.21-T*.012,1.).r)-.5)*.55*exp(-t*.03);vec3 ring=vec3(0.);if(look.x>0.){ring=rings(q)*exp(-t*.035);s+=ring.xy*2.2*look.x;}
  // The surface is a mirror for the forest below, except where a wave leans over far enough to be a window.
  float fine=(textureLod(N,q*.27+T*.013,1.).r+textureLod(N,vec2(q.x*.51+q.y*.13,q.y*.46)-T*.016,1.).g-1.)*exp(-t*.022),lean=dot(s,a)*.85+r.y*.62+fine*1.1,win=smoothstep(-.35,.95,lean)*.42+smoothstep(.20,.34,lean)*.30+smoothstep(.52,.60,lean)*.28,sp=max(0.,dot(normalize(vec3(a.x+s.x*.8+fine*.5,.62,a.y+s.y*.8+fine*.5)),normalize(sun+vec3(0.,.30,0.))));
  vec3 g=mix(mix(shade,hor,.62),top*.86+lit*.30,win)+sunc*(pow(sp,12.)*.24+pow(sp,70.)*1.1)*(.25+.75*win);g+=lit*ring.z*look.x*.5;
  // Leaves lying on it far off, close together over the plants and open over your way.
  vec2 z=q+vec2(surge(q).x*.55,0.)+s*.35;float o=gap(q),m=textureLod(N,vec2(z.x*.92+z.y*.13,z.y*.31-z.x*.10),0.).g*.55+textureLod(N,vec2(z.x*.34-z.y*.41,z.y*.72+z.x*.43),0.).r*.45+(textureLod(N,z*.083,0.).g-.5)*.7-(o-.35)*.26+.24*smoothstep(1.,5.,abs(q.x+wind.x*t*t))-.17,k=smoothstep(.48,.60,m);
  g=mix(g,vec3(.17,.125,.03)*(top*.5+lit*.5)+vec3(.86,.58,.12)*sunc*smoothstep(.72,.50,m)*(.12+.45*pow(sp,12.)),k*.90);
  c=mix(c,g,f);}
 c=c/(1.+max(0.,max(c.r,max(c.g,c.b))-.90)*.9);o=vec4(c+(texture(N,gl_FragCoord.xy/256.).a-.5)/140.,1);}`;

const LAND = `float land(vec2 q){float a=abs(q.x);return -2.80+.42*nb(q*.021).r+1.5*smoothstep(.42,.78,nb(q*.043+.2).b)*smoothstep(1.7,6.,a)+.34*nb(q*.127).b*smoothstep(.2,2.2,a)+.08*textureLod(N,q*.31,1.).g;}`;
/** Rock with pink crusts and brown turf, and gravel lying in the low places. */
const floor = `vec3 floor_(vec3 w,vec2 q,inout vec3 g,float far){vec2 u=vec2(q.x*1.13+q.y*.640,q.y*1.140-q.x*.62);vec4 a=nz(q*.37),b=nz(q*.113+.4),c=nz(u),d=nz(vec2(q.x*2.9-q.y*1.7,q.y*2.6+q.x*1.9));
 float mix_=(c.g-.5)*.22+(d.g-.5)*.12,low=smoothstep(.52,.60,b.r+.30*(a.g-.5)+mix_+.35*(normalize(g).y-.93)),peb=c.b*.62+d.b*.38;
 vec2 e=vec2(nz(u+vec2(.010,0.)).b-c.b,nz(u+vec2(0.,.010)).b-c.b)*(2.2-1.*low)*exp(-far*.05);g=normalize(g)-vec3(e.x,0.,e.y);
 vec3 rock=mix(vec3(.25,.21,.17),vec3(.56,.48,.38),a.g*.5+peb*.5);rock=mix(rock,mix(vec3(.50,.26,.31),vec3(.80,.54,.56),c.g),smoothstep(.50,.56,b.g+.4*(a.r-.5)+mix_)*.85);rock=mix(rock,mix(vec3(.30,.22,.08),vec3(.46,.24,.12),smoothstep(.40,.6,a.r))*(.45+1.1*d.g),smoothstep(.50,.56,a.b*.6+b.b*.45+mix_)*.9);
 float shell=smoothstep(.50,.62,a.r+mix_)*.8;vec3 sand=mix(vec3(.60,.53,.41)*(.86+.28*d.g),mix(vec3(.40,.33,.25),vec3(.80,.70,.56),smoothstep(.34,.70,peb)),shell);sand*=1.+.10*sin(q.y*6.2831853*1.4+q.x*2.1+a.r*9.+b.g*7.)*(1.-shell)*exp(-far*.05);return mix(rock*(.62+.62*smoothstep(.25,.65,peb)),sand,low)*(.66+.68*a.g);}`;

/** Where a plant stands. The big ones stand on the holdfasts, which the ride plants with the same numbers (propShader in earth.ts). */
const ROOT = `uniform mat3 V;uniform vec3 cam;uniform float asp,F,every,first,salt,sight;uniform vec2 span;
float h1(float x){return fract(sin(x*127.1+salt*17.3)*43758.5453);}
vec3 root(float n,out float id,out float side){float k=floor((go-6.)/every)+n+first;id=mod(k,1000./every);float z=go-(k+.8*h1(id))*every,r=h1(id+.31);side=mod(id+floor(h1(id+.77)*1.4),2.)*2.-1.;float x=side*(span.x+(span.y-span.x)*r*r);return vec3(x,land(vec2(x,z-go)),z);}
vec4 show(vec3 w){vec3 v=V*(w-cam);return vec4(v.x*F/asp,v.y*F,-v.z*1.002-.2002,-v.z);}
// The water you push aside: what stands close leans away while you pass, and swings back behind you.
float aside(vec3 r,float side){float a=r.z+1.2,near=exp(-pow(max(0.,abs(r.x)-1.2)*.75,2.));return near*(.62*exp(-a*a*.10)-.85*smoothstep(1.2,3.4,r.z)*exp(-max(0.,r.z-1.6)*.25)*cos((r.z-1.6)*1.1));}
// One stem of a plant: where it is, h metres above its foot.
vec3 stem(vec3 r,float id,float side,float j,float h,float tall){float a=h1(id+j*3.7+.5)*TAU,u=h/9.,s=surge(vec2(r.x,r.z-go)-vec2(h*.9,0.)).x;vec3 p=r+vec3(0.,h,0.);
 p.xz+=vec2(cos(a),sin(a))*(.05+.50*u)+(vec2(.15,.11)*sin(h*vec2(.83,1.07)+a+id)+vec2(.05,.05)*sin(h*vec2(2.1,1.7)+a*2.))*min(1.,h*.4);p.xz+=vec2(1.,.45)*s*1.05*pow(u,1.35)+vec2(side,0.)*aside(r,side)*smoothstep(.2,3.4,h);
 // At the surface it lies down along the swell.
 float over=p.y-UP+.75;over=over>1.2?over:max(0.,over+1.2)*max(0.,over+1.2)/4.8;p.y-=over*.90;p.x+=over*(.5+.35*sin(id+j));p.z+=over*.5;return p;}
`;
/** A leaf: a float at its foot, then a long rippled blade that streams with the water. ROWS of three points each. */
const BLADE: [string, string] = [
  `${COMMON}${SWELL}${BEND}${LAND}${ROOT}uniform float per,stems,rows,weed;out vec3 n,w,tone;out vec2 b;out float ao;
void main(){float i=float(gl_InstanceID),id,side;vec3 r=root(floor(i/per),id,side);float m=mod(i,per),j=mod(m,stems),k=floor(m/stems),e=h1(id*3.1+m*.713+.2),e2=h1(id*1.7+m*1.31+.6),e3=h1(id*2.3+m*.37+.9);
 // Along one edge and back along the other, the middle line shared.
 int v=gl_VertexID,R=int(rows);float row,s;if(v<2*R+2){row=float(v>>1);s=(v&1)==1?0.:-1.;}else{int q=v-2*R-2;row=float(q&1)==1.?float(R-1-(q>>1)):float(R-(q>>1));s=(q&1)==1?0.:1.;}
 float tall=min(UP+1.6-r.y,(.62+.75*h1(id+j*1.9))*9.),nodes=per/stems,u=row/rows,h=.75+(tall-.75)*(k+.25+.5*e)/nodes,tip=h/tall;
 vec2 now=surge(vec2(r.x,r.z-go)-vec2(h*.9,0.)+e);float L,W,rise,drop;vec3 o;
 if(weed>1.5){tip=.6;h=0.;L=.55+.55*e;W=.07+.05*e3;rise=.10*(e2-.5);drop=.10;o=vec3(r.x+(e-.5)*4.2,UP-.05-.16*e2,r.z+(e3-.5)*3.6);o.x+=surge(vec2(r.x,r.z-go)).x*.75;o.y+=.10*sin(T*1.+dot(vec2(o.x,o.z-go),vec2(.36,.301593)));}
 else if(weed>.5){tall=1.;L=(.26+.30*e)*(.7+.6*h1(id+.44));W=.020+.028*e2;rise=1.5-.9*e3;drop=.55;o=r+vec3(cos(e*TAU),0.,sin(e*TAU))*.12*e2-vec3(0.,.03,0.);tip=.5;h=0.;}
 else if(weed>1.5){}
 else{L=(.56+.50*e2)*mix(.62,1.,smoothstep(.0,.35,tip))*mix(1.,.45,smoothstep(.86,1.,tip));W=(.078+.056*e3)*mix(1.,.6,smoothstep(.86,1.,tip));rise=.55-.80*e;drop=.50+.60*e2;o=stem(r,id,side,j,h,tall);}
 float far=length(o-cam),a=k*2.39996+j*2.1+id+e2*.9;vec3 d=vec3(cos(a),0.,sin(a));d=normalize(d+vec3(.62,0.,.28)*now.y*(weed>.5?.5:1.)+vec3(.25,0.,.25));
 // Those over the way stay out of it.
 if(weed>1.5)d.y=0.;
 if(weed<.5){float in_=max(0.,-d.x*side)*(1.-smoothstep(.0,1.6,abs(o.x)-1.3));L*=1.-.45*in_;}
 float flut=.35*sin(T*1.25+e*TAU+dot(r.xz,vec2(.4,.0))+h*.5)+.20*sin(T*2.1+e2*TAU);
 // The float: a pear of air as thick as a thumb.
 float foot=.085/L*(weed>.5&&weed<1.5?0.:1.),t=max(0.,(u-foot)/(1.-foot));if(rows>5.&&weed<.5){float f=row/3.;if(row<3.5){u=foot*f;t=0.;}else{t=(row-3.)/(rows-3.);u=foot+(1.-foot)*t;}}
 float U=u+.0;vec3 P=o+L*(d*(U-.10*U*U)+vec3(0.,1.,0.)*(rise*U-drop*U*U+.045*sin(U*6.5-T*1.7+e*TAU)*U));vec3 A=normalize(d*(1.-.2*U)+vec3(0.,1.,0.)*(rise-2.*drop*U));
 vec3 S=normalize(cross(A,vec3(.02,1.,.01))),M=cross(S,A);float roll=(weed>1.5?(e3-.5)*.9+.4*flut:(e3-.5)*2.6+flut)+(e-.5)*1.7*U;vec3 s0=S*cos(roll)+M*sin(roll),nn=cross(A,s0);
 float bulb=row<3.5&&rows>5.&&weed<.5?.031*sqrt(max(0.,1.-pow(row/3.*2.-.86,2.)))+.003:0.,wide=W*pow(t,.45)*pow(max(0.,1.-t),.62)*1.75;
 if(bulb>0.){vec3 z=normalize(cross(A,cam-o));s0=z;nn=cross(z,A);if(dot(nn,cam-o)<0.)nn=-nn;wide=bulb;}wide=max(wide,(1.-t)*far*.0006);
 float fr=rows>5.?abs(s)*W*.46*sin(t*12.+s*1.6+e*TAU)*smoothstep(0.,.15,t):0.;P+=s0*s*wide+nn*(fr+abs(s)*wide*.30);
 n=nn*(bulb>0.?.55:1.)+(bulb>0.?s0*s*.85:-s0*s*.30)-A*(rows>5.?abs(s)*.45*cos(t*12.+s*1.6+e*TAU):0.);
 w=bend(P);b=vec2(t,s);ao=mix(.42,1.,smoothstep(0.,.55,U))*mix(.55,1.,smoothstep(0.,.45,tip));
 vec3 c=weed>.5&&weed<1.5?(h1(id+.66)<.55?mix(vec3(.46,.09,.13),vec3(.62,.20,.20),e):h1(id+.66)<.8?mix(vec3(.34,.24,.09),vec3(.48,.33,.12),e):mix(vec3(.22,.34,.12),vec3(.34,.46,.18),e)):mix(mix(vec3(.38,.27,.06),vec3(.60,.41,.09),e),vec3(.42,.37,.09),step(.74,e2));
 tone=c*mix(.8,1.12,e3);gl_Position=far>sight?vec4(2.,2.,2.,1.):show(w);}`,
  `in vec3 n,w,tone;in vec2 b;in float ao;out vec4 o;uniform vec3 cam;uniform float weed;${COMMON}${AIR}
void main(){vec3 e=cam-w;float far=length(e);e/=far;vec3 g=normalize(n);if(dot(g,e)<0.)g=-g;
 // Long wrinkles, as deep as they are close.
 float fine=exp(-far*.16);vec2 q=vec2(b.x*.42+tone.r*7.,b.y*.055+tone.g*9.);float a=texture(N,q).g,k=texture(N,q+vec2(0.,.010)).g-a;g=normalize(g+vec3(k,k*.6,-k)*7.*fine);
 float rib=smoothstep(.16,.0,abs(b.y))*(1.-b.x);vec3 al=tone*(.74+.55*a)*(1.+.22*rib),L=FALL,B=beam(w);
 float df=max(0.,dot(g,L)),through=max(0.,-dot(g,L)),toward=pow(max(0.,dot(-e,normalize(sun+vec3(0.,.3,0.)))),3.);
 vec3 c=al*(soft(g.y)*1.05+B*df*.90)*ao;
 // Lit through it is pure gold.
 vec3 gold=weed>.5&&weed<1.5?tone*1.5:tone*vec3(1.95,1.72,.80);c+=gold*B*(through*(.66+.50*toward)+.20)*(1.-.35*rib)*mix(ao,1.,.35)*(.72+.5*a);
 c+=B*pow(max(0.,dot(g,normalize(e+L))),34.)*.42*(weed>.5&&weed<1.5?.4:1.);
 vec3 l=lamp-w;c+=al*vec3(1.,.60,.24)*(.3+2.2*night)*exp(-dot(l,l)*.20);o=air(c,w,cam,1.);}`,
];
const STEM: [string, string] = [
  `${COMMON}${SWELL}${BEND}${LAND}${ROOT}uniform float stems,rows;out vec3 w,n;out float t;
void main(){float i=float(gl_InstanceID),id,side,j=mod(i,stems),u=float(gl_VertexID>>1)/rows,s=float(gl_VertexID&1)*2.-1.;vec3 r=root(floor(i/stems),id,side);float tall=min(UP+1.6-r.y,(.62+.75*h1(id+j*1.9))*9.),h=.35+(tall-.35)*u;
 vec3 p=stem(r,id,side,j,h,tall),q=stem(r,id,side,j,h+.1,tall),a=normalize(q-p),z=normalize(cross(a,cam-p));float far=length(p-cam);p+=z*s*max(.012*(1.-.4*u),far*.0006);n=normalize(cam-p)*.6+z*s*.8;w=bend(p);t=h;gl_Position=far>sight?vec4(2.,2.,2.,1.):show(w);}`,
  `in vec3 w,n;in float t;out vec4 o;uniform vec3 cam;${COMMON}${AIR}void main(){vec3 g=normalize(n);o=air(vec3(.42,.29,.09)*(day(w,g,.8)+beam(w)*.45),w,cam,1.);}`,
];

/** A small fish, drawn from its number: a pressed oval body, a forked tail, fins. x from nose to tail. */
const FISH = `float hf(float x){return fract(sin(x*91.7)*43758.5453);}
void fish(int v,float beat,out vec3 p,out vec3 n,out vec2 b){
 if(v<144){int s=v/24,q=(v%24)/6,c=v%6;float x=float(s+(c==1||c==2||c==4?1:0))/6.,a=float(q+(c>=2&&c!=3?1:0))*1.5707963;if(c==0||c==3)a=float(q)*1.5707963;if(c==1)a=float(q)*1.5707963;if(c==5||c==2||c==4)a=float(q+1)*1.5707963;if(c==5)x=float(s)/6.;
  float H=.21*pow(sin(3.1416*pow(clamp(x*.94+.015,0.,1.),.72)),.85)+.018,W=H*.40;p=vec3(.5-x*.80,H*cos(a),W*sin(a));n=normalize(vec3(.25*(.4-x),cos(a)*.42,sin(a)));b=vec2(x,cos(a));}
 else{int c=(v-144)%3,f=(v-144)/3;vec2 t=f==0?(c==0?vec2(-.27,.02):c==1?vec2(-.52,.17):vec2(-.41,.0)):f==1?(c==0?vec2(-.27,-.02):c==1?vec2(-.52,-.17):vec2(-.41,.0)):f==2?(c==0?vec2(.18,.17):c==1?vec2(-.06,.29):vec2(-.24,.05)):(c==0?vec2(-.02,-.17):c==1?vec2(-.16,-.26):vec2(-.25,-.05));p=vec3(t,0.);n=vec3(0.,.2,1.);b=vec2(1.1,sign(t.y)*.4);}
 float k=max(0.,.30-p.x);p.z+=.20*k*k*sin(beat-k*4.)*2.2;}
`;
/** `kind` 0: a school that comes towards you and parts around you. 1: fish that hold their place behind the stems. */
const SCHOOL: [string, string] = [
  `${COMMON}${SWELL}${BEND}${LAND}${ROOT}${FISH}uniform float kind,ph;uniform vec3 at;out vec3 n,w,c;out vec2 b;
void main(){float i=float(gl_InstanceID),e=hf(i),e2=hf(i+31.),e3=hf(i+57.),id,side;vec3 p,q,o,f;fish(gl_VertexID,ph*(6.+3.*e)+i,p,q,b);
 if(kind<.5){o=vec3((e-.5)*3.4+.4*sin(T*.5+i),(e2-.5)*1.7+.25*sin(T*.4+i*2.),(e3-.5)*7.);o+=at;float x=o.x,k=exp(-o.z*o.z*.055),R=1.75*k;float s=x<0.?-1.:1.;o.x=s*sqrt(x*x+R*R);o.y+=k*.25*(e2-.3);f=normalize(vec3(s*.45*k*sign(-o.z),.12*sin(T*.6+i),1.));}
 else{vec3 r=root(floor(i/3.)*2.,id,side);vec2 s=surge(vec2(r.x,r.z-go));o=r+vec3(side*(.25+.5*e)+s.x*.30,1.1+3.6*e2+.12*sin(T*.7+i*3.),-.3-.5*e3+s.x*.12);f=normalize(vec3(-.95,.08*sin(T*.5+i),.35+.4*(e-.5))*(1.+.0*s.y));}
 vec3 z=normalize(cross(f,vec3(0.,1.,0.))),u=cross(z,f);float S=kind<.5?.19+.07*e2:.17+.10*e3;w=bend(o+(f*p.x+u*p.y+z*p.z)*S);n=f*q.x+u*q.y+z*q.z;c=kind<.5?vec3(.34,.42,.46):e<.5?vec3(.62,.44,.20):vec3(.44,.42,.36);gl_Position=show(w);}`,
  `in vec3 n,w,c;in vec2 b;out vec4 o;uniform vec3 cam;${COMMON}${AIR}
void main(){vec3 g=normalize(n),e=normalize(cam-w);if(dot(g,e)<0.)g=-g;float back=smoothstep(-.35,.75,b.y);vec3 al=mix(c*1.45+.12,c*.42,back);al=mix(al,vec3(.02),smoothstep(.024,.014,length((b-vec2(.115,.22))*vec2(1.,.16))));
 vec3 k=al*day(w,g,1.)+beam(w)*pow(max(0.,dot(g,normalize(e+FALL))),20.)*.5+beam(w)*.16*(1.-back);o=air(k,w,cam,1.);}`,
];
/** Bubbles. `kind` 0: a string of them from a holdfast now and then. 1: what a raindrop drives under the surface. */
const BUBBLES: [string, string] = [
  `${COMMON}${SWELL}${BEND}${LAND}${ROOT}uniform float kind;out vec2 q;out float a;out vec3 w;
void main(){float i=float(gl_InstanceID),id,side,s;vec3 o;q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
 if(kind<.5){vec3 r=root(floor(i/12.)*3.,id,side);float j=mod(i,12.),t=T*.11+h1(id+.4)*7.,g=floor(t),u=fract(t)*1.5-j*.030-.02*h1(id+j),on=step(.35,h1(id+g*.13+.7));float y=u*8.6;o=r+vec3(.12+.10*sin(y*1.6+j*1.3+id)*min(1.,y),.35+y,.12+.09*cos(y*1.9+j));o.x+=surge(vec2(r.x,r.z-go)).x*pow(max(0.,y)/9.,1.3);s=(.018+.022*h1(id+j*.7))*(1.+y*.10);a=on*step(0.,u)*(1.-smoothstep(UP-.5,UP-.1,o.y));}
 else{float t=T*.55+hf_(i)*13.,g=floor(t),u=fract(t),x=(hf_(i+g*.7)-.5)*13.,z=-2.-hf_(i+g*.31+4.)*17.+fract(t)*2.;float d=.95*sin(min(1.,u*1.3)*3.1416)*(.5+hf_(i+9.));o=vec3(x,UP-.12-d+.1*sin(i),z);s=.020+.035*hf_(i+2.);a=smoothstep(0.,.08,u)*smoothstep(1.,.7,u);}
 w=bend(o);vec3 v=V*(w-cam);v.xy+=q*s*vec2(1.,.9);gl_Position=a<.01?vec4(2.,2.,2.,1.):vec4(v.x*F/asp,v.y*F,-v.z*1.002-.2002,-v.z);}`.replace('float h1(', 'float hf_(float x){return fract(sin(x*91.7)*43758.5453);}\nfloat h1('),
  `in vec2 q;in float a;in vec3 w;out vec4 o;uniform vec3 cam;${COMMON}${SWELL}
void main(){float d=length(q);if(d>1.)discard;float rim=smoothstep(.45,.95,d)*smoothstep(1.,.92,d),t=length(w-cam),f=exp(-max(0.,t-3.6)*.075),hi=smoothstep(.34,.12,length(q-vec2(.32,.42)));vec3 c=mix(top,lit,.6)*(rim*(.55+.45*q.y)+.06)+sunc*hi*.8;o=vec4(c*a*f,(rim*.35+hi*.5)*a*f);}`,
];

const stops: [number, Palette][] = [
  [0, { top: [.030, .075, .080], hor: [.013, .042, .046], sunc: [.30, .42, .42], lit: [.20, .33, .32], shade: [.008, .026, .030] }],
  [.30, { top: [.42, .36, .20], hor: [.15, .20, .14], sunc: [1, .62, .30], lit: [.84, .62, .36], shade: [.05, .085, .065] }],
  [.62, { top: [.55, .66, .38], hor: [.17, .33, .25], sunc: [1, .86, .48], lit: [.92, .92, .62], shade: [.055, .135, .110] }],
  [1, { top: [.60, .80, .52], hor: [.17, .39, .32], sunc: [1, .95, .66], lit: [.92, 1, .74], shade: [.055, .165, .140] }],
];
type Tint = Partial<Record<keyof Palette, V3>>;
/** The same water in another light. */
const under = (by: Tint): [number, Palette][] => stops.map(([at, p]) => [at, Object.fromEntries((Object.keys(p) as (keyof Palette)[]).map((k) => [k, p[k].map((v, i) => v * (by[k]?.[i] ?? 1))])) as unknown as Palette]);

const SWIM = [.20, 0, 6, .1] as const, SEAL = [.13, .16, 1.5, .06] as const;
const PUP: Friend = { id: 'seal', name: 'seal pup', size: 1.15, swim: [.16, .2, 2.2, .06], side: 1, voice: 'piano' };
const OTTER: Friend = { id: 'divingOtter', name: 'little otter', size: 1.1, swim: [.13, .08, 2.1, .1], voice: 'flute' };
const LION: Friend = { id: 'seaLion', name: 'little sea lion', size: 1.25, swim: [.06, .75, 1.9, .08], voice: 'strings' };
const RAY: Friend = { id: 'batRay', name: 'bat ray', size: 1.15, swim: [.03, .60, 1.8, .06], voice: 'strings' };
const TURTLE: Friend = { id: 'turtle', name: 'turtle', size: .95, swim: [0, 1.1, 1.7, .2], voice: 'clarinet' };
const GARIBALDI: Friend = { id: 'garibaldi', name: 'garibaldi', size: .66, swim: [.16, .3, 3.2, .1], side: 1, voice: 'flute' };
const ROCKFISH: Friend = { id: 'rockfish', name: 'rockfish', size: .70, swim: [.16, .3, 2.8, .1], side: 1, voice: 'clarinet' };

/** Numbers of the big plants, shared with the holdfast they stand on: the ride makes the same salt from the name. */
const EVERY = 1.25, SPAN = [1.75, 7.5] as const, HOLD = 'kelp-holdfast', SALT = HOLD.length + HOLD.charCodeAt(HOLD.length - 1) * .37;
const school = { z: -60, x: 0, y: 0, wait: 4, last: 0, ph: 0 };

function bodies(f: Frame) {
  const { gl, com, none, paint, tier } = f, blades = [100, 88, 68, 52][tier], sight = [40, 38, 35, 32][tier];
  gl.bindVertexArray(none);
  const leaves = (rows: number, from: number, count: number, of: Record<string, number | readonly number[]>) => {
    f.use(paint.blade, { ...com, every: EVERY, span: SPAN, salt: SALT, sight, stems: 4, per: blades, weed: 0, rows, first: from, ...of });
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4 * rows + 3, count * ((of.per as number) ?? blades));
  };
  const near = Math.ceil(11 / EVERY), all = Math.ceil((sight + 6) / EVERY), back = Math.ceil((sight - 5) / 1.25);
  leaves([12, 11, 9, 8][tier], 0, near, {});
  leaves(4, near, all - near, {});
  // Behind them the forest goes on, paler and paler.
  leaves(3, 11, back - 2, { every: 1.25, span: [3.6, 17], salt: 5.3, per: tier > 1 ? 32 : 48 });
  // Leaves that lie on the surface.
  leaves(3, 8, Math.ceil((sight - 6) / 2), { every: 2, span: [1.5, 11], salt: 8.1, per: tier > 1 ? 24 : 36, stems: 36, weed: 2 });
  leaves(3, 0, Math.ceil((tier > 1 ? 18 : 26) / .5), { every: .5, span: [.35, 7], salt: 2.9, per: 16, stems: 16, weed: 1 });
  for (const [first, count, of] of [[0, all, {}], [11, back - 2, { every: 1.25, span: [3.6, 17], salt: 5.3 }]] as const) {
    f.use(paint.stem, { ...com, every: EVERY, span: SPAN, salt: SALT, sight, stems: 4, rows: 14, first, ...of });
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 30, count * 4);
  }
  // The school comes when it likes: towards you, around you, and away behind you.
  const dt = Math.max(0, Math.min(.1, f.time - school.last)); school.last = f.time; school.ph += dt * (.5 + .5 * f.fast);
  if (school.wait > 0) { school.wait -= dt; if (school.wait <= 0) { school.z = -40; school.x = (Math.random() - .5) * 1.2; school.y = .5 + Math.random() * .9; } }
  else { school.z += dt * (.8 + .55 * f.speed); if (school.z > 11) school.wait = 14 + Math.random() * 20; }
  const fish = { ...com, every: EVERY, span: SPAN, salt: SALT, sight, ph: school.ph, first: 0 };
  if (school.wait <= 0) { f.use(paint.school, { ...fish, kind: 0, at: [school.x, school.y, school.z] }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 156, [90, 80, 56, 40][tier]); }
  f.use(paint.school, { ...fish, kind: 1, first: 2 }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 156, tier > 1 ? 24 : 36);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
  f.use(paint.bubbles, { ...fish, kind: 0 }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 84);
  if (f.place.look[0]) { f.use(paint.bubbles, { ...fish, kind: 1 }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 60); }
  gl.depthMask(true); gl.disable(gl.BLEND);
}

export const realm: Realm = {
  id: 'kelp', sky, air: AIR, land: LAND, floor, stops, veil: [.70, .95, .78], bodies,
  more: { blade: BLADE, stem: STEM, school: SCHOOL, bubbles: BUBBLES },
  props: [
    { id: HOLD, near: .3, far: .01, size: [.75, 1.25], from: SPAN[0], to: SPAN[1], every: EVERY, turn: .06, sink: .08 },
    { id: 'kelp-boulder', near: .3, far: .01, size: [.8, 3.2], from: 1.7, to: 9, every: 4, turn: .22, sink: .16, paint: 460 },
    { id: 'kelp-ledge', near: .3, far: .01, size: [.9, 3.4], from: 1.9, to: 10, every: 5, turn: .16, sink: .12, paint: 460 },
    { id: 'kelp-stones', near: .3, far: .01, size: [.8, 2], from: .2, to: 7, every: 2.5, turn: .06, sink: .05, paint: 360 },
    { id: 'kelp-urchins', near: .3, far: .01, size: [.5, .95], from: .5, to: 5, every: 4, turn: .10, sink: .02, paint: 300 },
    { id: 'kelp-anemones', near: .3, far: .01, size: [.45, .85], from: .9, to: 5.5, every: 8, turn: .12, sink: .06 },
  ],
  lens: { near: 1.05, far: .7, glow: .32, shade: .22 },
  trail: { bit: 'ring', c: [.90, .98, .84], size: .040, life: 2.6, rise: .42 }, stir: { bit: 'puff', c: [.46, .44, .32], size: .30, life: 3, rise: .06, solid: .5 },
  dust: { c: [.42, .42, .28], size: .008, fall: .02, count: 110 },
  places: {
    study: {
      carrier: { id: 'seal', name: 'seal', size: 3.1, swim: SEAL, side: 1, seat: .06 },
      friends: [PUP, RAY, GARIBALDI, TURTLE, OTTER],
      shoals: [{ id: 'garibaldi', count: 10, size: .26, at: [1.65, .1, -9], spread: [.6, .5, .9], speed: .3, swim: SWIM }],
      guest: { id: 'sardine', size: .45, way: 'dart', swim: SWIM, side: 1 }, look: [0, 0, 0, 0],
      stops: under({ top: [.90, .97, 1.08], sunc: [.92, .97, 1.12], lit: [.90, .98, 1.10], hor: [.90, 1, 1.12] }),
    },
    relax: {
      carrier: { id: 'divingOtter', name: 'sea otter', size: 3.1, swim: [.11, .06, 1.4, .1], seat: .06 },
      friends: [OTTER, LION, TURTLE, RAY, ROCKFISH],
      shoals: [{ id: 'silverside', count: 22, size: .24, at: [1.7, .3, -9], spread: [.7, .5, 1], speed: .3, swim: SWIM }],
      guest: { id: 'batRay', size: .9, way: 'dart', swim: [.03, .60, 1.8, .06] }, look: [0, 0, 0, 0],
      stops: under({ top: [1.22, .98, .66], sunc: [1, .84, .60], lit: [1.05, .90, .66], hor: [1.32, 1, .70], shade: [1.35, 1, .75] }),
    },
    rain: {
      carrier: { id: 'seal', name: 'seal', size: 3.1, swim: SEAL, side: 1, seat: .06 },
      friends: [PUP, TURTLE, ROCKFISH, RAY],
      shoals: [{ id: 'rockfish', count: 10, size: .27, at: [1.65, -.1, -9], spread: [.6, .5, .9], speed: .25, swim: SWIM }],
      guest: { id: 'rockfish', size: .5, way: 'dart', swim: SWIM, side: 1 }, look: [1, 0, 0, 0],
      stops: under({ top: [.62, .66, .86], sunc: [.42, .50, .66], lit: [.52, .60, .82], hor: [.86, .80, 1], shade: [.85, .85, 1] }),
    },
    nature: {
      carrier: { id: 'seaLion', name: 'sea lion', size: 3.1, swim: [.05, .62, 1.3, .08], seat: .04 },
      friends: [LION, GARIBALDI, TURTLE, PUP, RAY],
      shoals: [{ id: 'silverside', count: 26, size: .24, at: [1.7, .35, -9], spread: [.8, .5, 1], speed: .4, swim: SWIM }],
      guest: { id: 'garibaldi', size: .5, way: 'dart', swim: SWIM, side: 1 }, look: [0, 0, 0, 0],
      stops: under({ top: [.86, 1.06, 1.24], sunc: [1, 1.02, 1.16], lit: [.96, 1.03, 1.16], hor: [.86, 1.10, 1.26], shade: [.85, 1.05, 1.25] }),
    },
  },
};
