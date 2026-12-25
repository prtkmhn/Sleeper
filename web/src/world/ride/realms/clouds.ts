// Above the clouds.
import { type Friend, GLASS, type Realm } from '../realm';
import type { Palette } from '../sky';

/* look: how high the heaps tower, how much is open (.3 closed, .6 wide open), the wind (below 0: none, and mist instead), how high the sea lies.
 * Every number that is multiplied with u is so many turns in 1000 metres, and whole. */
const LAND = `float lod=0.,cov=1.,heap=0.;
vec3 un(vec3 w){float z=max(-60.,min(0.,w.z-1.));w.xy-=wind.xy*z*z;return w;}
float land(vec2 q){vec4 a=textureLod(N,q*.016,max(0.,lod-2.6)),m=textureLod(N,q.yx*.007+vec2(0.,.21),max(0.,lod-3.6));float x=abs(q.x),z=q.y+go,b=a.b*(2.-a.b),e=q.x-lamp.x,w=smoothstep(-2.6,-.2,z);
 cov=smoothstep(look.y-.13,look.y+.13,m.r*.62+a.r*.38);heap=smoothstep(3.2,7.5,x)*smoothstep(.50,.68,m.r*.8+a.g*.2)*look.x*(1.+.20*sin(T*.10+a.g*9.));
 return -2.3+cov*(.40+1.30*b+heap*(1.2+5.2*b*b+5.*max(0.,m.r-.6)))-cov*w*(.75*exp(-e*e*2.2)-.20*exp(-(abs(e)-1.15)*(abs(e)-1.15)*7.));}`;

const LIGHT = `float beams(vec3 r){vec3 a=normalize(cross(sun,vec3(0,1,0))),b=cross(a,sun);float k=atan(dot(r,a),dot(r,b))/6.28318;
 return smoothstep(.38,.92,textureLod(N,vec2(k*2.+T*.0019,T*.0011+.4),0.).r*.62+textureLod(N,vec2(k*5.-T*.0027,.7),0.).r*.38);}
vec3 haze(vec3 r,float d){return hor+sunc*(pow(d,5.)*.17+pow(d,40.)*.18+pow(d,7.)*.11*beams(r));}`;

// The sea lies in the sharp picture behind the clouds, so its glitter is as fine as the glass.
const sky = `${GLASS}${LAND}${LIGHT}
float swell(vec2 u,out vec2 s){float n=textureLod(N,u*.012,0.).r*7.,k=.45+.55*max(look.z,0.);vec3 a=vec3(u.x*.24+u.y*.6912,u.x*-.62+u.y*1.1310,u.x*1.9+u.y*1.7593)+n*vec3(.7,1.,1.5)+T*vec3(.62,.83,1.2),S=sin(a),D=cos(a)*vec3(.24,.15,.09)*k;
 s=vec2(dot(D,vec3(.24,-.62,1.9)),dot(D,vec3(.6912,1.131,1.7593)));return dot(S,vec3(.24,.15,.09))*k;}
vec3 sea(vec3 r,float d){float t=min((look.w-cam.y)/r.y,1500.),win=max(look.z,0.);vec2 s;vec3 w=un(cam+r*t);w.y=0.;float H=swell(w.xz-vec2(0.,go),s);t=min(t+H/r.y,1500.);w=un(cam+r*t);vec2 u=w.xz-vec2(0.,go);H=swell(u,s);
 float far=1./(1.+t*.02);s*=far;s+=(texture(N,u*.09+T*vec2(.004,.010)).rg-.5)*.34+(texture(N,u*.32+T*vec2(-.011,.017)).gr-.5)*.30+(texture(N,u*1.15+T*vec2(.03,.05)).rg-.5)*.22;s*=.55+.45*win;
 vec3 n=normalize(vec3(-s.x,1.,-s.y)),R=reflect(r,n);R.y=abs(R.y);float fr=.02+.98*pow(1.-clamp(dot(-r,n),0.,1.),5.);fr=min(fr,.75);
 vec3 deep=mix(shade,top,.55)*vec3(.34,.62,.70),c=mix(deep*(1.+.55*H),mix(hor,top,1.-exp(-R.y*3.2)),fr);
 vec3 hv=normalize(sun-r);vec2 e=s+hv.xz/hv.y;float q=.0045+.00006*t,path=dot(hv.xz/hv.y,hv.xz/hv.y);
 lod=2.;vec3 up=w+sun*((-1.7-look.w)/max(sun.y,.12));land(up.xz-vec2(0.,go));float dark=1.-.62*cov*smoothstep(-2.6,-4.5,look.w);c*=.55+.45*dark;
 c+=sunc*(1.9*exp(-dot(e,e)/q)+.34*exp(-path*13.))*dark*smoothstep(0.,.05,sun.y+.03);
 float fo=smoothstep(.30,.62,H*1.1+(texture(N,u*.21+T*.004).b-.45)*1.1-.10)*texture(N,u*.9).b*1.5+smoothstep(.60,.86,texture(N,u*vec2(.27,.031)+vec2(T*.004,0.)).g)*.55*texture(N,u*vec2(1.3,.24)).g;c=mix(c,(lit*.75+shade*.35),clamp(fo,0.,1.)*win*far*(.55+.45*dark));
 float mi=max(-look.z,0.);c=mix(c,mix(lit,hor,.4)*.93,mi*.72*smoothstep(.36,.78,texture(N,u*.021+T*vec2(.0012,.002)).r*.7+texture(N,u*.07-T*.002).g*.3));
 float R1=length(w.xz-song.xy),k=(R1-song.z)/(.35+song.z*.10);c+=sunc*exp(-k*k)*song.w*.35;
 return mix(c,haze(r,d),1.-exp(-t*(.0065+.010*mi)));}
void main(){vec3 r=normalize(vec3(p/F,-1.))*V;float y=max(r.y,0.),d=max(dot(r,sun),0.);vec3 c;
 if(r.y<-.0012){c=sea(r,d);}else{
 c=mix(hor,top,1.-exp(-y*3.2));vec2 k=r.xz/(y+.14);float m=nb(k*vec2(.05,.028)+vec2(T*.0004,.1)).r,fi=texture(N,k*vec2(.31,.036)+vec2(m*.12,T*.0008*(1.+2.*max(look.z,0.)))).g*.6+texture(N,k*vec2(.83,.07)+vec2(m*.3,T*.0011)).r*.4;
 float ci=smoothstep(.40,.74,m)*smoothstep(.30,.72,fi)*smoothstep(.03,.24,y);c+=(lit*.55+sunc*pow(d,6.)*.6)*ci*(1.-.75*night)*(1.08-c)*(.45+.35*max(look.z,0.));
 float hi=1.-.62*smoothstep(.45,.95,dot(c,vec3(.333)));c+=sunc*(pow(d,5.)*.17+pow(d,40.)*.30+pow(d,320.)*.5+pow(d,7.)*.11*beams(r))*hi;
 float disc=smoothstep(.99895,.99955,d);
 vec2 g=vec2(atan(r.x,-r.z)*60.,r.y*70.),i=floor(g);float s=fract(sin(dot(i,vec2(127.1,311.7)))*43758.5);vec2 f=fract(g)-.5;c+=night*step(.93,s)*exp(-dot(f,f)*60.)*(.5+.5*sin(T*1.5+s*99.))*smoothstep(.04,.3,y)*(1.-ci*.6)*(1.-disc);
 c=c/(1.+max(0.,max(c.r,max(c.g,c.b))-1.)*.8);c=mix(c,mix(mix(vec3(1.,.93,.74),vec3(1.,.985,.93),smoothstep(.45,.9,sunc.g))*1.05,vec3(1.,.96,.88)*(.8+.25*nz(p*1.1).r),night),disc);}
 c=c/(1.+max(0.,max(c.r,max(c.g,c.b))-1.)*.6);o=vec4(c+(texture(N,gl_FragCoord.xy/256.).a-.5)/170.,1);}`;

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
   float up=clamp((q.y+2.3)/1.7,0.,1.),ao=.50+.50*smoothstep(.05,.62,f);vec3 c=mix(shade*.60,shade*.92+top*.22,up)*ao+(lit*.50+sunc*(.20+1.2*pow(sd,5.)))*Z*(.30+.70*ao);
   float R=length(q.xz-song.xy),k=(R-song.z)/(.35+song.z*.10);c+=mix(sunc,vec3(1.,.85,.6),.5)*exp(-k*k)*song.w*1.25;vec3 L=q-lamp;c+=vec3(1.,.62,.26)*night*1.1*exp(-dot(L,L)*.9);
   c=mix(c,fog,1.-exp(-t*(.0095+.012*mi)));C+=(1.-A)*a*c;A+=(1.-A)*a;if(A>.985)break;
  }else{st=clamp(-d*.55,.07+.028*t,.5+.11*t);was=d;}
  t+=st;}
 o=vec4(C/(1.+max(0.,max(C.r,max(C.g,C.b))-1.)*.6),A);}`;

/** Under everything that stands here lies the sea. */
const FOOT = 'float land(vec2 q){return look.w;}';
const air = `${LAND}
vec3 day(vec3 w,vec3 g,float ao){float df=max(0.,dot(g,sun)*.75+.25),up=.5+.5*g.y;return (mix(shade,top,.4)*1.5*up+shade*.45*(1.-up)+sunc*df*.95)*mix(.55,1.,ao);}
vec4 air(vec3 c,vec3 w,vec3 cam,float A){vec3 q=un(w);float d=length(w-cam),h=land(q.xz-vec2(0.,go)),up=1.;
 if(d<9.){float k=q.y-h+(nz((q.xz-vec2(0.,go))*.26).b-.55)*.38;up=smoothstep(-.28,.16,k);c=mix(mix(shade,lit,.5),c,.25+.75*up);}
 else{lod=1.;c=mix(lit*.8+shade*.3,c,smoothstep(.0,.40,q.y-look.w-.10));for(int i=0;i<6;i++){float f=1.-.018*exp2(float(i)*.95);vec3 a=un(mix(cam,w,f));float k=min(land(a.xz-vec2(0.,go))-a.y,(a.y+2.3)*1.6)-(1.-cov)*.7;up*=1.-.9*smoothstep(-.35,.45,k);}up*=smoothstep(96.,70.,d);}
 c=mix(c,hor,1.-exp(-d*.0075-d*d*.00016));return vec4(c,1.)*up*A;}`;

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
  [.56, { top: [.050, .205, .530], hor: [.760, .830, .890], sunc: [1, .860, .620], lit: [1, .955, .890], shade: [.250, .385, .620] }],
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
  [.56, { top: [.080, .310, .580], hor: [.990, .860, .680], sunc: [1, .810, .490], lit: [1, .940, .820], shade: [.330, .440, .640] }],
  [1, { top: [.070, .330, .660], hor: [.880, .920, .900], sunc: [1, .920, .720], lit: [1, .985, .950], shade: [.400, .550, .740] }],
];

const DOLPHIN = [.26, .08, 3.2, .08] as const, WHALE = [.21, .40, 1.15, .1] as const;

const CALF: Friend = { id: 'babyHumpback', name: 'calf', size: 1.48, swim: [.24, .44, 1.78, .1], voice: 'strings' };
const LITTLE_DOLPHIN: Friend = { id: 'dolphin', name: 'dolphin', size: 1.15, swim: [.24, .10, 2.6, .08], voice: 'flute' };
const FLYER: Friend = { id: 'flyingFish', name: 'flying fish', size: .95, swim: [.13, .18, 2.6, .1], side: 1, voice: 'flute' };

export const realm: Realm = {
  id: 'clouds', sky, ground, air, land: FOOT, veil: [.93, .90, .92],
  stops: GOLD,
  lens: { near: .9, far: .55, glow: .5, shade: .35 },
  dust: { c: [.30, .26, .24], size: .010, fall: .02, count: 90 },
  places: {
    ocean: {
      carrier: { id: 'humpback', name: 'whale', size: 3.7, swim: WHALE, seat: .16 },
      friends: [CALF, LITTLE_DOLPHIN, { id: 'turtle', name: 'turtle', size: .95, swim: [0, 1.1, 1.7, .2], voice: 'piano' }, { id: 'manta', name: 'manta', size: .95, swim: [.05, .85, 1.6, .06], voice: 'clarinet' }],
      shoals: [{ id: 'gull', count: 12, size: .66, at: [2.4, 2.1, -13], spread: [1.7, .6, 2.6], speed: .18, swim: [0, .34, 3.4, .03], side: 0, one: .85 }],
      guest: { id: 'dolphin', size: .96, way: 'leap', swim: DOLPHIN },
      props: [
        { id: 'sky-peak', near: .3, far: .02, size: [13, 21], from: 17, to: 40, every: 50, sight: 92, turn: .05, sink: .02, paint: 640 },
        { id: 'sky-spire', near: .3, far: .02, size: [7.5, 10.5], from: 6, to: 15, every: 62.5, sight: 80, turn: .06, sink: .03, paint: 560 },
      ],
      look: [1, .56, .25, -7],
    },
    move: {
      carrier: { id: 'dolphin', name: 'dolphin', size: 3.1, swim: [.20, .10, 1.9, .08], seat: .12, lift: .34 },
      friends: [LITTLE_DOLPHIN, { id: 'sailfish', name: 'sailfish', size: 1.35, swim: [.16, .05, 2.6, .1], side: 1, voice: 'clarinet' }, FLYER, CALF],
      shoals: [{ id: 'gull', count: 14, size: .60, at: [2.2, 1.9, -12], spread: [1.7, .5, 2.6], speed: .34, swim: [0, .34, 6, .03], side: 0, one: .85 }],
      guest: { id: 'flyingFish', size: .55, way: 'leap', swim: [.10, .10, 5, .1], side: 1 },
      props: [{ id: 'sky-peak', near: .3, far: .02, size: [15, 25], from: 15, to: 38, every: 40, sight: 92, turn: .05, sink: .02, paint: 640 }],
      look: [.8, .54, 1, -9], stops: BLUE,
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
      look: [.40, .68, .7, -2.9], stops: BRIGHT,
    },
  },
};
