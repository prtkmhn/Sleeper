// The small bodies of the sounds: what falls, drifts, glimmers and flies in the sea and over it. All of it lives in the shaders: each of them works
// out where it is from its own number and the time, nothing is kept or moved here, and what is silent is not drawn at all.
import type { V3 } from '../math';
import type { GL, Paint, Value } from '../ride/gl';
import { clamp, mix, type Palette } from '../ride/sky';
import { COMMON } from '../ride/realm';
import { AIR, SEA } from './water';
import { FAINT, type Weather } from './weather';

const EYE = `uniform vec3 cam;${COMMON}${SEA}uniform mat3 V;uniform float F,asp;float h(float n){return fract(sin(n*78.233)*43758.5453);}
// A place in the water around you that stays where it is while you swim: whatever drops out on one side comes in on the other. xy: from you, as you look; zw: in the sea. \`soft\` falls to 0 at the edge.
vec4 pod(vec2 dice,float B,float ahead,out float soft){vec2 m=at+abroad(vec2(0.,-ahead)),z=mod(dice*B-m,B)-B*.5,k=abs(z)/B;soft=smoothstep(.5,.38,max(k.x,k.y));return vec4(inward(z)+vec2(0.,-ahead),m+z);}
// The same up and down.
float tier(float dice,float H,float mid,out float soft){float y=mod(dice*H-mid,H)-H*.5;soft=smoothstep(.5,.36,abs(y)/H);return mid+y;}
`;
/** Points of light, bubbles, flakes. `kind` says how they live; `lv` 0..1 how many of them; `foot` 1: along the floor, 0: around you. */
const mote: [string, string] = [`${EYE}uniform float kind,lv,many,size,focus,blur,least,pace,foot,top_;uniform vec2 drift;uniform vec3 tone,late,from;out vec2 q;out vec3 c;out float what;
float dot_(float a,float at_){float x=(a-at_)/.030;return exp(-x*x);}
void main(){float i=float(gl_InstanceID),u=h(i+.13),v=h(i+4.7),o_=h(i+9.1),s=size*(.55+.9*o_*o_),b=1.,e=1.,f=1.;what=0.;vec3 w=vec3(0.),t_=tone;
 if(kind<.5){ // plankton that lights up in the beat, some on every one, some on every other, some in between
  vec4 p=pod(vec2(u,v),15.,6.,e);w=vec3(p.x,tier(o_,7.,cam.y-.8,f),p.y);w.xy+=.10*vec2(sin(T*.4+i),cos(T*.33+i*2.));float g=floor(h(i+2.)*3.),a=fract(pace*(g>1.5?.5:1.)+(g>.5&&g<1.5?.5:0.)+.04*h(i+3.));b=.05+exp(-a*3.6)*smoothstep(0.,.07,a)*1.15;t_=mix(tone,late,h(i+6.));}
 else if(kind<1.5){ // embers: out of the fire, up and back with the stream
  float a=fract(T*(.20+.12*u)+v),k=a*(.4+a*.6);w=from+vec3((u-.5)*.20+.42*sin(a*5.+i*1.7)*a+.16*sin(a*13.+i)*a,.02+1.75*k*(.6+.7*o_),2.0*a*a*(.5+v));b=pow(1.-a,1.3)*smoothstep(0.,.05,a)*(.62+.38*sin(T*(6.+5.*u)+i*3.));t_=mix(tone,late,smoothstep(.05,.7,a));s*=1.-.45*a;}
 else if(kind<2.5){ // night: lights between the plants that call in threes, one here, one there
  vec4 p=pod(vec2(u,v),13.,5.6,e);float y=tier(o_,4.,cam.y-1.6,f);w=vec3(p.x,mix(y,land(p.zw)+.25+1.5*o_,foot),p.y);f=mix(f,1.,foot);w.x+=.08*sin(T*.5+i);float a=fract(T*(.17+.10*h(i+3.))+h(i+8.));b=dot_(a,.10)+dot_(a,.19)+dot_(a,.28)+.05;}
 else if(kind<3.5){ // the reef crackles: a glint here, then one there, each only once
  float a=T*(.45+.5*h(i+3.))+h(i+8.)*7.,n=floor(a);a-=n;vec2 d=vec2(h(i+n*.371+.2),h(i+n*.713+5.));vec4 p=pod(d,12.,5.4,e);float o=h(i+n*.17);w=vec3(p.x,mix(tier(o,4.,cam.y-1.4,f),land(p.zw)+.06+.9*o*o,foot),p.y);f=mix(f,1.,foot);b=exp(-a*6.)*smoothstep(0.,.05,a);}
 else if(kind<4.5){ // a stream: strings of bubbles out of the floor
  float j=floor(u*5.);vec4 p=pod(vec2(h(j*11.3+.4),h(j*7.7+2.)),18.,7.5,e);float a=fract(T*(.095+.012*v)+o_),lo=mix(cam.y-3.4,land(p.zw),foot),y=lo+a*min(6.5,top_-lo);w=vec3(p.x+(.03+.22*a)*sin(a*21.+j+i*.6)+.10*(v-.5),y,p.y+(.03+.18*a)*cos(a*17.+i)+.10*(o_-.5));s*=.45+1.1*a;b=smoothstep(0.,.04,a)*smoothstep(1.,.93,a);what=1.;}
 else if(kind<5.5){ // falling: snow, or light that sinks like snow
  vec4 p=pod(vec2(u,v)+drift/14.,14.,5.6,e);w=vec3(p.x+.16*sin(T*.7*(.5+v)+i),tier(o_-T*pace*(.6+.8*h(i+3.))/8.,8.,cam.y-.2,f),p.y+.12*cos(T*.6+i*1.7));b=.45+.55*h(i+6.);}
 else if(kind<6.5){ // a whale feels its way: a row of soft lights that runs off into the dark
  float j=floor(i/9.),k=i-j*9.,a=T*(.105+.02*h(j))+j*.37,n=floor(a);a-=n;float side_=h(j+n*.31)<.5?-1.:1.,y=h(j+n*.7);w=vec3(side_*(3.2-.62*k)*1.25,cam.y-.9+1.7*y+.10*sin(k*.9+n),-9.-5.*h(j+n)-.55*k);float x=a-.08-.055*k;b=x<0.?exp(-x*x*9000.):exp(-x*11.);s*=1.-.05*k;}
 else if(kind<7.5){ // the dust of an old record: warm specks close by, and one of them ticks
  vec4 p=pod(vec2(u,v),6.,3.,e);w=vec3(p.x+.05*sin(T*.3+i),tier(o_+T*.004,4.,cam.y-.5,f),p.y);float a=fract(T*(.23+.2*h(i+3.))+h(i+8.));b=.22+1.1*exp(-a*13.)*smoothstep(0.,.02,a);t_=mix(tone,late,v);}
 else{ // the first cells, and now and then one becomes two
  float j=floor(i*.5),r=i-j*2.;vec4 p=pod(vec2(h(j+.13),h(j+4.7)),7.,3.4,e);float a=fract(T*(.045+.02*h(j+3.))+h(j+8.)),g=smoothstep(.45,.80,a)*smoothstep(1.,.97,a),z=h(j+6.)*6.28+T*.05;w=vec3(p.x+.09*sin(T*.25+j),tier(h(j+9.1),4.6,cam.y-.8,f),p.y);w.xy+=vec2(cos(z),sin(z))*(r*2.-1.)*g*.055;s=size*(.6+.8*h(j+2.));b=.5+.5*smoothstep(0.,.03,a);b*=r>.5?smoothstep(.40,.52,a)*smoothstep(1.,.97,a):1.;t_=mix(tone,late,h(j+1.));what=2.;}
 float on=clamp((lv*1.10-h(i+17.))/.10,0.,1.);vec3 a=V*(w-cam);float d=max(.25,-a.z),r=max(least,s*F/d),R=r+blur*abs(1./d-1./focus);b*=min(1.,r*r/(R*R)*1.6)*smoothstep(.35,1.0,d)*e*f*on;
 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;c=t_*b;gl_Position=b<.004||-a.z<.25?vec4(0.,0.,2.,1.):show(a+vec3(q*R*d/F,0.),F,asp);}`,
`in vec2 q;in vec3 c;in float what;out vec4 o;void main(){float d=length(q);if(d>1.)discard;float s=1.-d;s*=s*(3.-2.*s);
 if(what>1.5)s=(smoothstep(1.,.86,d)*.16+.55*smoothstep(.72,.90,d)*smoothstep(1.,.92,d)+.75*exp(-dot(q-vec2(.16,-.1),q-vec2(.16,-.1))*16.));
 else if(what>.5){float r=smoothstep(.66,.95,d)*smoothstep(1.,.92,d);s=.10+.60*r*(.6+.4*q.y)+.9*smoothstep(.22,0.,length(q-vec2(-.34,.42)));s*=smoothstep(1.,.94,d);}
 if(s<.02)discard;o=vec4(c*s,0);}`];
/** Lines that fall: rain in the air, and under the skin of the sea the thin silver thread every drop pulls after it. */
const fall: [string, string] = [`${EYE}uniform float lv,least,air_;uniform vec3 tone;out vec2 q;out vec3 c;
void main(){float i=float(gl_InstanceID),u=h(i+.13),v=h(i+4.7),e,f=1.,b;vec3 a,z;
 if(air_>.5){vec4 p=pod(vec2(u,v),18.,7.5,e);float y=tier(h(i+9.1)-T*(7.5+2.*u)/11.,11.,cam.y,f),l=.42+.30*v;vec2 lean=inward(vec2(.62,.78))*wx.y*.34;a=vec3(p.x,y,p.y);z=a+vec3(-lean.x,1.,-lean.y).xyz*l;b=.55*step(UP,y);}
 else{float t=T*(.55+.35*u)+h(i+8.)*9.,n=floor(t);t-=n;vec4 p=pod(vec2(h(i+n*.37),h(i+n*.71+3.)),18.,8.5,e);float l=(.45+.95*v)*(1.-exp(-t*6.)),up=smoothstep(.10,.80,t)*l*.85;a=vec3(p.x,UP-l,p.y);z=vec3(p.x+.02,UP-up,p.y);b=(1.-t)*(1.-t)*smoothstep(0.,.03,t);}
 float on=clamp((lv*1.10-h(i+17.))/.10,0.,1.);vec3 A=V*(a-cam),B=V*(z-cam);float d=max(.3,-A.z);vec2 P=A.xy/d,Q=B.xy/max(.3,-B.z),k=Q-P;float l=length(k);k=l>1e-5?k/l:vec2(0.,1.);
 float w=max(least,(air_>.5?.0052:.0085)*F/d)/F;q=vec2(float(gl_VertexID&1)*2.-1.,float(gl_VertexID>>1));vec2 s=mix(P,Q,q.y)+vec2(k.y,-k.x)*q.x*w;b*=e*f*on*min(1.,.0085*F/d/least+.35)*(1.-smoothstep(15.,26.,d));c=tone*b;gl_Position=b<.004||min(-A.z,-B.z)<.35?vec4(0.,0.,2.,1.):show(vec3(s*d,-d),F,asp);}`,
`in vec2 q;in vec3 c;out vec4 o;uniform float air_;void main(){float y=air_>.5?q.y*(1.-q.y)*4.:smoothstep(0.,.12,q.y)*(.35+.65*q.y*q.y),a=(1.-q.x*q.x)*y;if(a<.03)discard;o=vec4(c*a,0);}`];
/** The melody: a river of small fish that rises and falls with the tune, and each note runs through it as a glint. In the deep they carry their own light, in the air they are birds of passage. */
const river: [string, string] = [`${EYE}uniform float many,lv,mid,bird,own;uniform vec4 tune[4];out vec3 w;out vec2 b;out float lit_;
const vec2 S[9]=vec2[9](vec2(.5,0.),vec2(.06,.15),vec2(.06,-.15),vec2(.06,.15),vec2(-.34,0.),vec2(.06,-.15),vec2(-.27,0.),vec2(-.5,.13),vec2(-.5,-.13));
float note(float x){float k=clamp(x,0.,1.)*15.,j=floor(k);int a=int(j),c=min(15,a+1);return mix(tune[a>>2][a&3],tune[c>>2][c&3],k-j);}
vec3 way(float u){float n=note(1.-u);return vec3((u-.5)*13.,mid+.50*sin(u*7.5+T*.21)+.26*sin(u*13.-T*.16)+(n-.25)*1.0,-4.6+1.6*sin(u*5.-T*.13));}
void main(){float i=float(gl_InstanceID),e=fract((i+h(i))/many+T*.011),s=(.17+.09*h(i+11.))*(.80+.30*lv);float on=smoothstep(0.,.12,e)*smoothstep(1.,.88,e)*clamp((min(1.,.16+.62*lv)*1.10-h(i+17.))/.10,0.,1.)*min(1.,lv*6.);
 vec3 p=way(e),d=normalize(way(e+.02)-p),r=vec3(h(i+31.),h(i+37.),h(i+41.))*2.-1.;r*=.5+.5*h(i+43.);p+=r*vec3(.35,.30+.16*lv,.75)*(.55+.45*sin(e*9.+1.))+.05*sin(T*vec3(.9,1.1,.8)+i);
 float n=note(1.-e);lit_=n*(.35+.65*h(i+5.));d=normalize(d+vec3(0.,.14*sin(T*.7+i),.22*sin(T*.5+i*2.)));vec2 v=S[gl_VertexID%9];b=v;vec3 side_=normalize(cross(d,vec3(0.,1.,0.)));
 if(bird>.5){float k=abs(v.y)/.15,flap=sin(T*(5.+2.*h(i))+i*2.)*.55+.15;w=p+(d*(v.x*.55)+side_*(v.y*5.2)+vec3(0.,1.,0.)*k*flap*.62)*s*on;}
 else{float beat=sin(T*(6.5+3.*h(i))+i*5.+v.x*3.)*.12*smoothstep(.2,-.5,v.x);w=p+(d*v.x+vec3(0.,1.,0.)*v.y+side_*beat)*s*on;}
 gl_Position=show(V*(w-cam),F,asp);}`,
`in vec3 w;in vec2 b;in float lit_;out vec4 o;uniform vec3 cam;uniform float bird,own;${COMMON}${AIR}
void main(){if(bird>.5){o=vec4(mix(lit*.80+sunc*.18,top,.25),1.)*.85;return;}
 vec3 al=mix(vec3(.42,.46,.46),vec3(.88,.86,.78),smoothstep(.10,-.12,b.y)),c=al*day(w,normalize(vec3(0.,.55+b.y*2.,.6)),1.)*.90+mix(sunc,lit,.4)*lit_*.75;o=air(c,w,cam,1.);o.rgb+=own*vec3(.30,.62,.72)*(.10+1.1*lit_)*smoothstep(.5,-.1,length(b));}`];
/** Birds over the water. From below they are shades on the bright skin of the sea. */
const birds: [string, string] = [`${EYE}uniform float lv,size,high,many;out float f_;out vec2 b;
void main(){float i=float(gl_InstanceID),j=float(gl_VertexID/3),k=float(gl_VertexID%3),side_=j<2.?-1.:1.,g=T*(.085+.02*h(i))+i*.55+h(i+3.)*.7,R=6.+4.5*h(i+7.);bool out_=mod(j,2.)>.5;
 vec3 m=high>.5?vec3(1.5,cam.y+3.4,-19.):vec3(.5,UP+3.2,-15.),p=m+vec3(cos(g)*R,(high>.5?1.8:.8)*sin(g*1.7+i)+1.4*h(i+5.),sin(g)*R*.55);vec3 d=normalize(vec3(-sin(g),.12*cos(g*1.7+i),cos(g)*.55)),s=normalize(cross(d,vec3(0.,1.,0.)));
 // It beats a few times, then it glides.
 float work=smoothstep(-.2,.4,sin(T*.45+i*2.1)),beat=sin(T*(5.2+1.5*h(i))+i*3.)*.42*work+.16;
 float x=out_?(k<.5?.5:k<1.5?.5:1.):(k<.5?0.:k<1.5?0.:.5),y=out_?(k<.5?.13:k<1.5?-.15:-.22):(k<.5?.20:k<1.5?-.17:.0);if(!out_&&k>1.5)y=.0;
 float up=x<=.5?x*2.*beat*.42:beat*.42+(x-.5)*2.*beat*(-.10);vec3 w=p+(s*side_*x+d*y+vec3(0.,1.,0.)*up)*size*(.8+.4*h(i+11.));
 if(high<.5)w.xz+=.22*vec2(sin(w.z*2.1+T*1.7),sin(w.x*1.9-T*1.4));f_=clamp((lv*1.15-(i+.5)/many)/.18,0.,1.);b=vec2(x,y);gl_Position=f_<.01?vec4(0.,0.,2.,1.):show(V*(w-cam),F,asp);}`,
`in float f_;in vec2 b;out vec4 o;uniform float high;${COMMON}void main(){vec3 c=high>.5?lit*.88+sunc*.08:mix(shade,top,.22);o=vec4(c,1.)*f_*(high>.5?.92:.50);}`];
/** The great animal whose song comes from very far: a shade in the haze, hardly more. */
const shade_: [string, string] = [`${EYE}uniform vec3 mid;uniform vec2 span;uniform float turn_;out vec2 q;void main(){q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vec2 p=q*span;gl_Position=show(V*(mid+vec3(p.x*turn_,p.y,0.)-cam),F,asp);}`,
`in vec2 q;out vec4 o;uniform float A;${COMMON}
void main(){float x=q.x,t=T*.55,z=min(0.,x-.15),y=q.y*.36-(.085*z*z*sin(t+z*2.2)+.018*sin(t*.5));
 float body=x>0.?sqrt(max(0.,1.-pow(x/.92,2.6))):pow(max(0.,1.+x/.90),.62)*(1.-.10*x*x),up=.112*body,low=-.128*body*(1.+.35*smoothstep(-.1,.5,x)*smoothstep(1.,.5,x)),soft=.022;
 float a=smoothstep(up+soft,up-soft,y)*smoothstep(low-soft,low+soft,y)*smoothstep(-.93,-.88,x)*smoothstep(.95,.90,x);
 // Its flukes, seen from the side and a little from above, a long flipper, and the small fin on its back.
 vec2 k=vec2(x+.88,y);a=max(a,smoothstep(.030,-.012,abs(k.y+.10*k.x)-.030*smoothstep(-.13,.02,k.x)-.010)*smoothstep(-.125,-.095,k.x)*smoothstep(.10,.02,k.x));
 vec2 f=vec2(x-.36,y+.09);f=mat2(.80,.60,-.60,.80)*f;f.y+=f.x*f.x*.55;a=max(a,smoothstep(1.12,.82,length(f*vec2(4.4,26.)+vec2(.95,0.))));a=max(a,smoothstep(1.2,.6,length((vec2(x+.34,y-.090))*vec2(15.,26.)))*.9);
 o=vec4(mix(shade,hor,.42)*.62,1.)*a*A;}`];
/** Light far off, behind everything that stands: in the clouds, in the haze over the deep, over a warm spring in the floor. It has the shape of clouds, no edge and no middle. */
const far_: [string, string] = [`uniform vec4 box;uniform float asp,z_;out vec2 q;void main(){q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;gl_Position=vec4((box.x+q.x*box.z)/asp,box.y+q.y*box.w,z_,1);}`,
`in vec2 q;out vec4 o;uniform vec3 c;uniform float seed,rough;${COMMON}void main(){vec2 u=q*vec2(.115,.085)+seed;float n=nb(u+vec2(T*.0015,0.)).r*.62+nb(u*2.7+.3).r*.38,d=length(q),g=max(0.,1.-d*(1.+rough*.7*(.5-n)));g=g*g*(3.-2.*g);o=vec4(c*g*mix(1.,smoothstep(.16,.82,n)*1.5,rough),0);}`];

export const BODIES: Record<string, [string, string]> = { mote, fall, river, birds, whaleShade: shade_, farLight: far_ };

export interface Brush {
  gl: GL; paint: Record<string, Paint>; use(gl: GL, q: Paint, ...vals: Record<string, Value>[]): void; none: WebGLVertexArrayObject; com: Record<string, Value>;
  /** The eye, whether it is over the water; how many small ones this device can have; the height of the picture; metres to your animal. */
  cam: V3; high: boolean; crowd: number; tall: number; focus: number; asp: number;
  /** Your own height, and that of the floor below you; the fire of your lantern; the colours now. */
  y: number; floor: number; lamp: V3; P: Palette; night: number; time: number;
}
const by = (c: readonly number[], k: number): V3 => [c[0] * k, c[1] * k, c[2] * k];
/** Everything that is turned up, drawn into the picture among the things that stand there. */
export function paintWeather(w: Weather, o: Brush, /** The first ages: how much of a warm spring there is, and of first cells. */ early = 0): void {
  const { gl, paint, use, com, high, P, night, time } = o, deep = clamp((-9 - o.y) / 6), under = high ? 0 : 1, S = 4, dusk = .35 + .65 * night;
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.bindVertexArray(o.none);
  // What is small says how far off it is, so the lens treats it like everything else there; what is only light does not.
  const thing = (yes: boolean) => gl.depthMask(yes), light = () => gl.blendFunc(gl.ONE, gl.ONE), cover = () => gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA), foot = clamp((7.5 - (o.y - o.floor)) / 2.5) * under;
  const strip = (q: Paint, vals: Record<string, Value>, n: number) => { if (n < 1) return; use(gl, q, com, vals); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, S, Math.ceil(n)); };
  const motes = (kind: number, lv: number, many: number, size: number, tone: readonly number[], more: Record<string, Value> = {}) => { if (lv > FAINT) strip(paint.mote, { kind, lv: Math.min(1, lv), many, size, tone, late: tone, from: o.lamp, drift: ZERO, pace: 0, foot, top_: high ? 1e3 : 6.6, focus: o.focus, blur: .012, least: 1.5 / o.tall, ...more }, many * o.crowd); };
  const glow = (box: readonly number[], c: readonly number[], seed: number, rough: number) => { if (c[0] + c[1] + c[2] > .004) strip(paint.farLight, { box, c, seed, rough, z_: .99995 }, 1); };
  const v = w.v, rain = w.seen('rain'), wind = w.seen('wind'), pale: V3 = [.55 + .45 * P.lit[0], .62 + .38 * P.lit[1], .70 + .30 * P.lit[2]];

  thing(false);
  // ---- far off: thunder in the clouds, the hum of the deep, the song of one very large
  cover();
  const song = v.whaleSong; if (song > FAINT) { const go = time * .011, n = Math.floor(go), a = go - n, way = n % 2 ? 1 : -1; strip(paint.whaleShade, { mid: [way * mix(-15, 15, a), o.cam[1] + (high ? -3 : .9) + 1.2 * Math.sin(n * 2.4) + .5 * Math.sin(time * .1), -27], span: [6.4, 2.3], turn_: way, A: Math.min(.62, .30 + .20 * song) * Math.min(1, song * 3) * clamp(Math.min(a, 1 - a) * 9) }, 1); }
  const flock = Math.max(v.birds, 0), white_ = v.gulls; if (!deep) for (const [lv, many, size] of [[flock, 7, .62], [white_, 4, 1.25]] as const) if (lv > FAINT) { use(gl, paint.birds, com, { lv: Math.min(1, lv * .5 + .12), size, high: high ? 1 : 0, many }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 12, many); }
  light();
  if (w.flash > .003) { const f = w.flash * mix(.62, 1, night), c: V3 = [.50 * f, .56 * f, .74 * f]; glow([w.side * o.asp, high ? .06 : .72, 1.15 * o.asp + .25, high ? .42 : .46], c, w.side, 1); glow([w.side * o.asp * .7, high ? .10 : .80, .42, .20], by(c, .55), w.side + .4, 1); }
  if (v.deepHum > FAINT) { const b = .5 + .5 * Math.sin(time * .42), k = Math.min(1.1, v.deepHum * .62) * (.42 + .58 * b); glow([.10 * o.asp, mix(.02, .12, b), 1.5 * o.asp, .30 + .10 * b], [P.hor[0] * .30 * k + .010 * k, P.hor[1] * .34 * k + .030 * k, P.hor[2] * .40 * k + .062 * k], .2, .45); }
  if (early > FAINT) { glow([-.34 * o.asp, -.42, .95 * o.asp, .52], [.62 * early, .26 * early, .085 * early], .7, .55); glow([-.36 * o.asp, -.52, .42 * o.asp, .30], [.55 * early, .30 * early, .11 * early], 1.7, .35); }

  thing(true);
  // ---- the music: a tune that swims, and light in the beat
  if (v.melody > FAINT && !high) { cover(); use(gl, paint.river, com, { many: 230 * o.crowd, lv: v.melody, mid: o.y + 1.25, bird: 0, own: deep * .8 + .15 * night, tune: w.tune }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 9, Math.ceil(230 * o.crowd * Math.min(1, .22 + .70 * v.melody))); light(); }
  if (v.melody > FAINT && high) { cover(); use(gl, paint.river, com, { many: 60, lv: v.melody, mid: o.y + 2.6, bird: 1, own: 0, tune: w.tune }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 9, Math.ceil(60 * Math.min(1, .22 + .70 * v.melody))); light(); }
  motes(0, v.pulse * .46, 230, .013 + .004 * v.pulse, [.34, .80, .86], { late: [.86, .84, .56], pace: w.beat % 64 });

  // ---- what falls
  if (rain > FAINT) {
    if (high) strip(paint.fall, { lv: Math.min(1, .10 + rain * .52), least: 1.0 / o.tall, air_: 1, tone: by(pale, .62) }, 300 * o.crowd);
    else if (deep < 1) strip(paint.fall, { lv: Math.min(1, rain * .62), least: 1.0 / o.tall, air_: 0, tone: by(pale, .72 * (1 - deep)) }, 480 * o.crowd);
    // Down here no drop is seen: rain is light that sinks.
    motes(5, deep * rain * .60, 220, .016, by([.62, .82, 1], .80), { pace: .30 });
  }
  const blow = [-.62 * w.blown, -.78 * w.blown], cold = w.real.snow;
  if (cold > FAINT) motes(5, cold * (high ? .9 : .38), 240, high ? .026 : .012, by(pale, high ? .85 : .42), { pace: high ? .85 : .16, drift: blow });
  motes(5, v.softHush * .52, 230, .0085, by(pale, .52 * dusk + .18), { pace: .10 });
  // Deep down, and where no leaf shows it, the wind is a current that carries specks along.
  if (wind > FAINT && (deep > 0 || high)) motes(5, wind * .45 * Math.max(deep, high ? .8 : 0), 200, .010, by(pale, .55), { pace: .05, drift: [blow[0] * 1.6, blow[1] * 1.6] });

  // ---- what lives and glimmers
  motes(1, v.fire * .55, 46, .020, [1, .74, .34], { late: [.92, .24, .06] });
  motes(2, v.crickets * .50, 90, .024, by([.78, .96, .42], .55 + .45 * night));
  motes(3, v.reef * .50, 130, .015, by([.86, .96, 1], .72));
  if (!high) motes(4, v.stream * .54, 110, .030, by(pale, .80));
  motes(6, v.whaleClicks * .5 > FAINT ? 1 : 0, 27, .055, by([.42, .72, .92], Math.min(1, v.whaleClicks * .75)));
  motes(7, v.vinyl * .50, 90, .0065, by([1, .84, .56], .85), { late: [1, .95, .86] });
  if (early > FAINT) { motes(8, early, 26, .055, [.34, .62, .50], { late: [.72, .58, .34] }); motes(4, early * .8, 110, .024, [.62, .50, .36]); }
  gl.disable(gl.DEPTH_TEST);
}
const ZERO = [0, 0] as const;
