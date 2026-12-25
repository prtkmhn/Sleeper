import { TIDE_GLSL } from '../tide';
import { floorShaders, propShader } from './earth';
import { LENS_SHADERS } from './lens';
import { SPRAY } from './spray';
import { BEND, COMMON, FULL, type Realm } from './realm';

// What every part of the world shares: the animals in their painted skins, you, the words of light, the water of the pages.

/** The body beats like the animal: the tail through its length, up and down or from side to side, the fins from where they begin. w: where it is in its stroke. */
const SWIM = `vec3 swim(vec3 p,vec4 k,float w,float side){float t=clamp(.35-p.x,0.,1.),z=max(0.,abs(p.z)-k.w),b=k.x*t*t*sin(w-t*2.6)+k.x*.05*sin(w);
 p.y+=b*(1.-side);p.z+=b*side;p.y+=k.y*z*sin(w*.9-z*2.4+.6)+z*k.y*.12;return p;}`;
const QUAD = `uniform vec4 box;uniform float asp,roll;out vec2 q;void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1);q=c;vec2 d=(c*2.-1.)*box.zw;float a=cos(roll),b=sin(roll);
 d=vec2(a*d.x-b*d.y,b*d.x+a*d.y);gl_Position=vec4((box.x+d.x)/asp,box.y+d.y,0,1);}`;

const BODY_VS = `layout(location=0) in vec3 P;layout(location=1) in vec3 Q;layout(location=2) in vec2 U;layout(location=3) in vec3 X;${SWIM}
uniform mat3 M,V;uniform vec3 C,cam;uniform float S,asp,ph,F,side;uniform vec4 K;out vec3 n,q,w,sx;out vec2 su;out mat3 ax;
void main(){q=P;vec3 a=swim(P,K,ph,side);float z=P.z<0.?-.01:.01;vec3 u=swim(P+vec3(0,0,z),K,ph,side),nn=Q;nn.z-=nn.y*(u.y-a.y)/z*.8;
 w=M*(a*S)+C;n=M*nn;su=U;sx=X;ax=M;vec3 v=V*(w-cam);gl_Position=vec4(v.x*F/asp,v.y*F,-v.z*1.002-.2002,-v.z);}`;
/** Many small ones: each goes its own slow round through the box, and turns where it goes. `away`: they burst apart.
 * `one`: how much they fly as one flock. Then a turn runs through them from first to last, and they lean into it. */
const SHOAL_VS = `uniform vec3 wind;${BEND}layout(location=0) in vec3 P;layout(location=1) in vec3 Q;layout(location=2) in vec2 U;layout(location=3) in vec3 X;${SWIM}
uniform mat3 V;uniform vec3 C,cam,box;uniform float S,asp,ph,F,side,speed,away,near,one;uniform vec4 K;out vec3 n,q,w,sx;out vec2 su;out mat3 ax;
float h(float x){return fract(sin(x*127.1)*43758.5453);}
vec3 lead(float t){return vec3(sin(t*1.3)+.55*sin(t*2.3+1.),.5*sin(t*1.6+2.),.5*sin(t*.9));}
// One school, not a cloud of flies: everyone keeps its place, and a turn runs through them from the first to the last.
vec3 way(float i,float t){float a=h(i)*6.283,b=h(i+31.)*2.-1.,r=pow(h(i+7.),.4),s=sqrt(1.-b*b);vec3 p=vec3(cos(a)*s,b,sin(a)*s)*r;
 vec3 c=p*(.92+.10*sin(t*1.2+i))+lead(t-p.z*.55-p.x*.2)*vec3(.55,.5,.35)+.05*vec3(sin(t*4.1+i*2.),sin(t*3.3+i*5.),sin(t*2.9+i*3.));
 return c*box*(1.+away*2.4-near*.35)+vec3(0.,away*.5*(h(i+5.)-.3),-away*1.6);}
void main(){float i=float(gl_InstanceID),t=ph*speed;vec3 c=way(i,t),d=way(i,t+.06)-c,e=way(i,t+.12)-c-2.*d;d.y*=.6;d=normalize(d+vec3(0.,0.,-.075*(1.-.6*min(1.,away))));vec3 s=normalize(cross(d,vec3(0,1,0))),u=normalize(cross(s,d)+s*clamp(dot(e,s)*160.,-1.1,1.1)*(.35+.65*one));s=cross(d,u);ax=mat3(d,u,s);
 q=P;vec3 a=swim(P,K,(ph*(1.+away)+i*1.7)*K.z,side);w=bend(ax*(a*S*(.8+.45*h(i+21.)))+C+c);n=ax*Q;su=U;sx=X;vec3 v=V*(w-cam);gl_Position=vec4(v.x*F/asp,v.y*F,-v.z*1.002-.2002,-v.z);}`;
/** `lift`: how brightly each quarter of the body glows, head to tail. `lamps`: how strongly its own lights burn, in the deep: they breathe, and wake where the ring of a touch passes. */
const body = (air: string) => `in vec3 n,q,w,sx;in vec2 su;in mat3 ax;out vec4 o;uniform vec3 cam,look3,iris;uniform vec4 lift,eye;uniform float A,lamps;uniform sampler2D skin,bump;${COMMON}
${air}
void main(){float part=floor(su.y+.001);if(part==35.)discard;vec3 g=normalize(n),e=normalize(cam-w),al;float ao=1.,wet=0.,thin=0.;
 if(part==24.){vec3 d=normalize(q-vec3(eye.xy,eye.z*sign(q.z))),l=normalize(look3*vec3(1.,1.,sign(q.z)));float r=acos(clamp(dot(d,l),-1.,1.));al=mix(vec3(.02),sqrt(iris),smoothstep(.45,.56,r));wet=1.;}
<<<<<<< HEAD
 else if(part>3.5)al=part==32.?vec3(.55,.53,.49):part==27.?vec3(.22,.16,.13):part==28.?vec3(.15,.17,.20):part==21.?vec3(.74,.71,.64):part==29.?vec3(.045,.080,.050):vec3(.14,.13,.12);
 else{vec4 a=texture(skin,sx.xy),b=texture(bump,sx.xy);al=a.rgb;ao=b.a;vec3 d=(b.rgb-.5)/.42;d.z*=sx.z;g=normalize(g+ax*d);}
=======
 else if(part>3.5)al=part==32.?vec3(.55,.53,.49):part==27.?vec3(.22,.16,.13):part==28.?vec3(.15,.17,.20):part==21.?vec3(.74,.71,.64):vec3(.14,.13,.12);
 else{vec4 a=texture(skin,sx.xy),b=texture(bump,sx.xy);al=a.rgb*(.70+.46*a.rgb);ao=b.a;thin=1.-a.a;vec3 d=(b.rgb-.5)/.42;d.z*=sx.z;g=normalize(g+ax*d);}
>>>>>>> e53cc1c
 vec3 c=al*day(w,g,ao);
 float fr=pow(1.-max(0.,dot(g,e)),3.2);c+=mix(hor,sunc,.6)*fr*(.35+.65*max(0.,dot(-e,sun)))*.8;vec3 hv=normalize(e+sun);float s_=max(0.,dot(g,hv));c+=sunc*pow(s_,26.)*(.12+wet);
 // Wet skin has a broad soft sheen that follows every fold, and light comes through the thin edge of a fin.
 c+=mix(top,mix(hor,sunc,.5),.7)*pow(s_,7.)*.13*(.3+.7*ao)*(1.-wet);c+=al*mix(sunc,lit,.5)*thin*2.2*max(0.,.3-dot(g,sun));
 vec3 L=lamp-w;float l2=dot(L,L);c+=al*vec3(1.,.60,.24)*(1.1+3.6*night)*max(0.,dot(g,normalize(L))*.7+.3)/(1.+l2*7.)*1.4;
 vec4 d4=(vec4(.36,.10,-.16,-.42)-q.x)/.17,near=exp(-d4*d4)*lift;float hot=near.x+near.y+near.z+near.w;
 vec3 tint=(near.x*vec3(1.,.50,.24)+near.y*vec3(1.,.70,.38)+near.z*vec3(1.,.88,.66)+near.w*vec3(.80,.92,1.))/max(hot,.001);c+=tint*hot*(.05+.16*al+fr*.85);
 if(lamps>0.){float b=part==4.?1.:part<20.?smoothstep(.10,.40,al.b*al.b-1.4*al.r*al.r):0.;float R=length(w.xz-song.xy),k=(R-song.z)/(.6+song.z*.14);c+=b*mix(al,vec3(.5,.9,1.),.5)*lamps*(.42+.24*sin(T*.55+w.x*1.9)+1.2*hot+.6*snd.z+1.3*exp(-k*k)*song.w);}
 o=air(c,w,cam,A);}`;

const SOFT = `in vec2 uv,p;out vec4 o;uniform sampler2D I;void main(){vec2 e=1./vec2(textureSize(I,0));vec4 c=texture(I,uv)*.28;
 for(int i=0;i<4;i++){float a=float(i)*1.5708+.5;c+=texture(I,uv+vec2(cos(a),sin(a))*e*.85)*.10+texture(I,uv+vec2(cos(a+.8),sin(a+.8))*e*1.8)*.08;}o=c;}`;
const GLOW = `in vec2 q;out vec4 o;uniform vec3 c;void main(){float d=length(q*2.-1.),g=max(0.,1.-d);o=vec4(c*(g*g*.55+pow(g,8.)*.8),0);}`;

/** Words of light. A: where, when it was written, when it leaves. Then the wind takes it to the horizon, small and gone. */
const SMOKE_VS = `layout(location=0) in vec4 A;uniform float asp,T,px;uniform vec2 to;out float v;float h(float n){return fract(sin(n*91.7)*43758.5);}
void main(){float i=float(gl_VertexID),r=h(i+.3),s=h(i+9.1),in_=clamp((T-A.z)*3.,0.,1.),q=max(0.,T-A.w-r*.35),e=1.-exp(-q*q*1.7);vec2 P=A.xy+(vec2(h(i+2.),h(i+5.))-.5)*.017;
 vec2 w=vec2(sin(P.y*9.+q*1.7+r*6.)+.10*sin(T*1.1+r*9.)*step(q,0.),cos(P.x*8.+q*1.3+s*6.))*.09*min(q,1.2)+vec2(sin(T*.9+r*6.),cos(T*.8+s*6.))*.0022;
 vec2 p=mix(P,to+vec2((r-.5)*.5,(s-.5)*.12),e)+w*(1.-e);v=in_*step(A.z,T)*(1.-smoothstep(.9,2.1,q))*(.55+.45*r)*(.86+.14*sin(T*2.+r*20.));
 gl_Position=vec4(p.x/asp,p.y,0,1);gl_PointSize=px*(3.4+3.*s)*(1.-.6*e)*(1.4-.4*in_);}`;
const SMOKE = `in float v;out vec4 o;uniform vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;o=vec4(c*v*exp(-d*d*3.2),0);}`;

/** An open page is carried by the same dark water as in the sea, with the sky mirrored in it. */
const POOL = `in vec2 uv,p;out vec4 o;uniform sampler2D uScene;uniform float uTime;${TIDE_GLSL}
void main(){Tide t=tideAt(uv);vec2 b=t.wet>-240.||t.lens<9.?tideBend(t,uv,uTime):uv;vec3 c=texture(uScene,b).rgb;
 if(t.wet>0.){vec2 e=(1.+min(t.wet,90.)*.11)/uCss;c=c*.28+.18*(texture(uScene,b+e).rgb+texture(uScene,b-e).rgb+texture(uScene,b+vec2(e.x,-e.y)).rgb+texture(uScene,b+vec2(-e.x,e.y)).rgb);}
 float l=dot(c,vec3(.3,.59,.11));if(t.wet>0.)c*=min(1.,.40/max(l,.01));o=vec4(tideInk(t,c,uTime),1.);}`;

/** Going from one part of the world to another: foam from below when you dive, from above when you come up. */
const VEIL = `in vec2 uv,p;out vec4 o;uniform float v,way;uniform vec3 c;${COMMON}
void main(){vec2 q=p*vec2(.35,.22);float n=nb(q+vec2(0.,-T*.10*way)).b*.7+nb(q*3.1+vec2(.3,-T*.23*way)).r*.45,h=way>0.?uv.y:1.-uv.y,a=smoothstep(0.,.42,v*1.75-h*.55-n*.42);o=vec4(c*(.90+.16*n),1.)*a;}`;

/** What floats in the air or the water. Close to the glass a speck is a large soft disc, and when you are quick it is a line. */
const DUST_VS = `uniform vec3 cam;uniform mat3 V;uniform float F,asp,go,T,size,fall,streak,focus,blur,least;out vec2 q;out float len,v;float h(float n){return fract(sin(n*78.233)*43758.5453);}
void main(){float i=float(gl_InstanceID),near=step(h(i+2.2),.16);vec3 c=vec3((h(i)*2.-1.)*mix(7.,2.2,near),mod(h(i+.4)*7.4-T*fall*(.5+h(i+3.)),7.4)-2.6,mod(h(i+.7)*25.+go,25.)-20.);c.x+=.22*sin(T*.3+i);c.y+=.10*sin(T*.41+i*2.);
 vec3 a=V*(c-cam),b=V*(c-vec3(0.,0.,streak)-cam);float d=max(.25,-a.z),s=size*(.45+h(i+9.));vec2 A=a.xy/d*F,B=b.xy/max(.25,-b.z)*F,dir=A-B;len=length(dir);dir=len>1e-4?dir/len:vec2(1.,0.);
 float r=max(least,s*F/d),R=r+blur*abs(1./d-1./focus);v=min(1.,r*r/(R*R)*1.6)*smoothstep(.35,1.1,d)*(1.-smoothstep(13.,24.,d))*(.4+.6*h(i+5.))*min(1.,1.6*R/(R+len));
 vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vec2 o=dir*(k.x*(R+.5*len))+vec2(-dir.y,dir.x)*k.y*R;q=vec2(k.x*(1.+.5*len/R),k.y);len=.5*len/R;vec2 P=(A+B)*.5+o;gl_Position=vec4(P.x/asp,P.y,step(-.25,a.z)*4.,1.);}`;
const DUST = `in vec2 q;in float len,v;out vec4 o;uniform vec3 c;void main(){float d=length(vec2(max(0.,abs(q.x)-len),q.y));o=vec4(c*v*smoothstep(1.,.45,d),0);}`;

/** Drawn the same everywhere. */
export const SHARED: Record<string, [string, string]> = {
  soft: [FULL, SOFT], glow: [QUAD, GLOW], smoke: [SMOKE_VS, SMOKE], pool: [FULL, POOL], veil: [FULL, VEIL], dust: [DUST_VS, DUST], spray: SPRAY, ...LENS_SHADERS,
};
/** Behind everything that has a depth. */
const BEHIND = FULL.replace('0,1);}', '1,1);}');
/** Made for one part of the world. */
export const shadersOf = (r: Realm): Record<string, [string, string]> => {
  const skin = body(r.air);
  return {
    sky: [BEHIND, r.sky], body: [BODY_VS, skin], shoal: [SHOAL_VS, skin], ...(r.ground && { ground: [FULL, r.ground] }),
    ...(r.land && { prop: [propShader(r.land), skin] }), ...(r.land && r.floor && { floor: floorShaders(r.land, r.floor, r.air) }), ...r.more,
  } as Record<string, [string, string]>;
};
