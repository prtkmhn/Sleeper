// Above the clouds.
import { BEND, COMMON, type Frame, type Friend, GLASS, type Realm } from '../realm';
import type { Palette } from '../sky';

/* look: how high the heaps tower, how much is open (.3 closed, .6 wide open), the wind (below 0: none, and mist instead), how high the sea lies.
 * Every number that is multiplied with u is so many turns in 1000 metres, and whole. */
const LAND = `float lod=0.,cov=1.,heap=0.;
vec3 un(vec3 w){float z=max(-60.,min(0.,w.z-1.));w.xy-=wind.xy*z*z;return w;}
float land(vec2 q){vec4 a=textureLod(N,q*.016,max(0.,lod-2.6)),m=textureLod(N,q.yx*.007+vec2(0.,.21),max(0.,lod-3.6));float x=abs(q.x),z=q.y+go,b=a.b*(2.-a.b),e=q.x-lamp.x,w=smoothstep(-2.6,-.2,z);
 cov=smoothstep(look.y-.13,look.y+.13,m.r*.62+a.r*.38);float P=smoothstep(.40,.78,m.b);heap=smoothstep(3.4,8.5,x)*P*(2.-P)*(.35+.65*smoothstep(.36,.58,m.r))*look.x*(1.+.16*sin(T*.10+a.g*9.));
 return -2.3+cov*(.40+1.30*b+heap*(3.6+3.4*b))-cov*w*(.75*exp(-e*e*2.2)-.20*exp(-(abs(e)-1.15)*(abs(e)-1.15)*7.));}`;

const LIGHT = `vec3 soft(vec3 c){float m=max(c.r,max(c.g,c.b));return m<.84?c:c*(.84+.18*(1.-exp(-(m-.84)/.18)))/m;}
float beams(vec3 r){vec3 a=normalize(cross(sun,vec3(0,1,0))),b=cross(a,sun);float k=atan(dot(r,a),dot(r,b))/6.28318;
 return smoothstep(.38,.92,textureLod(N,vec2(k*2.+T*.0019,T*.0011+.4),0.).r*.62+textureLod(N,vec2(k*5.-T*.0027,.7),0.).r*.38);}
vec3 haze(vec3 r,float d){return hor+sunc*(pow(d,5.)*.17+pow(d,40.)*.18+pow(d,7.)*.11*beams(r));}`;

// The sea lies in the sharp picture behind the clouds, so its glitter is as fine as the glass.
const sky = `${GLASS}${LAND}${LIGHT}
float swell(vec2 u,out vec2 s){float n=textureLod(N,u*.012,0.).r*7.,k=.45+.55*max(look.z,0.);vec3 a=vec3(u.x*.24+u.y*.691150,u.x*-.62+u.y*1.130973,u.x*1.9+u.y*1.759292)+n*vec3(.7,1.,1.5)+T*vec3(.62,.83,1.2),S=sin(a),D=cos(a)*vec3(.24,.15,.09)*k;
 s=vec2(dot(D,vec3(.24,-.62,1.9)),dot(D,vec3(.6912,1.131,1.7593)));return dot(S,vec3(.24,.15,.09))*k;}
vec3 sea(vec3 r,float d){float t=min((look.w-cam.y)/r.y,1500.),win=max(look.z,0.);vec2 s;vec3 w=un(cam+r*t);w.y=0.;float H=swell(w.xz-vec2(0.,go),s);t=min(t+H/r.y,1500.);w=un(cam+r*t);vec2 u=w.xz-vec2(0.,go);H=swell(u,s);
 float far=1./(1.+t*.02);s*=far;s+=(texture(N,u*.09+T*vec2(.004,.010)).rg-.5)*.34+(texture(N,u*.32+T*vec2(-.011,.017),-1.).gr-.5)*.36+(texture(N,u*1.15+T*vec2(.03,.05),-1.).rg-.5)*.30;if(t<26.)s+=(texture(N,u*3.7+T*vec2(-.05,.07),-1.).gr-.5)*.26*(1.-t/26.);s*=.55+.45*win;
 vec3 n=normalize(vec3(-s.x,1.,-s.y)),R=reflect(r,n);R.y=abs(R.y);float fr=.02+.98*pow(1.-clamp(dot(-r,n),0.,1.),5.);fr=min(fr,.75);
 vec3 deep=mix(shade,top,.55)*vec3(.34,.62,.70),c=mix(deep*max(.35,.86+1.5*H+1.1*dot(s,vec2(-.35,.9))),mix(hor,top,1.-exp(-R.y*3.2)),fr);
 vec3 hv=normalize(sun-r);vec2 e=s+hv.xz/hv.y;float q=.0022+.00009*t,path=dot(hv.xz/hv.y,hv.xz/hv.y);
 lod=2.;vec3 up=w+sun*((-1.7-look.w)/max(sun.y,.12));land(up.xz-vec2(0.,go));float dark=1.-.62*cov*smoothstep(-2.6,-4.5,look.w);c*=.55+.45*dark;
 c+=sunc*(1.9*exp(-dot(e,e)/q)+.34*exp(-path*13.))*dark*smoothstep(0.,.05,sun.y+.03);
 float lace=smoothstep(.36,.76,texture(N,u*vec2(1.7,1.1)+T*.006,-1.).g*.55+texture(N,u*.47).r*.45),fo=smoothstep(.16,.42,H+(texture(N,u*.085+T*.003).g-.5)*.9-.16)*lace+smoothstep(.56,.84,texture(N,u*vec2(.23,.043)+vec2(T*.004,0.)).g)*.26*lace;c=mix(c,(lit*.75+shade*.35),clamp(fo,0.,1.)*win*far*(.55+.45*dark));
 float mi=max(-look.z,0.);c=mix(c,mix(lit,hor,.4)*.93,mi*.72*smoothstep(.36,.78,texture(N,u*.021+T*vec2(.0012,.002)).r*.7+texture(N,u*.07-T*.002).g*.3));
 float R1=length(w.xz-song.xy),k=(R1-song.z)/(.35+song.z*.10);c+=sunc*exp(-k*k)*song.w*.35;
 return mix(c,haze(r,d),1.-exp(-t*(.0065+.010*mi)));}
void main(){vec3 r=normalize(vec3(p/F,-1.))*V;float y=max(r.y,0.),d=max(dot(r,sun),0.);vec3 c;
 if(r.y<-.0012){c=soft(sea(r,d));}else{
 float g0=1.-exp(-y*3.2);c=mix(hor,top,g0)+lit*.22*g0*(1.-g0)*(1.-night);vec2 k=r.xz/(y+.14);float m=nb(k*vec2(.05,.028)+vec2(T*.0004,.1)).r,fi=texture(N,k*vec2(.31,.036)+vec2(m*.12,T*.0008*(1.+2.*max(look.z,0.)))).g*.6+texture(N,k*vec2(.83,.07)+vec2(m*.3,T*.0011)).r*.4;
 float ci=smoothstep(.40,.74,m)*smoothstep(.30,.72,fi)*smoothstep(.03,.24,y);c+=(lit*.55+sunc*pow(d,6.)*.6)*ci*(1.-.75*night)*(1.08-c)*(.45+.35*max(look.z,0.));
 c+=sunc*(pow(d,5.)*.17+pow(d,40.)*.30+pow(d,320.)*.5+pow(d,7.)*.10*beams(r));
 float disc=smoothstep(.99885,.99960,d);
 vec2 g=vec2(atan(r.x,-r.z)*60.,r.y*70.),i=floor(g);float s=fract(sin(dot(i,vec2(127.1,311.7)))*43758.5);vec2 f=fract(g)-.5;c+=night*step(.93,s)*exp(-dot(f,f)*60.)*(.5+.5*sin(T*1.5+s*99.))*smoothstep(.04,.3,y)*(1.-ci*.6)*(1.-disc);
 c=mix(soft(c),mix(mix(vec3(1.,.76,.47),vec3(1.,.985,.93),smoothstep(.45,.9,sunc.g))*1.05,vec3(1.,.96,.88)*(.8+.25*nz(p*1.1).r),night),disc);}
 o=vec4(c+(texture(N,gl_FragCoord.xy/256.).a-.5)/170.,1);}`;

const ground = `${GLASS}${LAND}${LIGHT}uniform sampler3D N3;
float puff(vec3 x){vec3 i=floor(x),f=x-i;f=f*f*(3.-2.*f);return abs(2.*texture(N3,(i+f+.5)/128.).r-1.);}
void main(){vec3 r=normalize(vec3(p/F,-1.))*V;o=vec4(0);if(r.y>.42)return;
 float sd=max(dot(r,sun),0.),j=texture(N,gl_FragCoord.xy/256.).a,A=0.,was=-9.,st=.4,t=.5+.6*j,Z=1.,f=.6,mi=max(-look.z,0.);int lit_=0;vec3 C=vec3(0),fog=haze(r,sd);
 for(int i=0;i<48;i++){vec3 q=un(cam+r*t);if(q.y<-2.34||(q.y>6.8&&r.y>0.)||t>240.)break;lod=log2(max(1.,t*.075));vec2 u=q.xz-vec2(0.,go);
  float h=land(u),d=min(h-q.y,(q.y+2.3)*1.6)-(1.-cov)*.7;
  float amp=.55+.75*min(heap,1.);
  if(d>-amp){vec3 v=vec3(u.x,q.y-T*.085,u.y);f=puff(v*.512)*.62+puff(v*1.28+7.)*.38;if(t<22.)f+=(puff(v*3.2)-.45)*.17*(1.-t/22.);d+=(f-.42)*amp*1.9;}
  if(d>0.){if(was<0.){float back=st*d/(d-was);t-=back;q-=r*back;u-=r.xz*back;d=.03;lit_=0;}was=1.;st=max(.07,t*.017)*(1.+2.*A);float a=1.-exp(-(d+.02)*st*24.);
   if(lit_==0||lit_==3){float l1=land(u+sun.xz*1.2)-q.y-sun.y*1.2,l2=land(u+sun.xz*4.6)-q.y-sun.y*4.6;Z=exp(-max(0.,l1+.55)*1.7-max(0.,l2+.3)*.5);}lit_++;
   float up=clamp((q.y+2.3)/1.7,0.,1.),ao=.50+.50*smoothstep(.05,.62,f);vec3 c=mix(shade*.66,shade*1.02+top*.26,up)*ao+(lit*.62+sunc*(.18+1.2*pow(sd,5.)))*Z*(.30+.70*ao);
   float R=length(q.xz-song.xy),k=(R-song.z)/(.35+song.z*.10);c+=mix(sunc,vec3(1.,.85,.6),.5)*exp(-k*k)*song.w*1.25;vec3 L=q-lamp;c+=vec3(1.,.62,.26)*night*1.1*exp(-dot(L,L)*.9);
   c=mix(c,fog,1.-exp(-t*(.0095+.012*mi)));C+=(1.-A)*a*c;A+=(1.-A)*a;if(A>.985)break;
  }else{st=clamp(-d*.55,.07+.028*t,.5+.11*t);was=d;}
  t+=st;}
 o=vec4(soft(C),A);}`;

/** Under everything that stands here lies the sea. */
const FOOT = 'float land(vec2 q){return look.w;}';
/** How much of a far point is seen past the clouds in between. */
const SEEN = `float seen(vec3 cam,vec3 w){float s=1.;lod=1.;for(int i=0;i<6;i++){float f=1.-.018*exp2(float(i)*.95);if(w.y<-2.3&&i<3)f=(-2.1+.45*float(i)-cam.y)/(w.y-cam.y);vec3 a=un(mix(cam,w,f));float k=min(land(a.xz-vec2(0.,go))-a.y,(a.y+2.3)*1.6)-(1.-cov)*.7;s*=1.-.9*smoothstep(-.35,.45,k);}return s;}`;
const air = `${LAND}${SEEN}
vec3 day(vec3 w,vec3 g,float ao){float df=max(0.,dot(g,sun)*.75+.25),up=.5+.5*g.y;vec3 below=mix(shade,lit,.42)*(.55+.45*max(0.,g.z));return (mix(shade,top,.4)*1.2*up+below*(1.-up)*.85+below*.38+sunc*df*.95)*mix(.45,1.,ao);}
vec4 air(vec3 c,vec3 w,vec3 cam,float A){vec3 q=un(w);float d=length(w-cam),h=land(q.xz-vec2(0.,go)),up=1.;
 if(d<9.){float k=q.y-h+(nz((q.xz-vec2(0.,go))*.26).b-.55)*.38;up=smoothstep(-.28,.16,k);c=mix(mix(shade,lit,.5),c,.25+.75*up);}
 else{float k=q.y-look.w+(nz((q.xz-vec2(0.,go))*.31+T*.01).r-.5)*.30;c=mix(lit*.75+shade*.30,c,smoothstep(.04,.34,k));up=smoothstep(-.02,.06,k)*seen(cam,w)*smoothstep(122.,98.,d);}
 c=mix(c,hor,1.-exp(-d*.0065-d*d*.00012));return vec4(c,1.)*up*A;}`;

// Torn cloud that drifts past beside you, above and below: what is close is what tells how fast you are.
const wisp: [string, string] = [`${COMMON}${BEND}uniform mat3 V;uniform vec3 cam;uniform float asp,F;out vec2 q;out float a,s;out vec3 r;float h(float x){return fract(sin(x*127.1)*43758.5453);}
void main(){float every=20.,k=floor((go-4.)/every)+float(gl_InstanceID),id=mod(k,50.),z=go-(k+.8*h(id))*every,e=h(id+.3),hi=step(.62,h(id+.7));vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;s=id;q=c;
 vec3 w=bend(vec3((mod(id,2.)*2.-1.)*(1.5+3.8*e*e),mix(-1.15+.5*h(id+.9),2.5+1.3*h(id+.9),hi)+.12*sin(T*.3+id),z)),v=V*(w-cam);float S=1.1+1.5*h(id+.5);r=w-cam;
 a=smoothstep(.5,2.6,-v.z)*smoothstep(46.,24.,-v.z)*(.20+.20*max(look.z,0.)+.12*max(-look.z,0.));v.xy+=c*S*vec2(1.+.7*max(look.z,0.),.46);gl_Position=vec4(v.x*F/asp,v.y*F,-v.z*1.002-.2002,-v.z);}`,
`in vec2 q;in float a,s;in vec3 r;out vec4 o;${COMMON}
void main(){float n=texture(N,q*vec2(.055,.040)+vec2(s*.37,s*.11+T*.002)).r*.62+texture(N,q*vec2(.16,.11)+vec2(s*.21,-T*.004)).g*.38,A=smoothstep(.30,.80,n+.30-.62*dot(q,q))*a;float d=max(dot(normalize(r),sun),0.);
 vec3 c=mix(shade*1.05,lit*.92,.45+.35*n)+sunc*pow(d,6.)*.35;o=vec4(min(c,1.05),1.)*A;}`];

// Far out on the sea: now and then the breath of a whale, and its dark back; and dolphins that leap one after the other.
const spout: [string, string] = [`${COMMON}${BEND}${LAND}${SEEN}uniform mat3 V;uniform vec3 cam;uniform float asp,F;out vec2 q;out float a,p,kind;out vec3 r;float h(float x){return fract(sin(x*127.1)*43758.5453);}
void main(){int n=gl_InstanceID;float every=62.5,k=floor((go+8.)/every)+float(n/6),id=mod(k,16.),z=go-(k+.7*h(id+.2))*every,x=(h(id+.6)<.5?-1.:1.)*(3.+7.*h(id+.8)),m=float(n%6);vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;q=c;vec3 w;vec2 S;float turn=0.;
 float when=fract(T/11.+h(id+.4));
 if(m<1.){kind=0.;p=when*3.2;a=smoothstep(0.,.05,p)*smoothstep(1.,.35,p);float g=1.-exp(-p*5.);S=vec2(.45+.75*p,.35+1.5*g);w=vec3(x+p*.8*max(look.z,.15),look.w+S.y*.9,z);}
 else if(m<2.){kind=1.;p=smoothstep(0.,.12,when)*smoothstep(.62,.45,when);a=p;S=vec2(2.1,.55);w=vec3(x-1.2,look.w-.20+.25*p,z);}
 else{kind=2.;float u=fract(T*.23+m*.055+h(id+.9))*2.6;p=clamp(u,0.,1.);a=step(u,1.);float s=x<0.?1.:-1.;S=vec2(.62);w=vec3(x+s*(4.+p*2.6-m*.75),look.w-.30+1.55*sin(3.1416*p),z-9.-m*.9);turn=s*atan(cos(3.1416*p)*1.7);q.x*=s;}
 w=bend(w);r=w-cam;vec3 v=V*(w-cam);float t=cos(turn),f=sin(turn);vec2 e=c*S;v.xy+=vec2(t*e.x-f*e.y,f*e.x+t*e.y);a*=smoothstep(8.,14.,-v.z)*smoothstep(90.,60.,-v.z);if(a>.004)a*=seen(cam,w);
 gl_Position=a>.004?vec4(v.x*F/asp,v.y*F,-v.z*1.002-.2002,-v.z):vec4(2.,2.,2.,1.);}`,
`in vec2 q;in float a,p,kind;in vec3 r;out vec4 o;${COMMON}
void main(){float d=max(dot(normalize(r),sun),0.),A;vec3 c;
 if(kind<.5){float y=q.y*.5+.5,n=texture(N,q*vec2(.10,.13)+vec2(p*.02,-p*.14)).r,w=.10+.62*pow(y,1.5);A=smoothstep(w,w*.15,abs(q.x)+(n-.5)*.7*y)*smoothstep(1.,.55,y+(.5-n)*.8)*smoothstep(0.,.08,y)*.85;c=lit*.80+sunc*pow(d,5.)*.55;}
 else if(kind<1.5){float b=.42*(1.-q.x*q.x)*(1.+.25*exp(-pow((q.x-.35)*7.,2.))),y=q.y+.35;A=smoothstep(.05,-.05,y-b)*step(0.,y);float foam=smoothstep(.16,.02,y+.10*texture(N,q*vec2(.3,.1)+T*.01).g)*smoothstep(1.,.6,abs(q.x));A=max(A,foam*.8);c=mix(shade*.30+sunc*.35*smoothstep(-.16,.0,y-b),lit*.8,foam);}
 else{vec2 e=q;e.y+=.55*e.x*e.x-.12;float w=.20*sqrt(max(0.,1.-e.x*e.x))*smoothstep(-1.05,-.1,e.x)*(e.x>.62?.45:1.),fin=step(abs(e.x+.10+.35*(e.y-w)),.10-.45*(e.y-w))*step(w-.05,e.y)*step(e.y,w+.20),tail=step(e.x,-.78)*step(abs(e.y),(-.70-e.x)*.8);
  A=max(max(smoothstep(.03,-.03,abs(e.y)-w),fin),tail);c=shade*.28+mix(top,hor,.4)*.16*smoothstep(-.1,.2,e.y)+sunc*.55*smoothstep(-.10,.0,e.y-w);}
 c=mix(c,hor,1.-exp(-dot(r,r)*.00012-length(r)*.0065));o=vec4(min(c,1.05),1.)*A*a;}`];

const bodies = ({ gl, use, paint, com, none, over }: Frame) => {
  over(); gl.depthMask(false); gl.bindVertexArray(none);
  use(paint.spout, com); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 12);
  use(paint.wisp, com); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 4);
  gl.depthMask(true);
};

type Stops = [number, Palette][];
/** A golden evening, wide and slow: gold where the light falls, blue-violet where it does not. */
const GOLD: Stops = [
  [0, { top: [.010, .017, .058], hor: [.080, .112, .235], sunc: [.36, .43, .60], lit: [.27, .34, .54], shade: [.030, .046, .115] }],
  [.30, { top: [.060, .070, .220], hor: [.66, .30, .30], sunc: [1, .44, .24], lit: [.86, .46, .42], shade: [.110, .115, .300] }],
  [.60, { top: [.135, .235, .480], hor: [1, .640, .360], sunc: [1, .640, .290], lit: [1, .760, .540], shade: [.215, .240, .500] }],
  [1, { top: [.170, .380, .690], hor: [.99, .840, .640], sunc: [1, .830, .540], lit: [1, .940, .840], shade: [.420, .510, .720] }],
];
/** Clear strong blue, high wind. */
const BLUE: Stops = [
  [0, { top: [.006, .018, .066], hor: [.060, .120, .250], sunc: [.36, .46, .64], lit: [.26, .36, .58], shade: [.022, .046, .120] }],
  [.30, { top: [.040, .090, .270], hor: [.60, .380, .400], sunc: [1, .520, .320], lit: [.82, .54, .52], shade: [.095, .130, .310] }],
  [.56, { top: [.030, .175, .530], hor: [.660, .790, .900], sunc: [1, .860, .620], lit: [1, .955, .890], shade: [.250, .385, .620] }],
  [1, { top: [.040, .230, .610], hor: [.700, .850, .960], sunc: [1, .930, .790], lit: [1, .990, .970], shade: [.350, .500, .730] }],
];
/** A pink dawn, mist on calm water. */
const PINK: Stops = [
  [0, { top: [.020, .020, .062], hor: [.105, .110, .220], sunc: [.38, .40, .56], lit: [.30, .32, .50], shade: [.042, .044, .110] }],
  [.30, { top: [.130, .110, .260], hor: [.70, .380, .430], sunc: [1, .50, .40], lit: [.86, .54, .58], shade: [.190, .150, .310] }],
  [.58, { top: [.330, .370, .620], hor: [1, .720, .690], sunc: [1, .650, .510], lit: [1, .840, .820], shade: [.430, .380, .590] }],
  [1, { top: [.400, .530, .780], hor: [1, .860, .820], sunc: [1, .820, .690], lit: [1, .940, .920], shade: [.560, .560, .760] }],
];
/** A bright warm morning over open sea. */
const BRIGHT: Stops = [
  [0, { top: [.006, .024, .062], hor: [.060, .130, .230], sunc: [.38, .46, .58], lit: [.27, .37, .54], shade: [.022, .052, .112] }],
  [.30, { top: [.050, .100, .250], hor: [.74, .400, .330], sunc: [1, .500, .270], lit: [.88, .54, .46], shade: [.115, .140, .290] }],
  [.56, { top: [.080, .310, .580], hor: [.985, .890, .760], sunc: [1, .820, .520], lit: [1, .950, .860], shade: [.330, .470, .710] }],
  [1, { top: [.070, .330, .660], hor: [.880, .920, .900], sunc: [1, .920, .720], lit: [1, .985, .950], shade: [.400, .550, .740] }],
];

const DOLPHIN = [.21, .08, 3.2, .08] as const, WHALE = [.21, .40, 1.15, .1] as const;

const CALF: Friend = { id: 'babyHumpback', name: 'calf', size: 1.48, swim: [.24, .44, 1.78, .1], voice: 'strings' };
const LITTLE_DOLPHIN: Friend = { id: 'dolphin', name: 'dolphin', size: 1.15, swim: [.18, .10, 2.8, .08], voice: 'flute' };
const FLYER: Friend = { id: 'flyingFish', name: 'flying fish', size: .95, swim: [.13, .18, 2.6, .1], side: 1, voice: 'flute' };

export const realm: Realm = {
  id: 'clouds', sky, ground, air, land: FOOT, more: { wisp, spout }, bodies, veil: [.93, .90, .92],
  stops: GOLD,
  trail: { bit: 'puff', c: [.17, .16, .17], size: .30, life: 2.4, rise: .02, solid: 0 },
  lens: { near: .8, far: .22, glow: .5, shade: .16 },
  dust: { c: [.30, .26, .24], size: .010, fall: .02, count: 90 },
  places: {
    ocean: {
      carrier: { id: 'humpback', name: 'whale', size: 3.7, swim: WHALE, seat: .16 },
      friends: [CALF, LITTLE_DOLPHIN, { id: 'turtle', name: 'turtle', size: .95, swim: [0, 1.1, 1.7, .2], voice: 'piano' }, { id: 'manta', name: 'manta', size: .95, swim: [.04, .60, 1.6, .06], voice: 'clarinet' }],
      shoals: [{ id: 'gull', count: 12, size: .66, at: [2.4, 2.1, -13], spread: [1.7, .6, 2.6], speed: .18, swim: [0, .34, 3.4, .03], side: 0, one: .85 }],
      guest: { id: 'dolphin', size: .96, way: 'leap', swim: DOLPHIN },
      props: [
        { id: 'sky-peak', near: .3, far: .02, size: [15, 22], from: 13, to: 26, every: 50, sight: 118, turn: .05, sink: .02, paint: 640 },
        { id: 'sky-spire', near: .3, far: .02, size: [10.5, 14], from: 6, to: 12, every: 62.5, sight: 80, turn: .06, sink: .03, paint: 560 },
      ],
      look: [1, .61, .25, -7],
    },
    move: {
      carrier: { id: 'dolphin', name: 'dolphin', size: 3.1, swim: [.155, .10, 2.1, .08], seat: .12, lift: .34 },
      friends: [LITTLE_DOLPHIN, { id: 'sailfish', name: 'sailfish', size: 1.35, swim: [.16, .05, 2.6, .1], side: 1, voice: 'clarinet' }, FLYER, CALF],
      shoals: [{ id: 'gull', count: 14, size: .60, at: [2.2, 1.9, -12], spread: [1.7, .5, 2.6], speed: .34, swim: [0, .34, 6, .03], side: 0, one: .85 }],
      guest: { id: 'flyingFish', size: .55, way: 'leap', swim: [.10, .10, 5, .1], side: 1 },
      props: [{ id: 'sky-peak', near: .3, far: .02, size: [18, 26], from: 15, to: 28, every: 40, sight: 118, turn: .05, sink: .02, paint: 640 }],
      look: [.85, .62, 1, -9], stops: BLUE,
    },
    wake: {
      carrier: { id: 'turtle', name: 'turtle', size: 3, swim: [0, 1.0, 1.15, .2], seat: .04 },
      friends: [{ id: 'turtle', name: 'little turtle', size: .92, swim: [0, 1.1, 1.7, .2], voice: 'piano' }, LITTLE_DOLPHIN, FLYER, CALF],
      shoals: [{ id: 'gull', count: 18, size: .62, at: [1.9, 1.5, -10], spread: [1.5, .5, 2.2], speed: .22, swim: [0, .34, 4.2, .03], side: 0, one: .85 }],
      guest: { id: 'dolphin', size: .9, way: 'leap', swim: DOLPHIN },
      props: [{ id: 'sky-stack', near: .35, far: .05, size: [1.6, 5], from: 4.5, to: 16, every: 31.25, sight: 70, turn: .08, sink: .04, paint: 520 }],
      look: [.15, .62, -1, -2.9], stops: PINK,
    },
    skipping: {
      carrier: { id: 'flyingFish', name: 'flying fish', size: 3.2, swim: [.10, .16, 1.5, .1], side: 1, seat: .10 },
      friends: [FLYER, LITTLE_DOLPHIN, { id: 'turtle', name: 'turtle', size: .95, swim: [0, 1.1, 1.7, .2], voice: 'piano' }, CALF],
      shoals: [{ id: 'gull', count: 12, size: .60, at: [2.2, 1.7, -12], spread: [1.6, .5, 2.4], speed: .30, swim: [0, .34, 5, .03], side: 0, one: .85 }],
      guest: { id: 'flyingFish', size: .6, way: 'leap', swim: [.10, .10, 5, .1], side: 1 },
      props: [
        { id: 'sky-stack', near: .35, far: .05, size: [2.5, 7], from: 5, to: 18, every: 40, sight: 80, turn: .08, sink: .04, paint: 520 },
        { id: 'sky-spire', near: .3, far: .02, size: [6, 9], from: 9, to: 22, every: 100, sight: 80, turn: .05, sink: .04, paint: 560 },
      ],
      look: [.42, .74, .7, -2.9], stops: BRIGHT,
    },
  },
};
