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
float dot_(float a,float at_){float x=(a-at_)/.038;return exp(-x*x);}
void main(){float i=float(gl_InstanceID),u=h(i+.13),v=h(i+4.7),o_=h(i+9.1),s=size*(.55+.9*o_*o_),b=1.,e=1.,f=1.;what=0.;vec3 w=vec3(0.),t_=tone;
 if(kind<.5){ // plankton that lights up in the beat, some on every one, some on every other, some in between
  vec4 p=pod(vec2(u,v),10.,4.6,e);w=vec3(p.x,tier(o_,7.,cam.y-.8,f),p.y);w.xy+=.10*vec2(sin(T*.4+i),cos(T*.33+i*2.));float g=floor(h(i+2.)*3.),a=fract(pace*(g>1.5?.5:1.)+(g>.5&&g<1.5?.5:0.)+.04*h(i+3.));b=.05+exp(-a*3.6)*smoothstep(0.,.07,a)*1.15;t_=mix(tone,late,h(i+6.));}
 else if(kind<1.5){ // embers: out of the fire, up and back with the stream
  float a=fract(T*(.20+.12*u)+v),k=a*(.4+a*.6);w=from+vec3((u-.5)*.20+.42*sin(a*5.+i*1.7)*a+.16*sin(a*13.+i)*a,.02+1.75*k*(.6+.7*o_),2.0*a*a*(.5+v));b=pow(1.-a,1.3)*smoothstep(0.,.05,a)*(.62+.38*sin(T*(6.+5.*u)+i*3.));t_=mix(tone,late,smoothstep(.05,.7,a));s*=1.-.45*a;}
 else if(kind<2.5){ // night: lights between the plants that call in threes, one here, one there
  vec4 p=pod(vec2(u,v),10.,4.8,e);float y=tier(o_,4.,cam.y-1.6,f);w=vec3(p.x,mix(y,land(p.zw)+.25+1.5*o_,foot),p.y);f=mix(f,1.,foot);w.x+=.08*sin(T*.5+i);float a=fract(T*(.17+.10*h(i+3.))+h(i+8.));b=dot_(a,.10)+dot_(a,.21)+dot_(a,.32)+.14;}
 else if(kind<3.5){ // the reef crackles: a glint here, then one there, each only once
  float a=T*(.45+.5*h(i+3.))+h(i+8.)*7.,n=floor(a);a-=n;vec2 d=vec2(h(i+n*.371+.2),h(i+n*.713+5.));vec4 p=pod(d,10.,4.8,e);float o=h(i+n*.17);w=vec3(p.x,mix(tier(o,4.,cam.y-1.4,f),land(p.zw)+.06+.9*o*o,foot),p.y);f=mix(f,1.,foot);b=exp(-a*3.4)*smoothstep(0.,.05,a);}
 else if(kind<4.5){ // a stream: strings of bubbles out of the floor
  float j=floor(u*4.);vec4 p=pod(vec2(h(j*11.3+.4),h(j*7.7+2.)),10.,5.4,e);float a=fract(T*(.095+.012*v)+o_),lo=mix(cam.y-3.4,land(p.zw),foot),y=lo+a*min(6.5,top_-lo);w=vec3(p.x+(.03+.22*a)*sin(a*21.+j+i*.6)+.10*(v-.5),y,p.y+(.03+.18*a)*cos(a*17.+i)+.10*(o_-.5));s*=.45+1.1*a;b=smoothstep(0.,.04,a)*smoothstep(1.,.93,a);what=1.;}
 else if(kind<5.5){ // falling: snow, or light that sinks like snow
  vec4 p=pod(vec2(u,v)+drift/10.,10.,4.6,e);w=vec3(p.x+.16*sin(T*.7*(.5+v)+i),tier(o_-T*pace*(.6+.8*h(i+3.))/8.,8.,cam.y-.2,f),p.y+.12*cos(T*.6+i*1.7));b=.45+.55*h(i+6.);}
 else if(kind<6.5){ // a whale feels its way: a row of soft lights that runs off into the dark
  float j=floor(i/9.),k=i-j*9.,a=T*(.105+.02*h(j))+j*.37,n=floor(a);a-=n;float side_=h(j+n*.31)<.5?-1.:1.,y=h(j+n*.7);w=vec3(side_*(3.2-.62*k)*1.25,cam.y-.9+1.7*y+.10*sin(k*.9+n),-9.-5.*h(j+n)-.55*k);float x=a-.08-.055*k;b=x<0.?exp(-x*x*9000.):exp(-x*11.);s*=1.-.05*k;}
 else if(kind<7.5){ // the dust of an old record: warm specks close by, and one of them ticks
  vec4 p=pod(vec2(u,v),5.,2.6,e);w=vec3(p.x+.05*sin(T*.3+i),tier(o_+T*.004,4.,cam.y-.5,f),p.y);float a=fract(T*(.23+.2*h(i+3.))+h(i+8.));b=.22+1.1*exp(-a*13.)*smoothstep(0.,.02,a);t_=mix(tone,late,v);}
 else{ // the first cells, and now and then one becomes two
  float j=floor(i*.5),r=i-j*2.;vec4 p=pod(vec2(h(j+.13),h(j+4.7)),5.,2.8,e);float a=fract(T*(.045+.02*h(j+3.))+h(j+8.)),g=smoothstep(.45,.80,a)*smoothstep(1.,.97,a),z=h(j+6.)*6.28+T*.05;w=vec3(p.x+.09*sin(T*.25+j),tier(h(j+9.1),4.6,cam.y-.8,f),p.y);w.xy+=vec2(cos(z),sin(z))*(r*2.-1.)*g*.055;s=size*(.6+.8*h(j+2.));b=.5+.5*smoothstep(0.,.03,a);b*=r>.5?smoothstep(.40,.52,a)*smoothstep(1.,.97,a):1.;t_=mix(tone,late,h(j+1.));what=2.;}
 float on=clamp((lv*1.10-h(i+17.))/.10,0.,1.);vec3 a=V*(w-cam);float d=max(.25,-a.z),r=max(least,s*F/d),R=r+blur*abs(1./d-1./focus);b*=min(1.,r*r/(R*R)*1.6)*smoothstep(.35,1.0,d)*e*f*on;
 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;c=t_*b;gl_Position=b<.004||-a.z<.25?vec4(0.,0.,2.,1.):show(a+vec3(q*R*d/F,0.),F,asp);}`,
`in vec2 q;in vec3 c;in float what;out vec4 o;void main(){float d=length(q);if(d>1.)discard;float s=1.-d;s*=s*(3.-2.*s);
 if(what>1.5){float n=length(q-vec2(.18,-.12));s=.30*smoothstep(1.,.70,d)+.34*smoothstep(.60,.86,d)*smoothstep(1.,.86,d)+.80*exp(-n*n*11.);}
 else if(what>.5){float r=smoothstep(.66,.95,d)*smoothstep(1.,.92,d);s=.10+.60*r*(.6+.4*q.y)+.9*smoothstep(.22,0.,length(q-vec2(-.34,.42)));s*=smoothstep(1.,.94,d);}
 if(s<.10)discard;o=vec4(c*s,0);}`];
/** Lines that fall: rain in the air, and under the skin of the sea the thin silver thread every drop pulls after it. */
const fall: [string, string] = [`${EYE}uniform float lv,least,air_;uniform vec3 tone;out vec2 q;out vec3 c;
void main(){float i=float(gl_InstanceID),u=h(i+.13),v=h(i+4.7),e,f=1.,b;vec3 a,z;
 if(air_>.5){vec4 p=pod(vec2(u,v),12.5,5.4,e);float y=tier(h(i+9.1)-T*(7.5+2.*u)/11.,11.,cam.y,f),l=.42+.30*v;vec2 lean=inward(vec2(.62,.78))*wx.y*.34;a=vec3(p.x,y,p.y);z=a+vec3(-lean.x,1.,-lean.y).xyz*l;b=.55*step(UP,y);}
 else{float t=T*(.55+.35*u)+h(i+8.)*9.,n=floor(t);t-=n;vec4 p=pod(vec2(h(i+n*.37),h(i+n*.71+3.)),12.5,6.4,e);float l=(.45+.95*v)*(1.-exp(-t*6.)),up=smoothstep(.10,.80,t)*l*.85;a=vec3(p.x,UP-l,p.y);z=vec3(p.x+.02,UP-up,p.y);b=(1.-t)*(1.-t)*smoothstep(0.,.03,t);}
 float on=clamp((lv*1.10-h(i+17.))/.10,0.,1.);vec3 A=V*(a-cam),B=V*(z-cam);float d=max(.3,-A.z);vec2 P=A.xy/d,Q=B.xy/max(.3,-B.z),k=Q-P;float l=length(k);k=l>1e-5?k/l:vec2(0.,1.);
 float w=max(least,(air_>.5?.0080:.0075)*F/d)/F;q=vec2(float(gl_VertexID&1)*2.-1.,float(gl_VertexID>>1));vec2 s=mix(P,Q,q.y)+vec2(k.y,-k.x)*q.x*w;b*=e*f*on*min(1.,.0085*F/d/least+.35)*(1.-smoothstep(9.,15.,d));c=tone*b;gl_Position=b<.004||min(-A.z,-B.z)<.35?vec4(0.,0.,2.,1.):show(vec3(s*d,-d),F,asp);}`,
`in vec2 q;in vec3 c;out vec4 o;uniform float air_;void main(){float y=air_>.5?q.y*(1.-q.y)*4.:smoothstep(0.,.12,q.y)*(.35+.65*q.y*q.y),a=(1.-q.x*q.x)*y;if(a<.03)discard;o=vec4(c*a,0);}`];
/** The melody: a river of small fish that rises and falls with the tune, and each note runs through it as a glint. In the deep they carry their own light, in the air they are birds of passage. */
const river: [string, string] = [`${EYE}uniform float many,lv,mid,bird,own;uniform vec4 tune[4];out vec3 w;out vec2 b;out float lit_;
const vec2 S[9]=vec2[9](vec2(.5,0.),vec2(.06,.15),vec2(.06,-.15),vec2(.06,.15),vec2(-.34,0.),vec2(.06,-.15),vec2(-.27,0.),vec2(-.5,.13),vec2(-.5,-.13));
float note(float x){float k=clamp(x,0.,1.)*15.,j=floor(k);int a=int(j),c=min(15,a+1);return mix(tune[a>>2][a&3],tune[c>>2][c&3],k-j);}
vec3 way(float u){float n=note(1.-u);return vec3((u-.5)*13.,mid+.50*sin(u*7.5+T*.21)+.26*sin(u*13.-T*.16)+(n-.25)*1.0,-4.6+1.6*sin(u*5.-T*.13));}
void main(){float i=float(gl_InstanceID),e=fract((i+h(i))/many+T*.011),s=(.17+.09*h(i+11.))*(.80+.30*lv);float on=smoothstep(0.,.12,e)*smoothstep(1.,.88,e)*clamp((min(1.,.16+.62*lv)*1.10-h(i+17.))/.10,0.,1.)*min(1.,lv*6.);
 vec3 p=way(e),d=normalize(way(e+.02)-p),r=vec3(h(i+31.),h(i+37.),h(i+41.))*2.-1.;r*=.52+.56*h(i+43.);p+=r*vec3(.49,.48+.16*lv,1.1)*(.55+.45*sin(e*9.+1.))+.05*sin(T*vec3(.9,1.1,.8)+i);
 float n=note(1.-e);lit_=n*(.35+.65*h(i+5.));d=normalize(d+vec3(0.,.14*sin(T*.7+i),.22*sin(T*.5+i*2.)));vec2 v=S[gl_VertexID%9];b=v;vec3 side_=normalize(cross(d,vec3(0.,1.,0.)));
 if(bird>.5){bool tail=gl_VertexID%9>5;float k=tail?0.:abs(v.y)/.15,flap=sin(T*(5.+2.*h(i))+i*2.)*.45+.20;w=p+(d*(v.x*(tail?.75:1.)-k*.16)+side_*(tail?v.y*.8:v.y*6.4)+vec3(0.,1.,0.)*k*flap*.60)*s*on*.85;}
 else{
  // Two oval sections, tapered peduncle and two flexible caudal lobes.
  // The dorsal line runs continuously from snout to tail stock.
  int face=gl_VertexID/3,corner=gl_VertexID%3;
  int layer=face/6;
  float a=float(face%6)*1.04719755;
  vec2 r=vec2(cos(a),sin(a)),u=vec2(cos(a+1.04719755),sin(a+1.04719755));
  vec3 chest=vec3(.235,r*vec2(.109,.061)),next=vec3(.235,u*vec2(.109,.061));
  vec3 waist=vec3(-.05,r*vec2(.101,.049)),last=vec3(-.05,u*vec2(.101,.049));
  vec3 stock=vec3(-.35,.006,0.);
  vec3 fishPt=corner==0?vec3(.50,.014,0.):(corner==1?chest:next);
  if(layer==1)fishPt=corner==0?chest:corner==1?waist:next;
  if(layer==2)fishPt=corner==0?waist:corner==1?last:next;
  if(layer==3)fishPt=corner==0?waist:corner==1?stock:last;
  if(layer>=4)fishPt=corner==0?vec3(-.30,0.,0.):corner==1?vec3(-.52,face==24?.14:-.115,0.):vec3(-.43,0.,.015);
  fishPt.y*=.84+.33*h(i+21.);
  float beat=sin(T*(6.5+3.*h(i))+i*5.+fishPt.x*3.-abs(fishPt.y))*.12*(1.-smoothstep(-.5,.2,fishPt.x));
  b=fishPt.xy;w=p+(d*fishPt.x+normalize(cross(side_,d))*fishPt.y+side_*(fishPt.z+beat))*s*on;
 }
 gl_Position=show(V*(w-cam),F,asp);}`,
`in vec3 w;in vec2 b;in float lit_;out vec4 o;uniform vec3 cam;uniform float bird,own;${COMMON}${AIR}
void main(){if(own>1.5){o=vec4(mix(vec3(.30,.70,.62),vec3(.85,.62,.34),lit_)*(.16+1.2*lit_)*smoothstep(.5,-.1,length(b)),0.);return;}if(bird>.5){o=vec4(mix(shade,lit,.35),1.)*.80;return;}
 float stripe=exp(-850.*b.y*b.y),back=smoothstep(-.05,.065,b.y);
 vec3 al=mix(vec3(.88,.87,.76),vec3(.20,.33,.37),back);
 float iris=1.-smoothstep(.011,.031,length(b-vec2(.34,.03)));
 al=mix(al+stripe*vec3(.16,.19,.20),vec3(.055,.09,.10),iris);
 vec3 c=al*day(w,normalize(vec3(.05,.08+b.y*7.,.65)),1.)*.94+mix(sunc,lit,.4)*lit_*(.33+.48*stripe);o=air(c,w,cam,1.);o.rgb+=own*vec3(.30,.62,.72)*(.10+1.1*lit_)*smoothstep(.5,-.1,length(b));}`];
/** Birds over the water. From below they are shades on the bright skin of the sea. */
const birds: [string, string] = [`${EYE}uniform float lv,size,high,many;out float f_;out vec2 b;
void main(){float i=float(gl_InstanceID),j=float(gl_VertexID/3),k=float(gl_VertexID%3),side_=j<2.?-1.:1.,g=T*(.085+.02*h(i))+i*.55+h(i+3.)*.7,R=(high>.5?6.:3.4)+4.*h(i+7.);bool out_=mod(j,2.)>.5;
 vec3 m=high>.5?vec3(.5,cam.y+2.2,-11.):vec3(.3,UP+2.6,-9.5),p=m+vec3(cos(g)*R*.62,(high>.5?1.8:.8)*sin(g*1.7+i)+1.4*h(i+5.),sin(g)*R*.62);vec3 d=normalize(vec3(-sin(g),.12*cos(g*1.7+i),cos(g)*.9)),s=normalize(cross(d,vec3(0.,1.,0.)));
 // It beats a few times, then it glides.
 float work=smoothstep(-.2,.4,sin(T*.45+i*2.1)),beat=sin(T*(5.2+1.5*h(i))+i*3.)*.42*work+.16;
 float x=out_?(k<.5?.5:k<1.5?.5:1.):(k<.5?0.:k<1.5?0.:.5),y=out_?(k<.5?.13:k<1.5?-.15:-.22):(k<.5?.20:k<1.5?-.17:.0);if(!out_&&k>1.5)y=.0;
 float up=x<=.5?x*2.*beat*.42:beat*.42+(x-.5)*2.*beat*(-.10);vec3 w=p+(s*side_*x+d*y+vec3(0.,1.,0.)*up)*size*(.8+.4*h(i+11.));
 if(high<.5)w.xz+=.22*vec2(sin(w.z*2.1+T*1.7),sin(w.x*1.9-T*1.4));f_=clamp((lv*1.15-(i+.5)/many)/.18,0.,1.);b=vec2(x,y);gl_Position=f_<.01?vec4(0.,0.,2.,1.):show(V*(w-cam),F,asp);}`,
`in float f_;in vec2 b;out vec4 o;uniform float high,dark;${COMMON}void main(){vec3 c=mix(high>.5?mix(shade,lit,.40):mix(shade,top,.22),lit*.9+top*.5,smoothstep(.08,.28,dark));o=vec4(c,1.)*f_*(high>.5?.92:.62);}`];
/** The great animal whose song comes from very far: a shade in the haze, hardly more. */
const shade_: [string, string] = [`${EYE}uniform vec3 mid;uniform vec2 span;uniform float turn_;out vec2 q;void main(){q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vec2 p=q*span;gl_Position=show(V*(mid+vec3(p.x*turn_,p.y,0.)-cam),F,asp);}`,
`in vec2 q;out vec4 o;uniform float A;${COMMON}
void main(){float t=T*.55,x=q.x*1.04,z=min(0.,x-.10),y=q.y*.374-(.10*z*z*sin(t+z*2.2)+.018*sin(t*.5)),u=clamp((x+.92)/1.86,0.,1.),f=pow(u,.92)*pow(1.-u,.42),soft=.020;
 float up=.25*f+.012*(1.-u),low=-.29*f*(.80+.35*smoothstep(.45,.85,u))-.010*(1.-u),a=smoothstep(up+soft,up-soft,y)*smoothstep(low-soft,low+soft,y)*smoothstep(-.96,-.88,x)*smoothstep(.96,.93,x);
 // Its flukes swept back, a long flipper, and the small fin on its back.
 float k=abs(y)/.150,w=.050*sqrt(max(0.,1.-k));a=max(a,smoothstep(w+soft,w-soft*.5,abs(x+.90+.62*abs(y)))*step(k,1.));
 vec2 p=vec2(x-.44,y+.10),d=vec2(-.30,-.21);float h=clamp(dot(p,d)/dot(d,d),0.,1.);p-=d*h;a=max(a,smoothstep(1.,.45,length(p)/(.046*(1.-.72*h))));
 a=max(a,smoothstep(.030,.004,y-up)*smoothstep(.07,.0,abs(x+.26+(y-up)*1.2)));
 // It comes out of the haze and goes into it again: its belly and its tail are already half gone.
 a*=(.55+.45*smoothstep(-.9,.3,x))*(.72+.28*smoothstep(-.10,.10,y));
 o=vec4(mix(shade,hor,.55)*.72,1.)*a*A;}`];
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
export function paintWeather(w: Weather, o: Brush, /** The first ages: how much of a warm spring there is, and of first cells. */ early = 0, /** Whether there are fish yet. */ fish = true): void {
  const { gl, paint, use, com, high, P, night, time } = o, deep = clamp((-9 - o.y) / 6), under = high ? 0 : 1, S = 4, dusk = .35 + .65 * night;
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.bindVertexArray(o.none);
  // What is small says how far off it is, so the lens treats it like everything else there; what is only light does not.
  const thing = (yes: boolean) => gl.depthMask(yes), light = () => gl.blendFunc(gl.ONE, gl.ONE), cover = () => gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA), foot = clamp((7.5 - (o.y - o.floor)) / 2.5) * under;
  const strip = (q: Paint, vals: Record<string, Value>, n: number) => { if (n < 1) return; use(gl, q, com, vals); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, S, Math.ceil(n)); };
  const motes = (kind: number, lv: number, many: number, size: number, tone: readonly number[], more: Record<string, Value> = {}) => { if (lv > FAINT) strip(paint.mote, { kind, lv: Math.min(1, lv), many, size, tone, late: tone, from: o.lamp, drift: ZERO, pace: 0, foot, top_: high ? 1e3 : 6.6, focus: o.focus, blur: .012, least: 1.5 / o.tall, ...more }, many * o.crowd); };
  const glow = (box: readonly number[], c: readonly number[], seed: number, rough: number, z_ = .99995) => { if (c[0] + c[1] + c[2] > .004) strip(paint.farLight, { box, c, seed, rough, z_ }, 1); };
  const v = w.v, rain = w.seen('rain'), wind = w.seen('wind'), pale: V3 = [.55 + .45 * P.lit[0], .62 + .38 * P.lit[1], .70 + .30 * P.lit[2]];

  thing(false);
  // ---- far off: thunder in the clouds, the hum of the deep, the song of one very large
  cover();
  const song = v.whaleSong; if (song > FAINT) { const go = time * .011, n = Math.floor(go), a = go - n, way = n % 2 ? 1 : -1; strip(paint.whaleShade, { mid: [way * mix(-15, 15, a), o.cam[1] + (high ? -.4 : .9) + 1.2 * Math.sin(n * 2.4) + .5 * Math.sin(time * .1), -27], span: [6.8, 2.45], turn_: way, A: Math.min(.50, .24 + .14 * song) * Math.min(1, song * 3) * clamp(Math.min(a, 1 - a) * 9) }, 1); }
  const flock = Math.max(v.birds, 0), white_ = v.gulls; if (!deep) for (const [lv, many, size] of [[flock, 7, .80], [white_, 4, 1.55]] as const) if (lv > FAINT) { use(gl, paint.birds, com, { lv: Math.min(1, lv * .5 + .12), size, high: high ? 1 : 0, dark: night, many }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 12, many); }
  light();
  if (w.flash > .003) { const f = w.flash * mix(.62, 1, night), c: V3 = [.50 * f, .56 * f, .74 * f]; glow([w.side * o.asp, high ? .06 : .72, 1.15 * o.asp + .25, high ? .42 : .46], c, w.side, 1); glow([w.side * o.asp * .7, high ? .10 : .80, .42, .20], by(c, .55), w.side + .4, 1); }
  if (v.deepHum > FAINT) { const b = .5 + .5 * Math.sin(time * .42), k = Math.min(1.1, v.deepHum * .62) * (.42 + .58 * b); glow([.10 * o.asp, mix(.02, .12, b), 1.7 * o.asp, .52 + .14 * b], [P.hor[0] * .16 * k + .014 * k, P.hor[1] * .18 * k + .026 * k, P.hor[2] * .16 * k + .042 * k], .2, .30); }
  // A warm spring far off: its light lies low along the floor, and before anything swims the tune is heard in it.
  if (early > FAINT) { const b = .74 + .12 * Math.sin(time * .7) + .5 * w.tune[1] * Math.min(1, v.melody); glow([-.24 * o.asp, -.02, 1.5 * o.asp, .32], [.24 * early * b, .098 * early * b, .034 * early], .7, 1, .988); glow([-.36 * o.asp, -.05, .60 * o.asp, .17], [.30 * early * b, .145 * early * b, .05 * early], 1.7, .8, .988); }

  thing(true);
  // ---- the music: a tune that swims, and light in the beat
  const tune_ = v.melody * (1 - early); if (tune_ > FAINT && !high) { cover(); use(gl, paint.river, com, { many: 230 * o.crowd, lv: tune_, mid: o.y + 1.25, bird: 0, own: fish ? deep * .8 + .32 * night * (1 - deep) : 2, tune: w.tune }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 78, Math.ceil(230 * o.crowd * Math.min(1, .22 + .70 * tune_))); light(); }
  if (v.melody > FAINT && high) { cover(); use(gl, paint.river, com, { many: 60, lv: v.melody, mid: o.y + 2.6, bird: 1, own: 0, tune: w.tune }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 9, Math.ceil(60 * Math.min(1, .22 + .70 * v.melody))); light(); }
  motes(0, v.rhythm * .46, 320, .030 + .008 * v.rhythm, [.50, 1.15, 1.2], { late: [1.25, 1.2, .8], pace: w.beat % 64 });

  // ---- what falls. Down in the deep no drop is seen: there rain is light that sinks.
  if (rain > FAINT) motes(5, deep * rain * .60, 300, .028, by([.62, .82, 1], 1.1), { pace: .30 });
  const blow = [-.62 * w.blown, -.78 * w.blown], cold = w.real.snow;
  if (cold > FAINT) motes(5, cold * (high ? .9 : .38), 340, high ? .034 : .022, by(pale, high ? .95 : .60), { pace: high ? .85 : .16, drift: blow });
  motes(5, v.softHush * .52, 340, .020, by(pale, .55 * dusk + .30), { pace: .10 });
  // Deep down, and where no leaf shows it, the wind is a current that carries specks along.
  if (wind > FAINT && (deep > 0 || high)) motes(5, wind * .45 * Math.max(deep, high ? .8 : 0), 300, .018, by(pale, .70), { pace: .05, drift: [blow[0] * 1.6, blow[1] * 1.6] });

  // ---- what lives and glimmers
  motes(1, v.fire * .55, 70, .034, [1.5, 1.1, .5], { late: [.92, .24, .06] });
  motes(2, v.crickets * .60, 420, .058, by([1.25, 1.5, .62], .7 + .3 * night));
  // No bird comes down here. What calls in the deep are small lights in the open water, three and then a pause.
  motes(2, deep * Math.max(v.birds, v.gulls) * .55, 300, .046, [.62, 1.05, 1.35], { foot: 0 });
  motes(3, v.reef * .60, 460, .052, by([1.2, 1.35, 1.4], 1.25));
  if (!high) motes(4, v.stream * .54, 260, .050, by(pale, 1.3));
  motes(6, v.whaleClicks * .5 > FAINT ? 1 : 0, 27, .12, by([.60, 1.05, 1.3], Math.min(1, v.whaleClicks * .75)));
  motes(7, v.vinyl * .60, 240, .018, by([1.4, 1.15, .75], 1.3), { late: [1, .95, .86] });
  if (early > FAINT) { motes(8, early, 34, .062, [.26, .52, .44], { late: [.66, .50, .28] }); motes(4, early * .8, 190, .030, [.95, .74, .50]); }
  gl.disable(gl.DEPTH_TEST);
}
const ZERO = [0, 0] as const;
/** The rain itself. Its lines are finer than the lens could draw, so they are laid over its picture. */
export function paintRain(w: Weather, o: Brush): void {
  const { gl, paint, com, high } = o, rain = w.seen('rain'), deep = high ? 0 : clamp((-3 - o.y) / 8); if (rain < FAINT || deep >= 1) return;
  const n = Math.ceil((high ? 420 : 480) * o.crowd), k = high ? .55 : (.62 + .35 * o.night) * (1 - deep);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(o.none);
  o.use(gl, paint.fall, com, { lv: Math.min(1, high ? .10 + rain * .52 : rain * .62), least: 1.1 / o.tall, air_: high ? 1 : 0, tone: [(.55 + .45 * o.P.lit[0]) * k, (.62 + .38 * o.P.lit[1]) * k, (.70 + .30 * o.P.lit[2]) * k] }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
}
