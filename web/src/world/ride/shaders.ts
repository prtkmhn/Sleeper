import { TIDE_GLSL } from '../tide';

// The sky, the clouds, the animals and the words of the ride. Everything is computed; there is no picture file.
const NOISE = `uniform sampler2D N;
vec4 nz(vec2 u){return texture(N,u);}
vec4 nb(vec2 u){u=u*256.-.5;vec2 i=floor(u),f=u-i,a=1.-f,w0=a*a*a/6.,w1=(4.-6.*f*f+3.*f*f*f)/6.,w3=f*f*f/6.,g0=w0+w1,g1=1.-g0,h0=(i-.5+w1/g0)/256.,h1=(i+1.5+w3/g1)/256.;
 return (textureLod(N,h0,0.)*g0.x+textureLod(N,vec2(h1.x,h0.y),0.)*g1.x)*g0.y+(textureLod(N,vec2(h0.x,h1.y),0.)*g0.x+textureLod(N,h1,0.)*g1.x)*g1.y;}`;
const COMMON = `uniform float T,go,night;uniform vec3 sun,top,hor,sunc,lit,shade;uniform vec4 song;uniform vec3 lamp;${NOISE}
float lod=0.;
float land(vec2 q){vec2 w=q+vec2(0.,-go);vec4 a=textureLod(N,w*.022,max(0.,lod-2.)),b=textureLod(N,w*.095+.3,lod);float n=a.r*.60+b.b*.62;float r=length(q*vec2(.85,.36));
 return -2.15+2.55*n-.42*exp(-r*r*.9)+.35*smoothstep(6.,40.,length(q));}`;
/** The body beats like the animal: the tail through its length, the fins from where they begin. */
const SWIM = `vec3 swim(vec3 p,vec4 k,float ph){float t=clamp(.35-p.x,0.,1.),w=ph*k.z,z=max(0.,abs(p.z)-k.w);
 p.y+=k.x*t*t*sin(w-t*2.6)+k.x*.05*sin(w);p.y+=k.y*z*sin(w*.9-z*2.4+.6)+z*k.y*.12;return p;}`;
const FULL = `out vec2 uv;uniform float asp;out vec2 p;void main(){vec2 q=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=q;p=(q*2.-1.)*vec2(asp,1.);gl_Position=vec4(q*2.-1.,0,1);}`;
const QUAD = `uniform vec4 box;uniform float asp,roll;out vec2 q;void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1);q=c;vec2 d=(c*2.-1.)*box.zw;float a=cos(roll),b=sin(roll);
 d=vec2(a*d.x-b*d.y,b*d.x+a*d.y);gl_Position=vec4((box.x+d.x)/asp,box.y+d.y,0,1);}`;

const SKY = `in vec2 uv,p;out vec4 o;uniform mat3 V;uniform float asp,F;${COMMON}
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

const CLOUD = `in vec2 uv,p;out vec4 o;uniform mat3 V;uniform vec3 cam;uniform float asp,F;${COMMON}
void main(){vec3 r=normalize(vec3(p/F,-1.))*V;if(r.y>-.004){o=vec4(0);return;}
 float t=max(.05,(.62-cam.y)/r.y),j=texture(N,gl_FragCoord.xy/256.).a,A=0.,sd=max(dot(r,sun),0.);vec3 C=vec3(0),fog=hor+sunc*(pow(sd,5.)*.17+pow(sd,40.)*.18);t*=1.+j*.028;
 for(int i=0;i<40;i++){float st=max(.10,t*.052);lod=clamp(log2(t*.13),0.,4.5);vec3 q=cam+r*t;if(q.y<-2.6||t>230.)break;float h=land(q.xz),d=h-q.y;
  if(d>-.10){vec4 f=textureLod(N,(q.xz+vec2(0.,-go))*.26+q.y*.11,lod+1.3);d+=(f.b-.55)*.46*exp(-t*.05);float a=1.-exp(-max(0.,d)*st*5.2);
   if(a>.004){float up=land(q.xz+sun.xz*1.15)-q.y-sun.y*1.15,l=clamp(.60-up*1.15,0.,1.)*clamp(.42+(q.y+1.25)*.62,.12,1.);l=mix(l,l*l,.35);vec3 c=mix(shade,lit,l);c+=sunc*pow(sd,8.)*(.30*l+.16);
    float R=length(q.xz-song.xy),k=(R-song.z)/(.35+song.z*.10);c+=mix(sunc,vec3(1.,.85,.6),.5)*exp(-k*k)*song.w*1.25;vec3 L=q-lamp;c+=vec3(1.,.62,.26)*night*1.1*exp(-dot(L,L)*.9);
    c=mix(c,fog,1.-exp(-t*.0125));C+=(1.-A)*a*c;A+=(1.-A)*a;if(A>.985)break;}}
  t+=st*(1.+smoothstep(-.1,-1.5,d)*1.4);}
 C+=(1.-A)*mix(fog,mix(shade,fog,.3),smoothstep(-.10,-.35,r.y));float hz=smoothstep(-.022,-.004,r.y);o=vec4(mix(C,fog,hz),1.)*smoothstep(-.004,-.012,r.y);}`;

const BODY_VS = `layout(location=0) in vec3 P;layout(location=1) in vec3 Q;layout(location=2) in float O;${SWIM}
uniform mat3 M,V;uniform vec3 C,cam;uniform float S,asp,ph,F;uniform vec4 K;out vec3 n,q,w;out float ao;
void main(){q=P;vec3 a=swim(P,K,ph);float z=P.z<0.?-.01:.01;vec3 u=swim(P+vec3(0,0,z),K,ph),nn=Q;nn.z-=nn.y*(u.y-a.y)/z*.8;
 w=M*(a*S)+C;n=M*nn;ao=O;vec3 v=V*(w-cam);gl_Position=vec4(v.x*F/asp,v.y*F,-v.z*1.002-.2002,-v.z);}`;
/** kind 0: the whale and her calf. 3: a dolphin. `lift`: how brightly each quarter of the body glows, head to tail. */
const BODY = `in vec3 n,q,w;in float ao;out vec4 o;uniform vec3 cam;uniform vec4 lift;uniform float kind,A;${COMMON}
void main(){vec3 g=normalize(n),e=normalize(cam-w);vec4 a=nz(q.xz*vec2(1.6,1.9)+.2),b=nz(q.xz*vec2(5.,5.)+q.y*3.);g=normalize(g+(b.rgg-.5)*vec3(.22,0.,.22));float z=abs(q.z);
 vec3 al=mix(vec3(.16,.20,.285),vec3(.27,.32,.42),a.r);float belly=smoothstep(.15,-.45,normalize(n).y);
 if(kind<.5){al=mix(al,vec3(.62,.66,.70),belly*.85);al=mix(al,vec3(.55,.60,.66),smoothstep(.13,.17,z)*smoothstep(.55,.42,a.g)*.6);al+=vec3(.20,.21,.20)*smoothstep(.78,.86,b.b)*.55;}
 else al=mix(vec3(.20,.24,.30),vec3(.80,.80,.80),smoothstep(.05,-.5,normalize(n).y));
 float df=max(0.,dot(g,sun)*.75+.25),up=.5+.5*g.y;vec3 c=al*(mix(shade,top,.4)*1.5*up+shade*.45*(1.-up)+sunc*df*.95)*mix(.55,1.,ao);
 float fr=pow(1.-max(0.,dot(g,e)),3.2);c+=mix(hor,sunc,.6)*fr*(.35+.65*max(0.,dot(-e,sun)))*.85;vec3 hv=normalize(e+sun);c+=sunc*pow(max(0.,dot(g,hv)),26.)*.13;
 vec3 L=lamp-w;float l2=dot(L,L);c+=al*vec3(1.,.60,.24)*(1.6+5.*night)*max(0.,dot(g,normalize(L))*.7+.3)/(1.+l2*7.)*1.4;
 vec4 d4=(vec4(.36,.10,-.16,-.42)-q.x)/.17,near=exp(-d4*d4)*lift;float hot=near.x+near.y+near.z+near.w;
 vec3 tint=(near.x*vec3(1.,.50,.24)+near.y*vec3(1.,.70,.38)+near.z*vec3(1.,.88,.66)+near.w*vec3(.80,.92,1.))/max(hot,.001);c+=tint*hot*(.10+fr*.85+.25*smoothstep(.70,.86,b.b));
 float h=land(w.xz),k=w.y-h+(nz((w.xz+vec2(0.,-go))*.26).b-.55)*.38,out_=smoothstep(-.28,.16,k);c=mix(mix(shade,lit,.5),c,.25+.75*out_);c=mix(c,hor,1.-exp(-dot(w-cam,w-cam)*.0011));float al2=out_*A;o=vec4(c*al2,al2);}`;

const SOFT = `in vec2 uv,p;out vec4 o;uniform sampler2D I;void main(){vec2 e=1./vec2(textureSize(I,0));vec4 c=texture(I,uv)*.28;
 for(int i=0;i<4;i++){float a=float(i)*1.5708+.5;c+=texture(I,uv+vec2(cos(a),sin(a))*e*.85)*.10+texture(I,uv+vec2(cos(a+.8),sin(a+.8))*e*1.8)*.08;}o=c;}`;
const STAMP = `in vec2 q;out vec4 o;uniform sampler2D I;uniform float a;uniform vec3 tint;void main(){vec4 c=texture(I,q);o=vec4(c.rgb*tint,c.a)*a;}`;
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

export const SHADERS = {
  sky: [FULL, SKY], cloud: [FULL, CLOUD], soft: [FULL, SOFT], body: [BODY_VS, BODY], stamp: [QUAD, STAMP], glow: [QUAD, GLOW], smoke: [SMOKE_VS, SMOKE], pool: [FULL, POOL],
} satisfies Record<string, [string, string]>;
