// Above the clouds.
import { type Friend, GLASS, type Realm } from '../realm';
import { DAY } from '../sky';

const LAND = `float lod=0.;
float land(vec2 q){vec2 w=q+vec2(0.,-go);vec4 a=textureLod(N,w*.022,max(0.,lod-2.)),b=textureLod(N,w*.095+.3,lod);float n=a.r*.60+b.b*.62;float r=length(q*vec2(.85,.36));
 return -2.15+2.55*n-.42*exp(-r*r*.9)+.35*smoothstep(6.,40.,length(q));}`;

const sky = `${GLASS}
void main(){vec3 r=normalize(vec3(p/F,-1.))*V;float y=max(r.y,0.);vec3 c=mix(hor,top,1.-exp(-y*3.4));float d=max(dot(r,sun),0.);
 vec2 k=r.xz/(y+.16);vec4 n=nb(k*vec2(.055,.10)+vec2(T*.0006,0)),m=nb(k*vec2(.16,.30));
 float ci=smoothstep(.46,.86,n.r*.72+m.g*.32)*smoothstep(.02,.22,y);c=mix(c,mix(lit,hor,.35)*(.72+.6*pow(d,5.)),ci*.55*(1.-.72*night));
 float hi=1.-.62*smoothstep(.45,.95,dot(c,vec3(.333)));c+=sunc*(pow(d,5.)*.17+pow(d,40.)*.30+pow(d,320.)*.45)*hi;c=c/(1.+max(0.,max(c.r,max(c.g,c.b))-1.)*.8);
 float disc=smoothstep(.99868,.99925,d);c=mix(c,mix(mix(vec3(1.,.90,.66),vec3(1.,.985,.93),smoothstep(.45,.9,sunc.g))*1.04,vec3(1.,.96,.88)*(.8+.25*nz(p*1.1).r),night),disc);
 vec3 fog=hor+sunc*(pow(d,5.)*.17+pow(d,40.)*.18);float az=atan(r.x,-r.z);
 float bank=-.006+.135*pow(nb(vec2(az*.42+go*.001,.2)).b,1.6)*smoothstep(.25,.8,nb(vec2(az*.30+.1,.6)).r)*1.5+.030*nb(vec2(az*1.3,.8)).b;
 float bm=smoothstep(.006,-.012,r.y-bank);vec3 bc=mix(fog,mix(shade,hor,.62),smoothstep(.0,.06,r.y)*.7);bc=mix(bc,mix(lit,fog,.25),smoothstep(-.030,.0,r.y-bank)*.75);c=mix(c,bc,bm);
 vec2 g=vec2(az*60.,r.y*70.),i=floor(g);float s=fract(sin(dot(i,vec2(127.1,311.7)))*43758.5);vec2 f=fract(g)-.5;
 c+=night*step(.93,s)*exp(-dot(f,f)*60.)*(.5+.5*sin(T*1.5+s*99.))*smoothstep(.04,.3,y)*(1.-ci*.6)*(1.-disc);
 o=vec4(c+(texture(N,gl_FragCoord.xy/256.).a-.5)/170.,1);}`;

const ground = `${GLASS}${LAND}
void main(){vec3 r=normalize(vec3(p/F,-1.))*V;if(r.y>-.004){o=vec4(0);return;}
 float t=max(.05,(.62-cam.y)/r.y),j=texture(N,gl_FragCoord.xy/256.).a,A=0.,sd=max(dot(r,sun),0.);vec3 C=vec3(0),fog=hor+sunc*(pow(sd,5.)*.17+pow(sd,40.)*.18);t*=1.+j*.028;
 for(int i=0;i<40;i++){float st=max(.10,t*.052);lod=clamp(log2(t*.13),0.,4.5);vec3 q=cam+r*t;if(q.y<-2.6||t>230.)break;float h=land(q.xz),d=h-q.y;
  if(d>-.10){vec4 f=textureLod(N,(q.xz+vec2(0.,-go))*.26+q.y*.11,lod+1.3);d+=(f.b-.55)*.46*exp(-t*.05);float a=1.-exp(-max(0.,d)*st*5.2);
   if(a>.004){float up=land(q.xz+sun.xz*1.15)-q.y-sun.y*1.15,l=clamp(.60-up*1.15,0.,1.)*clamp(.42+(q.y+1.25)*.62,.12,1.);l=mix(l,l*l,.35);vec3 c=mix(shade,lit,l);c+=sunc*pow(sd,8.)*(.30*l+.16);
    float R=length(q.xz-song.xy),k=(R-song.z)/(.35+song.z*.10);c+=mix(sunc,vec3(1.,.85,.6),.5)*exp(-k*k)*song.w*1.25;vec3 L=q-lamp;c+=vec3(1.,.62,.26)*night*1.1*exp(-dot(L,L)*.9);
    c=mix(c,fog,1.-exp(-t*.0125));C+=(1.-A)*a*c;A+=(1.-A)*a;if(A>.985)break;}}
  t+=st*(1.+smoothstep(-.1,-1.5,d)*1.4);}
 C+=(1.-A)*mix(fog,mix(shade,fog,.3),smoothstep(-.10,-.35,r.y));float hz=smoothstep(-.022,-.004,r.y);o=vec4(mix(C,fog,hz),1.)*smoothstep(-.004,-.012,r.y);}`;

const air = `${LAND}
vec3 day(vec3 w,vec3 g,float ao){float df=max(0.,dot(g,sun)*.75+.25),up=.5+.5*g.y;return (mix(shade,top,.4)*1.5*up+shade*.45*(1.-up)+sunc*df*.95)*mix(.55,1.,ao);}
vec4 air(vec3 c,vec3 w,vec3 cam,float A){float h=land(w.xz),k=w.y-h+(nz((w.xz+vec2(0.,-go))*.26).b-.55)*.38,up=smoothstep(-.28,.16,k);
 c=mix(mix(shade,lit,.5),c,.25+.75*up);c=mix(c,hor,1.-exp(-dot(w-cam,w-cam)*.0011));return vec4(c,1.)*up*A;}`;

const DOLPHIN = [.26, .08, 3.2, .08] as const, WHALE = [.21, .40, 1.15, .1] as const;

const CALF: Friend = { id: 'babyHumpback', name: 'calf', size: 1.48, swim: [.24, .44, 1.78, .1], voice: 'strings' };
const LITTLE_DOLPHIN: Friend = { id: 'dolphin', name: 'dolphin', size: 1.15, swim: [.24, .10, 2.6, .08], voice: 'flute' };
const FLYER: Friend = { id: 'flyingFish', name: 'flying fish', size: .95, swim: [.13, .18, 2.6, .1], side: 1, voice: 'flute' };

export const realm: Realm = {
  id: 'clouds', sky, ground, air, veil: [.93, .90, .92],
  stops: DAY,
  trail: { bit: 'puff', c: [.80, .78, .80], size: .16, life: 2.2, rise: .02, solid: .5 },
  lens: { near: .9, far: .55, glow: .5, shade: .35 },
  dust: { c: [.30, .26, .24], size: .010, fall: .02, count: 90 },
  places: {
    ocean: {
      carrier: { id: 'humpback', name: 'whale', size: 3.7, swim: WHALE, seat: .16 },
      friends: [CALF, LITTLE_DOLPHIN, { id: 'turtle', name: 'turtle', size: .95, swim: [0, 1.1, 1.7, .2], voice: 'piano' }, { id: 'manta', name: 'manta', size: .95, swim: [.05, .85, 1.6, .06], voice: 'clarinet' }],
      guest: { id: 'dolphin', size: .96, way: 'leap', swim: DOLPHIN },
      look: [0, 0, 0, 0],
    },
    move: {
      carrier: { id: 'dolphin', name: 'dolphin', size: 3.1, swim: [.20, .10, 1.9, .08], seat: .12, lift: .34 },
      friends: [LITTLE_DOLPHIN, { id: 'sailfish', name: 'sailfish', size: 1.35, swim: [.16, .05, 2.6, .1], side: 1, voice: 'clarinet' }, FLYER, CALF],
      guest: { id: 'flyingFish', size: .55, way: 'leap', swim: [.10, .10, 5, .1], side: 1 },
      look: [0, 0, 0, 0],
    },
    wake: {
      carrier: { id: 'turtle', name: 'turtle', size: 3, swim: [0, 1.0, 1.15, .2], seat: .04 },
      friends: [{ id: 'turtle', name: 'little turtle', size: .92, swim: [0, 1.1, 1.7, .2], voice: 'piano' }, LITTLE_DOLPHIN, FLYER, CALF],
      shoals: [{ id: 'silverside', count: 26, size: .26, at: [1.7, .55, -9], spread: [.9, .45, 1.1], speed: .35, swim: [.2, 0, 7, .1] }],
      guest: { id: 'dolphin', size: .9, way: 'leap', swim: DOLPHIN },
      look: [0, 0, 0, 0],
    },
    skipping: {
      carrier: { id: 'flyingFish', name: 'flying fish', size: 3.2, swim: [.10, .16, 1.5, .1], side: 1, seat: .10 },
      friends: [FLYER, LITTLE_DOLPHIN, { id: 'turtle', name: 'turtle', size: .95, swim: [0, 1.1, 1.7, .2], voice: 'piano' }, CALF],
      shoals: [{ id: 'sardine', count: 30, size: .24, at: [1.7, .4, -9], spread: [.9, .45, 1.1], speed: .45, swim: [.2, 0, 8, .1] }],
      guest: { id: 'flyingFish', size: .6, way: 'leap', swim: [.10, .10, 5, .1], side: 1 },
      look: [0, 0, 0, 0],
    },
  },
};
