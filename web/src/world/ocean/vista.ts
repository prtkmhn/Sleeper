// A world with a country of its own: its light from the last dark to noon, the hills far away, the beams that fall from its sun or moon,
// the mist over its floor and the colour of the lamps that live there. Lullaby has one, a moon garden seen from a cradle. A world without
// one looks as it always did. To give one to another world, add it to VISTAS: every number is said below.
import type { V3 } from '../math';
import { type Palette } from '../ride/sky';

const pal = (top: V3, hor: V3, lit: V3, shade: V3, sunc: V3): Palette => ({ top, hor, lit, shade, sunc });

export interface Vista {
  /** The light at a height of the day: 0 asleep .. .06 night .. .34 evening .. .62 gold .. 1 noon. */
  stops: [number, Palette][];
  /** How high the hills far off rise, in metres; how strong the beams are; how thick the mist lies on the ground. */
  hills: number; beams: number; mist: number;
  /** How large the sun or the moon stands there, against the usual. */
  disc: number;
  /** What grows there, and nothing else does. */
  grows: readonly string[];
  /** Lamps, pearls and shells: their colour, and how strongly they burn by day and at night. */
  pearl: V3; burn: readonly [number, number];
}

export const VISTAS: Record<string, Vista> = {
  lullaby: {
    grows: ['moon-gate', 'lantern-tree', 'great-shell', 'night-bells', 'sleep-stones', 'moon-reeds', 'deep-lily'],
    hills: 15, beams: 1, mist: 1, disc: 2.1, pearl: [1, .78, .50], burn: [.80, 1.5],
    stops: [
      [0, pal([.006, .010, .036], [.020, .032, .078], [.085, .115, .19], [.008, .014, .036], [.12, .13, .17])],
      [.05, pal([.026, .040, .124], [.110, .150, .296], [.34, .42, .62], [.030, .043, .110], [.52, .53, .60])],
      [.13, pal([.052, .062, .200], [.230, .200, .390], [.46, .48, .70], [.048, .058, .160], [.70, .60, .62])],
      [.34, pal([.150, .165, .430], [.680, .420, .520], [.82, .68, .80], [.115, .120, .340], [1, .66, .46])],
      [.62, pal([.260, .310, .620], [.760, .600, .680], [.94, .84, .88], [.190, .190, .430], [1, .80, .60])],
      [1, pal([.260, .400, .720], [.600, .700, .860], [.92, .94, 1], [.170, .235, .490], [1, .92, .80])],
    ],
  },
};
/** Where the sun or the moon of such a world stands: high while there is time, and behind the hills when it is up. */
export const setting = (h: number) => (-6 + 38.3 * (1 - Math.exp(-2.8 * h))) * Math.PI / 180;
const NONE = [0, 0, 0, 0], DARK = [0, 0, 0, 0];
/** Whether this may stand in the garden of that song. */
export const grows = (world: string, k: { id: string; only?: readonly string[] }) => VISTAS[world] ? VISTAS[world].grows.includes(k.id) : !k.only;
/** What the shaders are told: `night` 0..1, `awake` 0 when the sea has gone dark for sleep. */
export function vistaOf(world: string, night: number, awake: number): { vista: readonly number[]; pearl: readonly number[] } {
  const v = VISTAS[world]; if (!v) return { vista: NONE, pearl: DARK };
  const burn = (v.burn[0] + (v.burn[1] - v.burn[0]) * night) * (.10 + .90 * awake);
  return { vista: [1, v.hills, v.beams * (.35 + .65 * awake), v.mist], pearl: [...v.pearl, burn] };
}

/** At the head of every water shader. `hearth`: up to three lamps near you, as you see them, and how strongly each one lights what is round it. */
export const VISTA = `uniform vec4 vista,pearl,hearth[3];
// Open water in a direction: bright and wide over the horizon, deep above, and warm to the side of the light.
vec3 dream(vec3 r){float y=r.y,u=max(y,0.),d=max(dot(r,sun),0.),s=max(dot(normalize(vec3(r.x,0.,r.z)),normalize(vec3(sun.x,0.,sun.z))),0.);
 vec3 c=mix(hor,top,1.-exp(-u*2.1-u*u*2.6));c=mix(c,mix(shade,hor,.42),smoothstep(.03,-.60,y)*.85);
 return c+sunc*(.13*s*s*s*exp(-abs(y-.03)*5.)+.12*pow(d,7.)+.20*pow(d,42.));}
// The lamps light the ground, the plants and the animals alike.
vec3 warmth(vec3 w,vec3 g){vec3 c=vec3(0.);for(int i=0;i<3;i++){vec3 d=hearth[i].xyz-w;float l=dot(d,d);c+=hearth[i].w*(.35+.65*max(0.,dot(g,d)*inversesqrt(l+.01)))/(1.+l*.085);}return c*pearl.rgb*pearl.w;}
`;
/** Stalks and leaves too thin to be painted, in the light of such a world: dark at the foot, silver at the tip. */
export const STALK = `if(part==33.)al=mix(vec3(.17,.33,.44),vec3(.62,.88,.80),smoothstep(.0,.62,q.y));
 // Where one fold hides another the sheet was never painted: it wears what is round it there, not black.
 if(vista.x>.5&&part<3.5){float gap_=smoothstep(.84,.96,thin);if(thin>.34){vec4 k=textureLod(skin,sx.xy,2.);if(k.a<.3)k=textureLod(skin,sx.xy,3.6);vec3 a=k.rgb/max(.25,k.a)*.72;gap_=max(gap_,step(.001,sway)*smoothstep(.34,.50,thin)*smoothstep(.86,.52,dot(al,vec3(1.))/dot(a,vec3(1.))));al=mix(al,a*(.68+.46*a),gap_);thin=mix(thin,.29,gap_);ao=mix(ao,.80,gap_);g=normalize(mix(g,normalize(n),gap_));}ao=max(ao,.42);}
 // Close by, moss and blossoms and stone have a grain of their own, laid out in metres, so the largest things are as fine as the smallest.
 if(vista.x>.5&&part<3.5){float soft_=smoothstep(26.,7.,reach_),bloom=smoothstep(.16,.24,thin)*smoothstep(.42,.34,thin);vec2 m=place(w);vec3 t=abs(normalize(n));t/=t.x+t.y+t.z;
  vec4 a1=nz(m*.471)*t.y+nz(vec2(m.x,w.y)*.471+.3)*t.z+nz(vec2(m.y,w.y)*.471+.6)*t.x,a2=nz(m*1.733)*t.y+nz(vec2(m.x,w.y)*1.733+.3)*t.z+nz(vec2(m.y,w.y)*1.733+.6)*t.x;
  // The sheet of a tree is laid on from above: under its crown the trunk would wear blossoms. It wears its own bark.
  float under_=step(.001,sway)*smoothstep(.22,.27,thin)*smoothstep(.40,.34,thin)*smoothstep(.56,.49,q.y+.28*length(q.xz));if(under_>0.){al=mix(al,mix(vec3(.094,.089,.195),vec3(.50,.41,.57),smoothstep(.25,.75,a2.b)),under_);thin*=1.-under_;bloom*=1.-under_;}
  float puff=a1.b*.55+a2.b*.45;al*=1.+soft_*(mix(.30,.62,bloom)*(puff-.38)+.30*bloom*smoothstep(.55,.72,a2.r));al=mix(al,vec3(.96,.86,.93),bloom*soft_*smoothstep(.46,.64,puff)*.45);
  g=normalize(g+soft_*mix(.45,.95,bloom)*vec3(a1.r-.5+.8*(a2.r-.5),a1.g-.5+.8*(a2.b-.4),a1.a-.5+.8*(a2.g-.5)));}
 `;
/** The sky of such a world: beams, three rows of hills, each paler than the one before it, and somebody very large who passes behind the first. */
export const FARAWAY = `
vec3 faraway(vec3 r,vec3 pass_){vec3 c=dream(r);float y=r.y,d=max(dot(r,sun),0.);
 // They fan out from the light itself, so they fall the way it falls.
 vec3 a=normalize(cross(sun,vec3(0.,1.,0.))),b=cross(a,sun);float k=atan(dot(r,a),dot(r,b))*.15915494,off=1.-d;
 float beam=smoothstep(.40,.86,nb(vec2(k*3.+T*.0010,.31+T*.0006)).b*.58+nb(vec2(k*8.-T*.0016,.72)).r*.46);
 c+=mix(sunc,lit,.45)*beam*vista.z*.34*exp(-off*1.5)*smoothstep(.0,.045,off)*smoothstep(-.16,.12,y)*(1.-.35*night);
 float l=max(.05,length(r.xz)),e=y/l,s=pow(max(dot(normalize(r.xz),normalize(sun.xz)),0.),4.);vec2 way_=abroad(r.xz/l);
 // Long round hills, and here and there a slender tower: they are asleep too.
 for(int i=2;i>=0;i--){float f=float(i),R=i==0?46.:i==1?78.:128.;vec2 q=way_*R+at+f*vec2(170.,90.);
  float soft_=nb(q*.005+.13).r,tower=nb(q*.018+.4).b,crest=nb(q*.041+.7).g;
  float H=vista.y*(.42+.40*f)*(.35+1.55*smoothstep(.28,.80,soft_)+.70*smoothstep(.52,.95,tower)*smoothstep(.40,.60,soft_)+.14*(crest-.5)),t=(BED+H-cam.y)/R-e;
  float m=smoothstep(-.012-.004*f,.026+.006*f,t),haze_=.42+.21*f;vec3 col=mix(mix(shade,top,.30),dream(vec3(r.x,.02,r.z)),haze_);
  col+=mix(sunc,lit,.3)*(.04+.17*s)*exp(-max(0.,t)*R*.55)*(1.-.22*f);
  // Mist stands between the rows: their feet are gone in it.
  c=mix(c,col,m*(.10+.90*smoothstep(-.045,.13+.03*f,e)));if(i==1)c*=pass_;}
 return c;}
`;

/** What burns there: every lamp breathes in its own time, and all of them answer the music and the ring of a touch. */
export const PEARL = `if(vista.x>.5){float k=max(0.,dot(g,e)),b=part==4.?1.:part<3.5?smoothstep(.48,.80,thin)*.62:0.,R=length(w.xz-song.xy),z=(R-song.z)/(.6+song.z*.14);
 // Leaves of the deep are soft: the light goes round them and through them.
 if(part==33.)c=al*(mix(shade,hor,.55)*(.75+.35*g.y)+mix(sunc,lit,.5)*(.30+.30*max(0.,dot(g,sun)))+warmth(w,g));
 if(part==4.)c*=mix(.8,.25,min(1.,pearl.w));c+=(part==4.?mix(pearl.rgb*.78,vec3(1.18,1.08,.90),k*k):pearl.rgb)*pearl.w*b*(.86+.14*sin(T*.31+w.x*.7+w.z*.9)+.35*snd.z+.9*exp(-z*z)*song.w);}`;
