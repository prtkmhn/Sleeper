// A world with a country of its own: its light from the last dark to noon, the hills far away, the beams that fall from its sun or moon,
// the mist over its floor and the colour of the lamps that live there. Lullaby has one, a moon garden seen from a cradle. A world without
// one looks as it always did. To give one to another world, write vistas/<its id>.ts: every number is said in vistas/kind.ts.
import { VISTAS } from './vistas';
import type { Vista } from './vistas/kind';
export { VISTAS };
export type { Vista } from './vistas/kind';

/** Where the sun or the moon of such a world stands: high while there is time, and behind the hills when it is up. */
export const setting = (h: number) => (-6 + 38.3 * (1 - Math.exp(-2.8 * h))) * Math.PI / 180;
const NONE = [0, 0, 0, 0], DARK = [0, 0, 0, 0];
/** The floor, the stars and the second colour of the lamps, as the shaders want them: hollows and how many stars, crests, moss, lamps and how many of them. */
const SAND: readonly number[] = [.47, .47, .62, 0, .74, .72, .78, 0, .42, .60, .58, 0, 1, 1, 1, 0];
const soilOf = (v: Vista, awake: number) => { const s = SAND.slice(); v.soil?.forEach((c, i) => c.forEach((q, j) => { s[i * 4 + j] = q; })); s[3] = (v.stars ?? 0) * (.15 + .85 * awake); if (v.pearl2) { v.pearl2.forEach((q, j) => { s[12 + j] = q; }); s[15] = 1; } return s; };
const BARE = new Float32Array(40);
const told = new Map<string, Float32Array>();
/** The shore of a world as the shaders read it, or nothing at all. */
export function shoreOf(world: string): Float32Array {
  const s = VISTAS[world]?.shore; if (!s) return BARE; let a = told.get(world);
  if (!a) told.set(world, a = new Float32Array([...s.sand, ...s.hollow, ...s.carpet, ...s.crust, ...s.skin, ...s.leaf, 1, ...s.tip, 1, ...s.stain, s.firm, ...s.second, 0, ...s.third, 0]));
  return a;
}
/** Whether this may stand in the garden of that song. */
export const grows = (world: string, k: { id: string; only?: readonly string[] }) => VISTAS[world] ? VISTAS[world].grows.includes(k.id) : !k.only;
/** What the shaders are told: `night` 0..1, `awake` 0 when the sea has gone dark for sleep. */
export function vistaOf(world: string, night: number, awake: number): { vista: readonly number[]; pearl: readonly number[]; soil: readonly number[] } {
  const v = VISTAS[world]; if (!v) return { vista: NONE, pearl: DARK, soil: SAND };
  const burn = (v.burn[0] + (v.burn[1] - v.burn[0]) * night) * (.10 + .90 * awake);
  return { vista: [1, v.hills, v.beams * (.35 + .65 * awake), v.mist], pearl: [...v.pearl, burn], soil: v.soil || v.stars || v.pearl2 ? soilOf(v, awake) : SAND };
}

/** At the head of every water shader. `hearth`: up to three lamps near you, as you see them, and how strongly each one lights what is round it. */
export const VISTA = `uniform vec4 vista,pearl,hearth[3],soil[4];
float bedY(){return basin>.5&&basin<2.5?-7.6:mix(BED,-10.,realm.z);}
vec3 lampAt(vec2 q){return soil[3].w>.5?mix(pearl.rgb,soil[3].rgb,smoothstep(.46,.54,nz(q*.043+.17).g)):pearl.rgb;}
// Open water in a direction: bright and wide over the horizon, deep above, and warm to the side of the light.
vec3 dream(vec3 r){float y=r.y,u=max(y,0.),d=max(dot(r,sun),0.),s=max(dot(normalize(vec3(r.x,0.,r.z)),normalize(vec3(sun.x,0.,sun.z))),0.);
 vec3 c=mix(hor,top,1.-exp(-u*2.1-u*u*2.6));c=mix(c,mix(shade,hor,.42),smoothstep(.03,-.60,y)*.85);
 return c+sunc*(.13*s*s*s*exp(-abs(y-.03)*5.)+.12*pow(d,7.)+.20*pow(d,42.));}
// The lamps light the ground, the plants and the animals alike.
vec3 warmth(vec3 w,vec3 g){vec3 c=vec3(0.);for(int i=0;i<3;i++){vec3 d=hearth[i].xyz-w;float l=dot(d,d);c+=hearth[i].w*(.35+.65*max(0.,dot(g,d)*inversesqrt(l+.01)))/(1.+l*.085);}return c*pearl.rgb*pearl.w;}
`;
/** Stalks and leaves too thin to be painted, in the light of such a world: dark at the foot, silver at the tip. */
export const STALK = `if(part==33.)al=mix(vec3(.17,.33,.44),vec3(.62,.88,.80),smoothstep(.0,.62,q.y));if(part==33.&&vista.x>.5&&realm.z>.5)al=mix(vec3(.46,.78,.84),vec3(.92,.98,1.),smoothstep(.0,.5,q.y)); // frosted, under the ice
 // On a shore: leaves in the green of the place, fingers of coral pale at their tips.
 bool ashore=shore[5].w>.5;if(ashore&&part==33.)al=mix(shore[5].rgb,shore[6].rgb,smoothstep(.0,.85,q.y));if(part==34.)al=vec3(.46+.50*smoothstep(.12,1.,q.y));if(part==35.)al=vec3(.95,.93,.88);
 // Where one fold hides another the sheet was never painted: it wears what is round it there, not black.
 if(vista.x>.5&&part<3.5){float gap_=smoothstep(.84,.96,thin);if(thin>.34){vec4 k=textureLod(skin,sx.xy,2.);if(k.a<.3)k=textureLod(skin,sx.xy,3.6);vec3 a=k.rgb/max(.25,k.a)*.72;gap_=max(gap_,step(.001,sway)*smoothstep(.34,.50,thin)*smoothstep(.86,.52,dot(al,vec3(1.))/dot(a,vec3(1.))));al=mix(al,a*(.68+.46*a),gap_);thin=mix(thin,.29,gap_);ao=mix(ao,.80,gap_);g=normalize(mix(g,normalize(n),gap_));}ao=max(ao,.42);}
 // Close by, moss and blossoms and stone have a grain of their own, laid out in metres, so the largest things are as fine as the smallest.
 if(vista.x>.5&&part<3.5){float soft_=smoothstep(26.,7.,reach_),bloom=ashore?0.:smoothstep(.16,.24,thin)*smoothstep(.42,.34,thin);vec2 m=place(w);vec3 t=abs(normalize(n));t/=t.x+t.y+t.z;
  vec4 a1=nz(m*.471)*t.y+nz(vec2(m.x,w.y)*.471+.3)*t.z+nz(vec2(m.y,w.y)*.471+.6)*t.x,a2=nz(m*1.733)*t.y+nz(vec2(m.x,w.y)*1.733+.3)*t.z+nz(vec2(m.y,w.y)*1.733+.6)*t.x;
  // The sheet of a tree is laid on from above: under its crown the trunk would wear blossoms. It wears its own bark.
  float under_=step(.001,sway)*smoothstep(.22,.27,thin)*smoothstep(.40,.34,thin)*smoothstep(.56,.49,q.y+.28*length(q.xz));if(under_>0.&&!ashore){al=mix(al,mix(vec3(.094,.089,.195),vec3(.50,.41,.57),smoothstep(.25,.75,a2.b)),under_);thin*=1.-under_;bloom*=1.-under_;}
  float puff=a1.b*.55+a2.b*.45;al*=1.+soft_*(mix(.30,.62,bloom)*(puff-.38)+.30*bloom*smoothstep(.55,.72,a2.r));al=mix(al,vec3(.96,.86,.93),bloom*soft_*smoothstep(.46,.64,puff)*.45);
  g=normalize(g+soft_*mix(.45,.95,bloom)*vec3(a1.r-.5+.8*(a2.r-.5),a1.g-.5+.8*(a2.b-.4),a1.a-.5+.8*(a2.g-.5)));}
 // Everything wears the colours of its shore, each head of coral one of three.
 if(ashore&&stain>0.&&(part<3.5||part==34.)){float l=dot(al,vec3(.30,.55,.15)),k=fract(kin*7.31+.17*floor(kin*3.));vec3 t=k<.44?shore[7].rgb:k<.76?shore[8].rgb:shore[9].rgb;al=mix(al,mix(mix(t*t,t,.55),mix(t,vec3(1.),.42*smoothstep(.55,1.,l)),smoothstep(.10,.85,l))*(.35+.85*l),shore[7].w*stain);}
 `;
/** The sky of such a world: beams, three rows of hills, each paler than the one before it, and somebody very large who passes behind the first. */
export const FARAWAY = `
// A sky full of stars, under water: near ones and far ones that twinkle slowly, a pale river of them, and round the light itself the arms of a galaxy that turns once in an hour.
vec3 stars(vec2 u,float r,float much){vec2 k=floor(u),j=fract(sin(vec2(dot(k,vec2(127.1,311.7)),dot(k,vec2(269.5,183.3))))*43758.5453);float id=fract(j.x*7.3+j.y*3.1),d=length(fract(u)-.2-.6*j)/r;return mix(vec3(.62,.72,1.),vec3(1.,.80,.46),step(.55,j.x))*(exp(-d*d)+.16*exp(-d*.9))*step(1.-much,id)*(.45+.55*sin(T*(.2+.4*j.y)+id*50.));}
vec3 heaven(vec3 r,vec3 a,vec3 b,float off){vec2 d=abroad(r.xz);float az=atan(d.x,d.y)*15.9154943,up=smoothstep(-.02,.16,r.y);
 float river=exp(-pow((r.y-.34-.20*sin(az*.0628319*2.+.6))*3.6,2.));vec3 c=(stars(vec2(az,r.y*17.),.055,.42)+.8*stars(vec2(az*2.,r.y*36.+7.),.10,.30+.4*river))*up;
 c+=mix(vec3(.20,.16,.52),vec3(.62,.42,.40),nb(vec2(az*.06,r.y*2.)).r)*river*smoothstep(.30,.80,nb(vec2(az*.05,r.y*1.4+.3)).r*.6+nb(vec2(az*.13,r.y*3.7)).b*.5)*up*.34;
 vec2 q=vec2(dot(r,a),dot(r,b));q=vec2(q.x*.92+q.y*.40,(q.y*.92-q.x*.40)*2.1);float R=length(q),t=atan(q.y,q.x),arm=pow(.5+.5*sin(2.*t+5.2*log(R+.02)-T*.010),2.2)*(.55+.8*nb(q*.55+.2).b);
 c+=(mix(vec3(1.,.70,.34),vec3(.36,.34,.92),smoothstep(.12,.55,R))*arm*.62*smoothstep(.05,.13,R)+vec3(1.,.72,.38)*.30*exp(-R*7.))*exp(-R*R*7.)*step(off,.9);return c;}
// The skin of the sea from below, quiet and clean: long soft swells, a net of light that the waves fold, a bright door round the sun; and under rain, rings.
vec3 lid(vec3 r,vec3 c){float y=r.y;if(y<.012||shore[4].x<=0.)return c;float t=max(.4,UP-cam.y)/y,f=exp(-t*.026)*smoothstep(.012,.16,y),d=max(dot(r,sun),0.);vec2 w=place(cam+r*t),z=w+(nz(w*.031+T*.0020).rg-.5)*7.;
 float a=nz(z*vec2(.050,.034)+vec2(T*.0040,-T*.0060)).r*.62+nz(z*vec2(.117,.083)-vec2(T*.0070,T*.0050)).g*.38,s=smoothstep(.34,.66,a);
 c=mix(c,mix(c*vec3(.80,.90,.95),mix(top,lit,.62)+sunc*.10,s),f*shore[4].x*.80);
 c+=mix(sunc,lit,.4)*web(z*.36)*f*shore[4].x*(.10+.30*pow(d,3.));
 if(shore[4].y>0.){float rings=0.;for(int i=0;i<3;i++){vec2 u=w*(i==0?.42:i==1?.63:.90)+float(i)*7.3,k=mod(floor(u),630.),h=fract(sin(vec2(dot(k,vec2(127.1,311.7)),dot(k,vec2(269.5,183.3))))*43758.5453);float g=fract(T*(.34+.2*h.y)+h.x*7.),l=length(fract(u)-.5-(h-.5)*.36),e=(l-g*.34)*26.;rings+=(exp(-e*e)+.55*exp(-(e+3.4)*(e+3.4)))*(1.-g)*smoothstep(0.,.08,g);}
  c+=mix(lit,vec3(1.),.4)*rings*shore[4].y*exp(-t*.045)*smoothstep(.05,.22,y);}
 return c;}
// A forest far away: rows of tall soft columns, each paler than the one before it, that move as one.
float trunks(float az,float e,float i){float n=i<.5?34.:i<1.5?58.:92.,x=az*.15915494*n+i*3.7+.10*sin(e*5.+T*.21+i*2.),k=floor(x),h=fract(sin(mod(k,n)*91.7+i*17.)*43758.5453),g=fract(h*7.7),u=fract(x)-.5-(h-.5)*.5;
 float leafy=nb(vec2(h*3.1,e*1.7+g)).r*.6+nb(vec2(h*5.3+u*.6,e*4.3)).g*.55,w=(.055+.11*g)*(.35+1.5*smoothstep(.30,.72,leafy));return smoothstep(w,w*.35,abs(u))*step(.24,h);}
vec3 faraway(vec3 r,vec3 pass_){vec3 c=dream(r);float y=r.y,d=max(dot(r,sun),0.);
 // They fan out from the light itself, so they fall the way it falls.
 vec3 a=normalize(cross(sun,vec3(0.,1.,0.))),b=cross(a,sun);float k=atan(dot(r,a),dot(r,b))*.15915494,off=1.-d;
 float beam=smoothstep(.40,.86,nb(vec2(k*3.+T*.0010,.31+T*.0006)).b*.58+nb(vec2(k*8.-T*.0016,.72)).r*.46);
 c+=mix(sunc,lit,.45)*beam*vista.z*.34*exp(-off*1.5)*smoothstep(.0,.045,off)*smoothstep(-.16,.12,y)*(1.-.35*night);
 float l=max(.05,length(r.xz)),e=y/l,s=pow(max(dot(normalize(r.xz),normalize(sun.xz)),0.),4.);vec2 way_=abroad(r.xz/l);
 if(soil[0].w>0.)c+=heaven(r,a,b,off)*soil[0].w;
 // Long round hills, and here and there a slender tower: they are asleep too.
 for(int i=2;i>=0;i--){float f=float(i),R=i==0?46.:i==1?78.:128.;vec2 q=way_*R+at+f*vec2(170.,90.);
  float soft_=nb(q*.005+.13).r,tower=nb(q*.018+.4).b,crest=nb(q*.041+.7).g;
  float H=vista.y*(.42+.40*f)*(.35+1.55*smoothstep(.28,.80,soft_)+.70*smoothstep(.52,.95,tower)*smoothstep(.40,.60,soft_)+.14*(crest-.5)),t=(bedY()+H-cam.y)/R-e;
  float m=smoothstep(-.012-.004*f,.026+.006*f,t),haze_=.42+.21*f;vec3 col=mix(mix(shade,top,.30),dream(vec3(r.x,.02,r.z)),haze_);
  col+=mix(sunc,lit,.3)*(.04+.17*s)*exp(-max(0.,t)*R*.55)*(1.-.22*f);
  // Mist stands between the rows: their feet are gone in it.
  c=mix(c,col,m*(.10+.90*smoothstep(-.045,.13+.03*f,e)));if(i==1)c*=pass_;
  if(shore[4].w>0.)c=mix(c,mix(col,shade,.30-.10*f),trunks(atan(way_.x,-way_.y),e,f)*shore[4].w*(.80-.20*f)*smoothstep(-.12,.02,e));}
 return lid(r,c);}
`;

/** What burns there: every lamp breathes in its own time, and all of them answer the music and the ring of a touch. */
export const PEARL = `if(vista.x>.5){float k=max(0.,dot(g,e)),b=part==4.?1.:part<3.5?smoothstep(.48,.80,thin)*.62:0.,R=length(w.xz-song.xy),z=(R-song.z)/(.6+song.z*.14);
 // Leaves of the deep are soft: the light goes round them and through them.
 if(part==33.)c=al*(mix(shade,hor,.55)*(.75+.35*g.y)+mix(sunc,lit,.5)*(.30+.30*max(0.,dot(g,sun)))+warmth(w,g));
 if(part==4.)c*=mix(.8,.25,min(1.,pearl.w));vec3 lamp_=lampAt(place(w));c+=(part==4.?mix(lamp_*.78,vec3(1.18,1.08,.90),k*k):lamp_)*pearl.w*b*(.86+.14*sin(T*.31+w.x*.7+w.z*.9)+.35*snd.z+.9*exp(-z*z)*song.w);}`;
