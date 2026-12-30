// The dark deep: moonlight from very far above, silt and old rock, glass animals, small living lights. Made to fall asleep in:
// slow, blue and dim, and nothing in it ever flashes.
import { BEND, COMMON, type Frame, type Friend, GLASS, type Prop, type Realm } from '../realm';
import type { Palette } from '../sky';

/** A valley between slopes. look.x: how high they rise, look.y: how rough they are. */
const LAND = `float land(vec2 q){float r=nb(vec2(.37,q.y*.006)).r,d=abs(q.x-(r-.5)*5.),w=smoothstep(1.6,12.,d);vec4 a=nb(q*.018+.21),b=nb(q*.053);
 return -3.35+.55*(b.r-.5)+w*(.9+(1.6+5.2*look.x)*smoothstep(.30,.75,a.b))+(.25+look.y)*smoothstep(1.2,4.,d)*(b.b-.35);}`;

/** The colour of the water in a direction. Everything far away drowns in it, so sky and ground meet without a line. The moon is only a glow. */
const WATER = `float moon(){return smoothstep(-.03,.25,sun.y);}
vec3 water(vec3 r){float m=moon(),y=r.y,d=max(0.,dot(r,sun)),d4=d*d*d*d;vec3 c=mix(hor,top,smoothstep(-.02,.62,y)*(.45+.55*m));c=mix(c,shade,smoothstep(.02,-.62,y)*.75);
 return (c+lit*(d4*.10+pow(d,18.)*.17+pow(d,90.)*.10)*m)*(.60+.40*m);}
const float THICK=.066;`;

const sky = `${GLASS}${WATER}
float egg(vec2 q,vec2 c,vec2 r){return length((q-c)/r)-1.;}
void main(){vec3 r=normalize(vec3(p/F,-1.))*V;float y=r.y,m=moon(),az=atan(r.x,-r.z)-wind.x*40.;vec3 c=water(r);float up=y-wind.y*40.;
 // Somebody very large passes by, very far away, once in a while.
 float t=fract(T/140.+look.w),o_=smoothstep(.0,.10,t)*smoothstep(.62,.50,t);if(o_>0.){float s=1.+.35*look.x;vec2 q=(vec2(az,up)-vec2(mix(-.55,.62,t*1.7),.155+.03*sin(T*.05)))/.088/s;float b=.05*sin(T*.55-q.x*1.6)*smoothstep(.4,-1.,q.x);q.y-=b+.06*q.x;
  float h=min(egg(q,vec2(.34,.0),vec2(.66,.185)),egg(q,vec2(-.34,.02),vec2(.72,.095)));vec2 k=q-vec2(-1.02,.03+b);h=min(h,egg(vec2(k.x+abs(k.y)*.9,abs(k.y)),vec2(.0,.085),vec2(.055,.13)));vec2 f=q-vec2(.42,-.12);f=vec2(f.x*.8+f.y*.6,f.y*.8-f.x*.6);h=min(h,egg(f,vec2(-.02,-.13),vec2(.055,.19)));
  c*=1.-.21*o_*smoothstep(.36,-.42,h);}
 // Ridges, one behind the other, their feet in the haze.
 float ha=.030+.15*nb(vec2(az*.42+.13,.30)).b*(.5+.7*look.x)+.012*nb(vec2(az*2.6,.6)).g,hb=-.004+.13*nb(vec2(az*.60+.61,.77)).r*(.5+.6*look.x)+.016*nb(vec2(az*3.4,.2)).g,foot=smoothstep(-.01,.15,up);
 vec3 low=water(vec3(r.x,-.01,r.z));c=mix(c,mix(shade,low,.80),smoothstep(.010,-.012,up-ha)*foot*.75);c+=lit*.030*m*exp(-pow((up-ha)/.010,2.))*foot;c=mix(c,mix(shade,low,.56),smoothstep(.009,-.009,up-hb)*foot*.85);c+=lit*.020*m*exp(-pow((up-hb)/.007,2.))*foot;
 // A curtain of living light, far off: it takes many breaths to come and to go.
 float e=pow(max(0.,sin(T*.045+look.w*6.)),3.);if(e>.002){float f=nb(vec2(az*.5+up*.10+T*.0016,.45)).r*.75+nb(vec2(az*1.5-up*.16-T*.0030,.12)).b*.45,g=smoothstep(.42,.98,f)*(.7+.6*nb(vec2(az*3.4+T*.002,.8)).r),h=smoothstep(-.02,.07,up-.03*f)*smoothstep(.36,.08,up);c+=vec3(.06,.30,.34)*g*h*e*.34;}
 // Beams, wide and almost not there, that wander.
 vec3 s=V*sun;vec2 at=s.xy/max(.01,-s.z)*F+vec2(0.,.75),q=p-at;float a=atan(q.x,-q.y),b=nb(vec2(a*.34+T*.0011,.31)).b*.65+nb(vec2(a*.90-T*.0014,.72)).r*.5;
 c+=lit*smoothstep(.46,.92,b)*exp(-length(q)*.80)*smoothstep(1.5,.2,abs(a))*smoothstep(-.02,.30,y)*.20*m;
 o=vec4(max(vec3(0.),c)+(texture(N,gl_FragCoord.xy/256.).a-.5)/120.,1);}`;

/** Moonlight falls in slow pools; what lies between is lit by the water itself. Nothing here may shine into tired eyes: what is bright is held back. */
const air = `${WATER}
vec3 day(vec3 w,vec3 g,float ao){float up=.5+.5*g.y,m=moon(),df=max(0.,dot(g,normalize(sun+vec3(0.,1.05,0.))));vec2 q=w.xz-vec2(0.,go);float pool=smoothstep(.36,.68,nb(q*.031+vec2(T*.0013,T*.0009)).r);
 return ((mix(shade,hor,.6)*(.55+.9*up)+mix(top,lit,.42)*(.14+.52*up*up))*(.60+.40*m)+lit*(df*df*(.34+.86*pool)+.15*max(0.,g.z))*m)*mix(.35,1.,ao);}
vec4 air(vec3 c,vec3 w,vec3 cam,float A){vec3 d=w-cam;float t=length(d);c/=1.+.95*max(0.,max(c.r,max(c.g,c.b))-.30);return vec4(mix(water(d/t),c,exp(-max(0.,t-3.6)*THICK)),1.)*A;}`;

const floor = `float h2(vec2 i){return fract(sin(dot(i,vec2(127.1,311.7)))*43758.5453);}
vec3 floor_(vec3 w,vec2 q,inout vec3 g,float far){vec4 a=nz(q*.51),b=nz(q*.113),c=nz(q*.027),d=nz(q*1.7);float close=exp(-max(0.,far-6.)*.10);
 // Somebody small has walked here.
 float l=abs(c.r-.5)*9.+.25*(b.b-.5),track=smoothstep(.10,.05,abs(l-.10))*close*smoothstep(.45,.6,b.r);
 vec2 k=q*.625,i=floor(k),f=(fract(k)-.5-(vec2(h2(mod(i,625.)+3.),h2(mod(i,625.)+5.))-.5)*.5)*1.6;float s=h2(mod(i,625.)),rr=length(f),an=atan(f.y,f.x)+s*40.,star=step(.80,s)*smoothstep(.034,.012,rr*abs(sin(2.5*(an+.5*sin(rr*16.+s*9.))))/2.5+.010*step(rr,.03))*smoothstep(.36,.28,rr)*close;
 // Small hills of silt, pressed by the current; pebbles, and the holes of those who live below.
 float wave=sin(q.y*5.0265+q.x*1.6+a.r*7.+b.b*9.);vec2 k2=q*2.5,i2=floor(k2),f2=fract(k2)-.5-(vec2(h2(mod(i2,2500.)+1.),h2(mod(i2,2500.)+2.))-.5)*.6;float s2=h2(mod(i2,2500.)+7.),r2=length(f2*vec2(1.,1.35)),stone=step(.95,s2)*smoothstep(.24,.15,r2)*close,hole=step(s2,.035)*smoothstep(.09,.02,r2)*close*.7;
 g=normalize(g+(vec3(a.r-.5,0.,a.b-.5)*.8+vec3(b.b-.5,0.,b.r-.5)*.9+vec3(d.g-.5,0.,d.r-.5)*.5)*(.25+.75*close)+vec3(.05,0.,.13)*wave*close-vec3(0.,.35,0.)*track+vec3(f2.x,0.,f2.y)*(stone*5.-hole*4.));
 float rock=smoothstep(.80,.62,g.y+.25*(a.g-.5)-.3*stone);vec3 al=vec3(.285,.425,.580)*(.62+.42*a.g+.34*b.r+.22*(d.g-.5));al=mix(al,vec3(.10,.135,.19)*(.6+.9*a.g),max(rock,stone*.35));
 return al*(1.-.30*track)*(1.-.7*hole)+vec3(.13,.11,.16)*star;}`;

// ---- glass animals. One bell makes the jellies, and the swimming bells of the long chain.

/** v: 0 at the crown, 1 at the rim. a: round it. c: how far it is drawn together. k: width, height, how far it closes (3.14 all the way), lobes at the rim. */
const BELL = `vec3 bell(float v,float a,float c,vec4 k){float t=v*k.z,lap=smoothstep(.78,1.,v)*k.w,r=k.x*sin(t)*(1.-.28*c*v*v)*(1.+lap*.05*cos(a*16.)),y=k.y*cos(t)*(1.+.18*c)-lap*k.y*.10*(1.+cos(a*16.));return vec3(r*cos(a),y,r*sin(a));}`;
const VIEW = `vec4 seen(vec3 w){vec3 v=V*(w-cam);return vec4(v.x*F/asp,v.y*F,-v.z*1.002-.2002,-v.z);}`;
/** A thin thread that always faces you, never thinner than a point. */
const THREAD = `vec4 thread(vec3 a,vec3 b,float side,float r,out float fade){vec3 A=V*(a-cam),B=V*(b-cam);vec2 d=B.xy/max(.2,-B.z)-A.xy/max(.2,-A.z);d=length(d)>1e-6?normalize(d):vec2(1.,0.);float w=r*F/max(.2,-A.z),k=max(w,fine);fade=min(1.,w/k);vec4 P=vec4(A.x*F/asp,A.y*F,-A.z*1.002-.2002,-A.z);P.xy+=vec2(-d.y/asp,d.x)*side*k*max(.2,-A.z);return P;}`;

const JELLY: [string, string] = [
  `${COMMON}${BEND}uniform mat3 V,M;uniform vec3 cam,C;uniform float asp,F,S,ph,kind,seed,fine;uniform vec4 shape,limbs;uniform vec2 grid;out vec3 w,n;out vec2 q;out float inner,thin;${VIEW}${BELL}${THREAD}
float h1(float x){return fract(sin(x*127.1+seed*311.)*43758.5453);}
vec3 put(vec3 b,float s){const float ct=.80,st=.60;b=vec3(b.x*ct+b.y*st,b.y*ct-b.x*st,b.z);b.x-=.34*s*s;return M*(b*S)+C;}
vec3 hang(float i,float s,float l){float a=(i+.4*h1(i))/limbs.y*6.2832,c=pow(.5+.5*sin(ph-.5),2.);vec3 r=bell(limbs.x>0.?.985:.62,a,c,shape);float d=s*l;return r*vec3(1.-.25*s,1.,1.-.25*s)+vec3(.075*sin(ph*.5-d*4.2+a*2.)+.05*sin(T*.31+d*2.+seed*9.),-d,.075*cos(ph*.46-d*3.8+a*3.)+.05*sin(T*.27+d*2.4+a))*vec3(min(1.,d*1.6),1.,min(1.,d*1.6));}
void main(){thin=1.;inner=0.;float i=float(gl_InstanceID),side=float(gl_VertexID&1),k=float(gl_VertexID>>1);
 if(kind<.5){inner=step(grid.x,i);float v=(mod(i,grid.x)+side)/grid.x,a=k/grid.y*6.2832,c=pow(.5+.5*sin(ph),2.);vec4 s=shape;if(inner>.5){s.x*=.86;s.y*=.62;}
  const float e=.02;vec3 b=bell(v,a,c,s),x=bell(min(v+e,1.02),a,c,s)-bell(max(0.,v-e),a,c,s),z=bell(max(v,.03),a+e,c,s)-bell(max(v,.03),a-e,c,s);n=normalize(cross(z,x));if(dot(n,b)<0.)n=-n;const float ct=.80,st=.60;n=M*vec3(n.x*ct+n.y*st,n.y*ct-n.x*st,n.z);
  w=put(b,0.);q=vec2(v,a);gl_Position=seen(w);}
 else if(kind<1.5){float s=k/grid.y,arm=mod(i,4.),turn=floor(i/4.)*1.57,a=arm*1.5708+.6+seed*5.+s*1.3,l=limbs.z;vec3 d=vec3(cos(a+turn),0.,sin(a+turn)),o_=vec3(-d.z,0.,d.x);side=side*2.-1.;
  float wide=(.075+.02*l)*sin(3.14*min(1.,.16+s*.86))*(1.-.45*s),wave=ph*.62-s*4.6+arm*1.4;vec3 c=vec3(cos(a)*.035*(1.+s),shape.y*.12-s*l,sin(a)*.035*(1.+s))+vec3(sin(wave),0.,cos(wave*.9+1.))*.085*s*(1.+.4*l);
  w=put(c+d*side*wide+o_*side*sin(s*34.+arm*2.+T*.35+side)*.030*(1.-.5*s),s*l*.8);n=M*normalize(o_+.7*d*sin(s*34.+arm*2.));q=vec2(s,side);gl_Position=seen(w);}
 else{float s=k/grid.y,l=limbs.w*(.55+.6*h1(i+3.));vec3 a=put(hang(i,s,l),s*l*.8);w=a;n=vec3(0.,1.,0.);q=vec2(s,side*2.-1.);gl_Position=thread(a,put(hang(i,s+.03,l),(s+.03)*l*.8),side*2.-1.,.0052*S*(1.-.6*s),thin);}
 w=bend(w);}`,
  `${COMMON}${WATER}in vec3 w,n;in vec2 q;in float inner,thin;out vec4 o;uniform vec3 cam,tone,core;uniform float kind,on,ph,sort,shown;
void main(){vec3 e=cam-w;float t=length(e);e/=t;vec3 g=normalize(n);float d=abs(dot(g,e)),rim=pow(1.-d,2.4),m=moon(),far=exp(-max(0.,t-3.6)*THICK)*smoothstep(.6,1.6,t)*shown;vec3 L=lamp-w;
 vec3 moonlit=lit*(.34+.66*(.5+.5*g.y))*(.35+.65*m),warm=vec3(1.,.66,.36)*exp(-dot(L,L)*.42)*.5,light=moonlit+warm;vec3 c;float A,own=.10+.90*on;
 if(kind<.5){float v=q.x,u=fract(q.y*2.5465),x=abs(u-.5);
  if(sort>1.5){ // A comb jelly: clear as water, eight rows of small combs that split the light.
   float r=abs(fract(q.y*1.27324)-.5),row=smoothstep(.115,.03,r)*smoothstep(.05,.2,v)*smoothstep(.93,.75,v),comb=.45+.55*sin(v*120.);vec3 bow=.5+.5*cos(6.2832*(v*1.3-T*.085+vec3(.0,.30,.62)));
   c=tone*light*(.05+.85*rim+.05*inner)+row*comb*mix(tone,bow*vec3(.75,1.,1.),.75)*(.10+.32*own)*(1.-.5*inner)+core*exp(-pow((v-.45)*5.,2.))*inner*(.03+.12*own)*d;A=.04+.30*rim+row*.12;}
  else{float canal=smoothstep(.10,.02,x)*smoothstep(.16,.5,v),fork=smoothstep(.09,.02,abs(abs(u-.5)-.22))*smoothstep(.55,.8,v),qa=(fract(q.y*.63662)-.5)*1.5708,ring=smoothstep(.055,.0,abs(length((v*vec2(cos(qa),sin(qa))-vec2(.34,0.))*vec2(1.15,1.))-.155)),hem=smoothstep(.84,.97,v),dots=smoothstep(.62,.80,nz(vec2(q.y*1.1141,v*.8)).g)*smoothstep(.95,.3,v);
   float heart=exp(-v*v*9.),moonj=step(sort,.5);
   c=tone*light*(.085+.95*rim+.20*canal+.10*fork+.28*hem+.10*dots)+core*light*ring*.55*moonj*(1.-inner*.4);A=.07+.42*rim+.10*canal+.16*hem+.14*ring*moonj;
   c+=(core*(ring*.34*moonj+heart*(.30-.12*moonj))+mix(tone,vec3(.30,.85,1.),.6)*(hem*.20+canal*.13+.035+rim*.10))*own*(.86+.14*sin(ph));
   if(inner>.5){c*=.55;A*=.55;}}}
 else if(kind<1.5){float x=abs(q.y),lace=nz(vec2(q.x*2.1,q.y*.17+.4)).g,hole=smoothstep(.36,.60,lace+.25*x);c=mix(core,tone,.35)*light*(.20+.55*hole+.35*smoothstep(.55,1.,x))+core*own*(.05+.16*hole)*(1.-.6*q.x);A=(.16+.34*hole)*smoothstep(1.,.70,q.x);c*=smoothstep(1.,.70,q.x);c*=.72;A*=.8;}
 else{float bead=.55+.45*smoothstep(.3,.9,sin(q.x*46.));c=(tone*light*.75+mix(tone,vec3(.3,.8,1.),.5)*own*.22)*bead;A=.28;float f=thin*(1.-q.x*.85)*smoothstep(0.,.03,q.x+.02);c*=f;A*=f;}
 o=vec4(c*far,clamp(A,0.,1.)*far);}`,
];

/** The long chain: its way through the water in metres, from the head back under you, round behind, and far ahead in one wide bow. */
const CHAINWAY = `const float PART=4.7;vec3 way(float s){if(s<PART){float k=smoothstep(.9,3.2,s);return vec3(1.25-s,.05*sin(s*1.2-T*.42)*k-.06*k*(s-.9),.16*k*sin(s*.95-T*.33));}
 float t=s-PART,k=min(1.,t*.10);return vec3(-2.2+t*.94,.10+.0135*t*t*(1.-.006*t)+(.55*sin(t*.46-T*.19)+.16*sin(t*1.1-T*.31))*k,-2.45*cos(t*.205+.12*sin(T*.07))-.42*sin(t*.62-T*.15)*k);}
vec3 out_(vec3 p){return bend(M*p+C);}`;
const CHAIN: [string, string] = [
  `${COMMON}${BEND}uniform mat3 V,M;uniform vec3 cam,C;uniform float asp,F;uniform vec2 grid;uniform vec3 run;out vec3 w,n;out vec2 q;out float s_,big,shut;${VIEW}${BELL}${CHAINWAY}
float h1(float x){return fract(sin(x*127.1)*43758.5453);}
void main(){float id=floor(float(gl_InstanceID)/grid.x)+run.x,band=mod(float(gl_InstanceID),grid.x),v=(band+float(gl_VertexID&1))/grid.x,a=float(gl_VertexID>>1)/grid.y*6.2832,row=mod(id,2.)*2.-1.,s,size;vec3 open;vec4 k;
 if(id<.5){s=.10;size=.66;k=vec4(.44,.60,3.14,0.);open=vec3(-1.,-.10,0.);}
 else if(id<25.){s=.46+floor((id-1.)*.5)*.172+.05*row;size=.30*(1.-.20*smoothstep(1.4,2.8,s));k=vec4(.40,.80,1.95,.0);open=normalize(vec3(-.80,-.10+.14*sin(id*2.),row*.74));}
 else{s=2.62+(id-25.)*run.y;float b=h1(id)*6.2832;size=(.085+.075*h1(id+.4))*(1.+run.z*.35);k=vec4(.40,.62,2.2,0.);open=normalize(vec3(-.30,-.55+.5*sin(b),cos(b)));}
 shut=pow(.5+.5*sin(T*.95-s*1.15+row*.5),3.);vec3 up=-open,X=normalize(cross(vec3(.13,.97,.21),up)),Z=cross(X,up);const float e=.03;
 vec3 b=bell(v,a,shut,k),x=bell(min(1.02,v+e),a,shut,k)-bell(max(0.,v-e),a,shut,k),z=bell(max(v,.04),a+e,shut,k)-bell(max(v,.04),a-e,shut,k),g=normalize(cross(z,x));if(dot(g,b)<0.)g=-g;mat3 B=mat3(X,up,Z);
 vec3 c=way(s)+(id<.5?vec3(.06,-.03,0.):open*size*(id<25.?1.02:.70));w=out_(c+B*b*size);n=M*(B*g);q=vec2(v,a);s_=s;big=id<.5?2.:id<25.?1.:0.;gl_Position=seen(w);}`,
  `${COMMON}${WATER}in vec3 w,n;in vec2 q;in float s_,big,shut;out vec4 o;uniform vec3 cam;uniform vec4 lift;uniform float shown;
void main(){vec3 e=cam-w;float t=length(e);e/=t;vec3 g=normalize(n);float d=abs(dot(g,e)),rim=pow(1.-d,2.2),m=moon(),v=q.x,far=exp(-max(0.,t-3.6)*THICK*.80)*smoothstep(.5,1.3,t)*shown;vec3 L=lamp-w;float l2=dot(L,L);
 vec3 moonlit=lit*(.30+.70*(.5+.5*g.y))*(.35+.65*m),warm=vec3(1.,.66,.36)/(1.+l2*5.)*.62;vec4 k=(vec4(.55,1.3,2.2,3.4)-s_)/.55;float hot=dot(exp(-k*k),lift);
 // The light runs along it like a slow breath.
 float run=pow(.5+.5*sin(s_*.62-T*.52),3.),heart=exp(-v*v*10.),canal=smoothstep(.13,.03,abs(fract(q.y*.63662)-.5))*smoothstep(.1,.3,v),hem=smoothstep(.80,.97,v)*step(big,1.5);
 vec3 ice=vec3(.62,.86,1.),sea=vec3(.22,.72,.88),rose=vec3(1.,.55,.40);
 vec3 c=ice*(moonlit+warm)*(.045+.62*rim+.10*canal+.24*hem)+mix(sea,rose,.35*step(.5,big))*(heart*mix(.30+.95*run,.05+.20*run+.55*hot,step(.5,big))+(canal*.08+rim*.10+hem*.10)*(.25+run+1.6*hot));
 if(big>1.5)c+=rose*(moonlit*.5+warm+.10)*smoothstep(.34,.0,v)*.6;float A=.06+.40*rim+.16*hem+.12*heart;
 o=vec4(c*far*mix(.62,1.,step(.5,big)),A*far);}`,
];
/** Its stem, and the fine threads that hang from it. The first instances are the stem. The part behind you stops just before
 *  the far part begins: the two ways do not meet, and a point on the wrong one draws a line across the water. */
const STEM: [string, string] = [
  `${COMMON}${BEND}uniform mat3 V,M;uniform vec3 cam,C;uniform float asp,F,fine;uniform vec2 grid;out vec3 w;out vec2 q;out float s_,stem,thin;${THREAD}${CHAINWAY}
float h1(float x){return fract(sin(x*127.1)*43758.5453);}
vec3 at(float i,float u){if(stem>.5){float s=i<7.?min(PART-.001,(i+u)*PART/7.):PART+(i-7.+u)*2.4;s_=max(.15,s);return out_(way(s_));}
 float j=i-grid.x;s_=j<16.?2.3+j*.145:PART+(j-16.)*.46+.3*h1(j);float l=(.55+1.5*h1(j+.5))*(j<16.?.8:1.),d=u*l;vec3 p=way(s_);p+=vec3(-.26*d*d+.05*sin(d*5.-T*.5+j),-d,.12*d*sin(T*.29+d*2.2+s_*.9)+.03*sin(d*9.-T*.6+j*2.));return out_(p);}
void main(){float i=float(gl_InstanceID),u=float(gl_VertexID>>1)/grid.y,side=float(gl_VertexID&1)*2.-1.;stem=step(i,grid.x-.5);vec3 b=at(i,u+.02),a=at(i,u);w=a;q=vec2(u,side);gl_Position=thread(a,b,side,stem>.5?.024:.0042*(1.-.5*u),thin);}`,
  `${COMMON}${WATER}in vec3 w;in vec2 q;in float s_,stem,thin;out vec4 o;uniform vec3 cam;uniform vec4 lift;uniform float shown;
void main(){float t=length(cam-w),far=exp(-max(0.,t-3.6)*THICK*.80)*smoothstep(.5,1.3,t)*shown,m=moon(),x=1.-q.y*q.y;vec3 L=lamp-w;vec3 light=lit*(.35+.5*m)+vec3(1.,.66,.36)/(1.+dot(L,L)*5.)*.6;vec4 k=(vec4(.55,1.3,2.2,3.4)-s_)/.55;float hot=dot(exp(-k*k),lift),run=pow(.5+.5*sin(s_*.62-T*.52),3.);
 if(stem>.5){vec3 c=vec3(.95,.60,.50)*light*(.25+.75*x)*.55+vec3(1.,.58,.42)*x*x*(.07+.24*run+.7*hot);float A=.75*smoothstep(0.,.5,x);o=vec4(c*A,A)*far;}
 else{float bead=smoothstep(.55,1.,sin(q.x*70.+s_*9.)),f=thin*(1.-.85*q.x);vec3 c=vec3(.66,.86,1.)*light*(.30+.45*bead)+vec3(.24,.74,.90)*bead*(.05+.20*run+.4*hot);o=vec4(c*f,.18*f)*far;}}`,
];

/** Living sparks in the water and just above the silt. They sleep, and wake where the ring of a touch or somebody large goes by. */
const SPARKS: [string, string] = [
  `${COMMON}${BEND}${LAND}uniform mat3 V;uniform vec3 cam,who[6];uniform float asp,F,px;out float v,core;out vec3 c;float h(float n){return fract(sin(n*78.233)*43758.5453);}
void main(){float i=float(gl_VertexID),low=step(h(i+4.4),.62);vec3 p=vec3((h(i)*2.-1.)*mix(2.6,9.,h(i+8.1)),0.,mod(h(i+.7)*50.+go,50.)-46.);p.x+=.35*sin(T*.11+i)+.20*sin(T*.07+p.z*.3);p.y=mix(-2.6+8.*h(i+.3),land(vec2(p.x,p.z-go))+.06+1.1*h(i+.3)*h(i+.5),low)+.12*sin(T*.17+i*2.);
 float R=length(p.xz-song.xy),k=(R-song.z)/(.55+.16*song.z),wake=1.3*exp(-k*k)*song.w;for(int j=0;j<6;j++){vec3 d=(p-who[j])*vec3(1.,1.,.55);wake+=.9*exp(-dot(d,d)*1.5);}
 float breath=.5+.5*sin(T*(.16+.22*h(i+2.))+i*2.4);breath*=breath;vec3 e=V*(bend(p)-cam);float d=max(.3,-e.z),a=(.24+.80*breath*breath)*(.55+.45*snd.z)+wake;
 v=min(1.1,a)*(.45+.55*h(i+5.))*exp(-max(0.,d-3.6)*.032)*smoothstep(.8,2.2,d);c=mix(vec3(.16,.62,.86),vec3(.24,.86,.72),h(i+6.));gl_Position=vec4(e.x*F/asp,e.y*F,-e.z*1.002-.2002,-e.z);float r=(.046+.050*h(i+9.)+.04*min(1.,wake))*F/d*px*.5;core=.0;gl_PointSize=clamp(r*2.,2.5,px*.045);v*=min(1.,r*2./2.5+.25);}`,
  `in float v,core;in vec3 c;out vec4 o;void main(){float d=length(gl_PointCoord-.5)*2.,g=max(0.,1.-d);if(d>.62||v<.02)discard;g=max(0.,1.-d*1.6);o=vec4((c*g*g*.55+mix(c,vec3(1.),.35)*exp(-d*d*26.)*.80)*v,0);}`,
];
/** Moonbeams that stand in the water, and that you pass. */
const SHAFTS: [string, string] = [
  `${COMMON}${BEND}uniform mat3 V;uniform vec3 cam;uniform float asp,F;out vec2 q;out float v;float h(float n){return fract(sin(n*37.71)*43758.5453);}
void main(){float i=float(gl_InstanceID),z=mod(h(i)*50.+go,50.)-46.,s=(mod(i,2.)*2.-1.)*(1.6+6.5*h(i+.3)),wide=.7+1.5*h(i+.6);q=vec2(float(gl_VertexID&1)*2.-1.,float(gl_VertexID>>1));float y=mix(-3.6,11.,q.y);
 vec3 p=bend(vec3(s+.5*sin(T*.021+i*2.)+(y+3.)*(.10*sun.x+.05*sin(T*.017+i))+q.x*wide*(.75+.03*(y+3.)),y,z-(y+3.)*.06)),e=V*(p-cam);float t=length(p-cam);v=exp(-max(0.,t-3.6)*.045)*smoothstep(3.5,9.,-e.z)*(.55+.45*sin(T*.09+i*1.7));gl_Position=vec4(e.x*F/asp,e.y*F,-e.z*1.002-.2002,-e.z);}`,
  `${COMMON}${WATER}in vec2 q;in float v;out vec4 o;void main(){float x=1.-q.x*q.x,a=x*x*(.45+.55*smoothstep(.0,.9,q.y))*smoothstep(1.,.72,q.y)*smoothstep(0.,.16,q.y);o=vec4(lit*a*v*.075*moon(),0);}`,
];

export interface Sort { sort: number; shape: number[]; limbs: number[]; tone: number[]; core: number[]; pace: number }
/** shape: width, height, how far it closes, lobes. limbs: threads from the rim, how many, arms this long, threads this long. */
export const SORTS: Record<string, Sort> = {
  moonJelly: { sort: 0, shape: [.34, .20, 1.74, 1], limbs: [1, 26, .40, .42], tone: [.66, .84, 1], core: [.86, .64, .98], pace: 1.25 },
  laceJelly: { sort: 1, shape: [.25, .26, 1.84, 1], limbs: [1, 14, 1.30, 1.55], tone: [.98, .80, .78], core: [1, .62, .50], pace: 1.05 },
  combJelly: { sort: 2, shape: [.165, .29, 3.14, 0], limbs: [0, 2, 0, 1.9], tone: [.72, .92, 1], core: [.95, .60, .66], pace: .5 },
};
const moonJelly = (size: number, voice: Friend['voice'] = 'piano'): Friend => ({ id: 'moonJelly', own: true, name: 'moon jelly', size, swim: [0, 0, 1, 0], voice });
const laceJelly = (size: number, voice: Friend['voice'] = 'strings'): Friend => ({ id: 'laceJelly', own: true, name: 'lace jelly', size, swim: [0, 0, 1, 0], voice });
const combJelly = (size: number, voice: Friend['voice'] = 'flute'): Friend => ({ id: 'combJelly', own: true, name: 'comb jelly', size, swim: [0, 0, 1, 0], voice });
const SMALL = [.20, 0, 3.4, .1] as const;
const LANTERN: Friend = { id: 'lantern', name: 'lanternfish', size: .72, swim: [.16, 0, 2.2, .1], side: 1, voice: 'flute' };
const MANTA: Friend = { id: 'manta', name: 'manta', size: 1.15, swim: [.04, .60, 1.2, .06], voice: 'clarinet' };
const TURTLE: Friend = { id: 'turtle', name: 'turtle', size: .95, swim: [0, 1, 1.3, .2], voice: 'clarinet' };
const BELUGA: Friend = { id: 'beluga', name: 'beluga', size: 1.35, swim: [.16, .14, 1.4, .1], voice: 'strings' };

/** Night without a moon, and with one. The timer lets it sink. */
const night = (top: Palette['top'], hor: Palette['hor'], lit: Palette['lit'], shade: Palette['shade']): [number, Palette][] => { const dim = (c: number[], k = .84) => c.map((v) => v * k) as Palette['top'], p = { top: dim(top), hor: dim(hor), lit: dim(lit, .90), shade: dim(shade), sunc: lit.map((v) => v * 1.1) as Palette['sunc'] }; return [[0, p], [1, p]]; };
const guest = { id: 'lantern', size: .4, way: 'dart', swim: SMALL, side: 1 } as const;
/** Lanternfish, spread out flat like a slow sheet. */
const sheet = (count: number, y: number) => ({ id: 'lantern', count, size: .21, at: [2.1, y, -11] as [number, number, number], spread: [1.5, .28, 2.2] as [number, number, number], speed: .13, swim: SMALL, side: 1 });

const props: Prop[] = [
  { id: 'deep-pillow', near: .32, far: .08, size: [.6, 2.6], from: 1.5, to: 9, every: 4, turn: .25, sink: .10, paint: 460 },
  { id: 'deep-spire', near: .5, far: .1, size: [2.6, 7.5], from: 2.7, to: 11, every: 8, turn: .10, sink: .05, paint: 900 },
  { id: 'deep-crag', near: .42, far: .08, size: [1.6, 5.5], from: 2.4, to: 11, every: 5, turn: .22, sink: .08, paint: 700 },
  { id: 'deep-arch', near: .5, far: .1, size: [4, 7], from: 4.5, to: 10, every: 40, turn: .08, sink: .06, paint: 420 },
  { id: 'deep-vase', near: .5, far: .1, size: [.7, 1.9], from: 1.5, to: 7, every: 5, turn: .22, sink: .02, sway: .02, paint: 460 },
  { id: 'deep-gum', near: .4, far: .1, size: [1, 2], from: 2.3, to: 7.5, every: 8, turn: .16, sink: .02, sway: .05, paint: 420 },
  { id: 'deep-bamboo', near: .3, far: .1, size: [1.3, 2.9], from: 1.5, to: 7, every: 6.25, turn: .18, sink: .01, sway: .10, paint: 300 },
  { id: 'deep-pen', near: .3, far: .1, size: [.8, 1.9], from: 1.2, to: 5.5, every: 4, turn: .16, sink: .02, sway: .13, paint: 420 },
  { id: 'deep-whips', near: .3, far: .1, size: [1, 2.4], from: 1.2, to: 6, every: 5, turn: .12, sink: .02, sway: .20, paint: 220 },
  { id: 'deep-lily', near: .3, far: .1, size: [1, 2.1], from: 1.4, to: 5.5, every: 10, turn: .14, sink: .01, sway: .14, paint: 420 },
];

export const jelly = (f: Pick<Frame, 'gl' | 'paint' | 'use' | 'com' | 'time'>, k: Sort, at: { C: readonly number[]; M: number[]; S: number }, seed: number, on: number, fine: number, close: boolean, shown: number) => {
  const { gl, paint } = f, u = paint.jelly.u;
  f.use(paint.jelly, { ...f.com, C: at.C as [number, number, number], M: at.M, S: at.S, ph: f.time * k.pace + seed * 6.283, seed, on, sort: k.sort, shape: k.shape, limbs: k.limbs, tone: k.tone, core: k.core, fine, shown, kind: 0, grid: [9, 20] });
  const part = (kind: number, bands: number, round: number, count: number) => { gl.uniform1f(u.kind[0], kind); gl.uniform2f(u.grid[0], bands, round); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (round + 1) * 2, count); };
  part(2, 1, close ? 18 : 8, close ? k.limbs[1] : Math.ceil(k.limbs[1] / 3));
  if (k.limbs[2]) part(1, 1, close ? 40 : 10, close ? 8 : 4);
  const bands = close ? 14 : 6, round = close ? 48 : 14;
  part(0, bands, round, bands * 2);
  // Its place in the depth, so the lens knows how far away it is. One that is only half there would hide whoever swims behind it.
  if (shown < .6) return;
  gl.colorMask(false, false, false, false); gl.depthMask(true); part(0, bands, round, bands); gl.depthMask(false); gl.colorMask(true, true, true, true);
};
const LEAN = [0, 0, -1, 0, 1, 0, 1, 0, 0];
const hash = (n: number) => { const s = Math.sin(n * 78.233) * 43758.5453; return s - Math.floor(s); };

export const realm: Realm = {
  id: 'deep', sky, land: LAND, floor, air, props, more: { jelly: JELLY, chain: CHAIN, stem: STEM, sparks: SPARKS, shafts: SHAFTS },
  stops: night([.040, .108, .220], [.040, .102, .196], [.36, .56, .84], [.012, .030, .066]), veil: [.16, .26, .52], lamps: 1,
  lens: { near: 1, far: .62, glow: .40, shade: .35 }, trail: { bit: 'spark', c: [.18, .62, .66], size: .042, life: 3, rise: .02 }, dust: { c: [.26, .34, .44], size: .0085, fall: .07, count: 150 },
  places: {
    // Old hills, a sperm whale half asleep.
    sleep: {
      carrier: { id: 'spermWhale', name: 'sperm whale', size: 4, swim: [.16, .10, .8, .1], seat: .14 },
      friends: [moonJelly(1.15), { id: 'spermWhale', name: 'young sperm whale', size: 1.7, swim: [.18, .14, 1.1, .1], voice: 'strings' }, LANTERN, combJelly(1.05), TURTLE],
      shoals: [sheet(22, .5)], guest, night: true, look: [.45, .5, 0, .15],
    },
    // A garden of jellies, a little violet.
    lullaby: {
      carrier: { id: 'babyHumpback', name: 'baby whale', size: 3.2, swim: [.18, .34, 1.1, .1], seat: .14 },
      friends: [laceJelly(1.05), moonJelly(1.2), combJelly(1.1), BELUGA], shoals: [sheet(16, .9)],
      guest, night: true, look: [.15, .3, 1, .4], stops: night([.062, .094, .224], [.060, .092, .206], [.46, .54, .86], [.018, .027, .070]),
    },
    // The darkest and the slowest: you sit on the head of the long chain of lights.
    hibernation: {
      carrier: { id: 'siphonophore', own: true, name: 'chain of lights', size: 4.6, swim: [0, 0, .8, 0], seat: .10, back: .05 },
      friends: [moonJelly(1), MANTA, combJelly(1), LANTERN], shoals: [sheet(14, 1.2)],
      guest, night: true, look: [.35, .4, .5, .65], stops: night([.026, .088, .165], [.024, .080, .146], [.30, .54, .72], [.008, .025, .050]),
    },
    // Wide water, mountains, the largest animal there is.
    odyssey: {
      carrier: { id: 'blueWhale', name: 'blue whale', size: 5, swim: [.15, .12, .75, .1], seat: .10 },
      friends: [{ id: 'blueWhale', name: 'young blue whale', size: 1.9, swim: [.18, .14, 1.2, .1], voice: 'strings' }, MANTA, laceJelly(1), LANTERN, moonJelly(1.1, 'piano')],
      shoals: [sheet(24, .6)], guest, night: true, look: [1, .8, 0, .9], stops: night([.044, .126, .238], [.046, .126, .226], [.42, .66, .90], [.014, .038, .078]),
    },
  },
  bodies(f) {
    const { gl, com, place, paint } = f, fine = 1.1 / f.tall, go = com.go as number, here = 1 - f.under;
    gl.depthMask(false); gl.bindVertexArray(f.none); f.add();
    f.use(paint.shafts, com); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 9);
    const who = [...(here > 0 && !place.carrier.own ? [f.body.C] : []), ...f.pals.map((p) => p.C)].slice(0, 6); while (who.length < 6) who.push([0, -99, 0]);
    f.use(paint.sparks, { ...com, px: f.tall, who: who.flat() }); gl.depthMask(true); gl.drawArrays(gl.POINTS, 0, 380); gl.depthMask(false);
    f.over();
    if (place.carrier.own && here > 0) {
      const u = { ...com, C: f.body.C, M: f.body.M, lift: f.lift, fine, shown: here };
      f.use(paint.stem, { ...u, grid: [22, 24] }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 50, 22 + 16 + 56);
      f.use(paint.chain, { ...u, grid: [4, 8], run: [25, .17, 1] }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 18, 4 * 190);
      gl.uniform2f(paint.chain.u.grid[0], 8, 18); gl.uniform3f(paint.chain.u.run[0], 0, .17, 1); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 38, 8 * 25);
      gl.colorMask(false, false, false, false); gl.depthMask(true); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 38, 8 * 25); gl.depthMask(false); gl.colorMask(true, true, true, true);
    }
    // Jellies that only live here, far and further; then the ones that came to you, the furthest first.
    const kinds = Object.values(SORTS), list: { z: number; draw(): void }[] = [];
    for (let i = 0; i < 6; i++) {
      const z = (hash(i + .7) * 50 + go) % 50 - 47, t = f.time * .05 + i * 2, C = [(i % 2 ? 1 : -1) * (2.2 + 4.5 * hash(i + .2)) + .5 * Math.sin(t), .6 + 3.6 * hash(i + .4) + .35 * Math.sin(t * 1.7), z];
      const b = Math.min(0, z - 1), w = com.wind as number[]; C[0] += w[0] * b * b; C[1] += w[1] * b * b;
      list.push({ z, draw: () => jelly(f, kinds[i % 2 + (i === 5 ? 1 : 0)], { C, M: LEAN, S: .9 + .8 * hash(i + .9) }, hash(i + .3), .30 + .5 * f.music[1], fine, false, Math.min(1, Math.max(0, (1.5 - z) / 4))) });
    }
    f.pals.forEach((p) => { if (p.who.own) list.push({ z: p.C[2], draw: () => jelly(f, SORTS[p.who.id], p, p.seed, Math.min(1.2, .22 + p.glow), fine, p.C[2] > -9, 1) }); });
    list.sort((a, b) => a.z - b.z).forEach((x) => x.draw());
    gl.depthMask(true);
  },
};
