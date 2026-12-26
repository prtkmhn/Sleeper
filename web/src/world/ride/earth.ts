// The ground you fly over and everything that stands on it. Nothing is stored: every stone knows its place from its number,
// so a whole night of flying costs no memory, and the way never ends.
import { BEND, COMMON, type Prop } from './realm';

/** Columns across; rows and their length close by and far away (metres). 1000 / length must be whole, so the ground never slides. */
const ACROSS = 56;
export const ROWS = [{ step: .4, rows: 54, from: 5.6 }, { step: 1.6, rows: 40, from: -15.2 }] as const;
export const CORNERS = (ACROSS + 1) * 2;

export const floorShaders = (land: string, floor: string, air: string): [string, string] => [
  `${COMMON}${BEND}${land}
uniform float asp,F,step_,z0;uniform mat3 V;uniform vec3 cam;out vec3 w,n;out vec2 q;
void main(){float u=float(gl_VertexID>>1)/${ACROSS}.*2.-1.,x=u*5.+sign(u)*pow(abs(u),3.)*52.,z=z0-(float(gl_InstanceID)+float(gl_VertexID&1))*step_+fract(go/step_)*step_;
 q=vec2(x,z-go);float h=land(q);const float e=.18;n=vec3(h-land(q+vec2(e,0.)),e,h-land(q+vec2(0.,e)));w=bend(vec3(x,h,z));
 vec3 v=V*(w-cam);gl_Position=vec4(v.x*F/asp,v.y*F,-v.z*1.002-.2002,-v.z);}`,
  `in vec3 w,n;in vec2 q;out vec4 o;uniform vec3 cam;${COMMON}${floor}${air}
void main(){vec3 g=normalize(n);float far=length(w-cam);vec3 al=floor_(w,q,g,far);g=normalize(g);vec3 c=al*day(w,g,1.);
 float R=length(w.xz-song.xy),k=(R-song.z)/(.35+song.z*.1);c+=mix(sunc,vec3(1.,.85,.6),.5)*exp(-k*k)*song.w*.40;vec3 L=lamp-w;c+=al*vec3(1.,.62,.26)*(.2+1.6*night)*exp(-dot(L,L)*.22);
 o=air(c,w,cam,1.);}`,
];

/** Vertex shader for what stands on the ground. It wears the skin of the animals (BODY in shaders.ts). */
export const propShader = (land: string) => `layout(location=0) in vec3 P;layout(location=1) in vec3 Q;layout(location=2) in vec2 U;layout(location=3) in vec3 X;${COMMON}${BEND}${land}
uniform mat3 V;uniform vec3 cam;uniform float asp,F,every,first,salt,sink,sway,tip,face,grown,reach;uniform vec2 size,span;out vec3 n,q,w,sx;out vec2 su;out mat3 ax;invariant gl_Position;
float h1(float x){return fract(sin(x*127.1+salt*17.3)*43758.5453);}
void main(){float k=floor((go-6.)/every)+float(gl_InstanceID)+first,id=mod(k,1000./every),z=go-(k+.8*h1(id))*every,r=h1(id+.31),s=mix(size.x,size.y,h1(id+.57)*h1(id+.57))*grown,side=mod(id+floor(h1(id+.77)*1.4),2.)*2.-1.,x=side*(span.x+(span.y-span.x)*r*r);
 // Whatever stands behind you or beside the picture is not worked out any further.
 vec3 far=V*(bend(vec3(x,-1.,z))-cam);float room=s*reach+sway+1.2;if(-far.z<-room||abs(far.x)>(max(0.,-far.z)+room)*asp/F+room){gl_Position=vec4(2.,2.,2.,1.);return;}
 float a=(h1(id+.13)-.5)*face,c=cos(a),d=sin(a),t=(h1(id+.91)-.5)*2.*tip,ct=cos(t),st=sin(t);mat3 Y=mat3(c,0.,-d,0.,1.,0.,d,0.,c),Z=mat3(ct,st,0.,-st,ct,0.,0.,0.,1.);ax=Y*Z;
 vec3 p=ax*P*s;float up=max(0.,P.y);float zz=z-go,surge=sin(T*.78-zz*.119381+x*.05),bow=sway*up*sqrt(up);p.x+=bow*(surge*.62+.14*sin(T*2.1+id*3.+P.y*4.)+.07*sin(T*4.3+P.x*9.+id));p.z+=bow*(surge*.75+.12*sin(T*1.7+id+P.z*5.));p.y-=bow*surge*surge*.22;
 q=P;n=ax*Q;su=U;sx=X;w=bend(vec3(x,land(vec2(x,z-go))-sink*s,z)+p);vec3 v=V*(w-cam);gl_Position=vec4(v.x*F/asp,v.y*F,-v.z*1.002-.2002,-v.z);}`;

/** Where a kind stands is dice with its own seed. */
export const saltOf = (id: string) => id.length + id.charCodeAt(id.length - 1) * .37;

/** How many of a kind stand within sight, and how many of them are close enough to be seen well. */
export const countOf = (p: Prop, sight: number, close = 11) => { const all = Math.ceil((sight + 6) / p.every), near = Math.min(all, Math.ceil((close + 6) / p.every)); return { near, all }; };
