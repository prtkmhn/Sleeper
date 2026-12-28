// How everybody swims. Not one formula for all of them: a whale rolls its whole weight through a slow wave, a turtle flies with its
// flippers, a ray curls its wings, a fish rows and then snaps its tail, an octopus closes its arms like an umbrella. The body shader
// of the ocean knows each of these strokes; the skin, the light and the shapes are the same as on the ride.
import { formOf } from '../parts/forms';
import type { V3 } from '../math';
import { YOU_VS } from './rider';

/** cruise: fins held, the body does the work. row: fins like oars. fly: front flippers beat like wings. lion: one strong pull, then folded away.
 *  four: two pairs of wings. cross: left and right by turns, as if walking. sail: wings folded, or spread to glide. wing: a ray. ribbon: a wave
 *  runs down a row of lobes. mola: a fin above and one below scull to the same side. arms: eight arms, open and shut. squid: a rippling hem and arms.
 *  root: it stands on the ground. you: the one who rides. */
export const GAITS = ['cruise', 'row', 'fly', 'lion', 'four', 'cross', 'sail', 'wing', 'ribbon', 'mola', 'arms', 'squid', 'flight', 'root', 'you'] as const;
export type Gait = (typeof GAITS)[number];
export type V4 = readonly [number, number, number, number];
/** What the shader is told about somebody's movement right now. */
export interface Moves {
  gait: number;
  /** How far the tail swings, how far the fins beat, 0 up and down .. 1 from side to side, where the fins are in their stroke. */
  K: number[];
  /** Radians of the wave from nose to tail, where along the body it begins (0 nose .. 1 tail), how suddenly it grows, how much the head goes against it. */
  wave: V4;
  /** 0..1: fins laid back, the squeeze of a jet, arms or wings spread; and -1..1 how hard it turns to the right. */
  act: number[];
  /** Where the front and the hind pair of fins grow out of the body: x, y, z, and how long they are. */
  hub: number[];
  /** Where the body is in its stroke. */
  ph: number;
}

const V = GAITS.reduce((o, g, i) => ({ ...o, [g]: i }), {}) as Record<Gait, number>;
export const gaitOf = (g: Gait): number => V[g];
const upTo = (g: Gait) => `gait<${V[g]}.5`;

export const GAIT_VS = `layout(location=0) in vec3 P;layout(location=1) in vec3 Q;layout(location=2) in vec2 U;layout(location=3) in vec3 X;
uniform mat3 M,V;uniform vec3 C,cam,arc,turnHead;uniform float S,asp,ph,F,gait;uniform vec2 bow;uniform vec4 K,wave,act,hub[2];out vec3 n,q,w,sx;out vec2 su;out mat3 ax;
// The first pose uses the ordinary uniforms even for a school. Each
// following instance has eight vec4s. Keep in sync with packFish.
uniform vec4 lift,school[96];
flat out vec4 stride,bright;
flat out vec3 gaze;
vec4 action;
vec3 spine,centre;
float phase,scaleOf;
mat3 axisOf;
void loadFish(){
 if(gl_InstanceID==0){
  axisOf=M;centre=C;scaleOf=S;phase=ph;stride=K;action=act;spine=arc;bright=lift;gaze=turnHead;
 }else{
  int i=(gl_InstanceID-1)*8;
  vec4 a=school[i],b=school[i+1],c=school[i+2],d=school[i+3],e=school[i+4];
  axisOf=mat3(a.xyz,b.xyz,c.xyz);centre=vec3(a.w,b.w,c.w);scaleOf=d.w;
  spine=d.xyz;gaze=e.xyz;phase=e.w;stride=school[i+5];action=school[i+6];bright=school[i+7];
 }
}
float part,root;
void rot(inout vec2 a,float w){float c=cos(w),s=sin(w);a=vec2(c*a.x-s*a.y,s*a.x+c*a.y);}
// The wave that runs down the body: nothing at the shoulder, all of it at the tail, and the head gives way a little to the other side.
float wag(float x,float lag){float t=clamp(.5-x,-.1,1.2),e=max(0.,(t-wave.y)/(1.-wave.y));return stride.x*(pow(e,wave.z)*sin(phase-wave.x*t-lag)+wave.w*(1.-t)*(1.-t)*sin(phase-wave.x*.45));}
// An spine of the length s that begins at the angle a and curls by k: how far up, how far out, and the angle at its end.
vec3 curl(float a,float k,float s){float e=a+k*s;if(abs(k)<.02)return vec3(s*sin(a),s*cos(a),e);return vec3((cos(a)-cos(e))/k,(sin(e)-sin(a))/k,e);}
// Eight arms, or ten, that trail behind: they open from the mouth outwards, curl, and a wave runs down each of them in its own time.
void arms(inout vec3 p,vec4 h,float w){float s=h.x-p.x;if(s<=0.)return;vec2 r=vec2(p.y-h.y,p.z);float a=(floor(atan(r.y,r.x)/w)+.5)*w,u=clamp(s/h.w,0.,1.);vec2 o=vec2(cos(a),sin(a)),t=vec2(-o.y,o.x);float d=dot(r,o)-h.z,m=dot(r,t);
 float k=(-1.5*action.z+.95*stride.y*sin(stride.w-u*3.1+a*2.)+.5*action.z*sin(a*5.))/h.w,w_=action.z*(1.15+.25*sin(a*3.+1.));vec3 g=curl(w_*.55,k+w_*.9/h.w,s*.35),e=curl(g.z,k*1.4,s*.65);
 p.x=h.x-g.y-e.y+d*sin(e.z);p.yz=vec2(h.y,0.)+o*(h.z*(1.-.35*action.y)+g.x+e.x+d*cos(e.z))+t*m;}
vec3 you(vec3 p);
vec3 go(vec3 p){
 if(gait>${V.you - .5})return you(p);
 // A soft jaw and operculum. The hinge is behind the eye.
 if(part<.5 && gait<1.5 && stride.z>.5){
  float pump=.5+.5*sin(phase*.62+gaze.z*6.);
  p.y-=.007*pump*smoothstep(.31,.48,p.x)*(1.-smoothstep(-.045,-.013,p.y));
  p.z*=1.+.042*(.5+.5*sin(phase*.62+gaze.z*6.-.88))*exp(-1200.*(p.x-.245)*(p.x-.245))*stride.z;
 }
 float sg=p.z<0.?-1.:1.,bx=p.x,A=stride.y,f=stride.w,lag=0.;
 if(${upTo('sail')}){if(part==2.){
  vec4 h=abs(root-hub[0].x)<=abs(root-hub[1].x)?hub[0]:hub[1];bool hind=h.x==hub[1].x;vec3 q=vec3(p.xy,p.z*sg)-h.xyz;
  float s=min(length(q)/h.w,1.2),L=.9*s,a,b,c;A*=1.-.45*action.w*sg;
  if(${upTo('cruise')}){a=A*.5*sin(phase-1.-L)-.30*action.x;b=action.x*(hind?.4:.8);c=A*.35*cos(phase-1.)-.25*action.w*sg+.19*(1.-action.x);}
  else if(${upTo('row')}){a=hind?A*.25*sin(f-.6):A*.60*sin(f-1.3-L);b=hind?0.:mix(.62*A*sin(f)-.25*A,.30,action.x);c=hind?0.:A*.6*cos(f);}
  else if(${upTo('fly')}){a=hind?A*.20*sin(f+2.2-L):A*(sin(f-L-.18*sin(f))+.10)-.12*(1.-A);b=hind?.35*action.w*sg:A*.34*cos(f-.2)+action.x*1.05;c=hind?0.:A*.72*cos(f-.3);}
  else if(${upTo('lion')}){float g=.5-.5*cos(f);a=hind?.16*sin(phase-2.):mix(.32-1.25*A*g,-.85,action.x);b=hind?0.:mix(-.30+1.15*g*min(1.,A*1.3),.95,action.x);c=hind?0.:A*.8*max(0.,sin(f))*(1.-action.x);}
  else if(${upTo('four')}){float g=hind?f-1.9:f;a=A*(sin(g-L)+.08);b=A*.30*cos(g-.2)+action.x*.8;c=A*.7*cos(g-.3);}
  else if(${upTo('cross')}){float g=f+(sg>0.?0.:3.14159)+(hind?2.8:0.);a=A*.75*sin(g-L);b=A*.50*cos(g)+action.x*.6;c=A*.6*cos(g-.4);}
  else{a=mix(.05,.10+.05*sin(f-L*2.),action.z);b=mix(hind?.8:1.30,0.,action.z);c=0.;}
  float soft=mix(.25,1.,smoothstep(0.,.24,s));rot(q.xy,-c*soft);rot(q.zy,a*soft*(.62+.5*s));rot(q.xz,b*soft);p=h.xyz+q;p.z*=sg;bx=h.x;
 }}
 else if(${upTo('wing')}){
  // A wing is one long muscle: it lifts at the shoulder first, the tip comes after it and curls, and the front edge leads.
  float L=hub[0].w,l=.30*L,z0=min(hub[0].z,.05),s=max(0.,abs(p.z)-z0),g=f+(p.x-.1)*1.5;A*=1.-.30*action.w*sg;
  float a=A*(.72*sin(g)+.10),k=(A*1.10*sin(g-1.24)-.10*A)/(L-l);vec3 i=curl(0.,a/l,min(s,l)),e=s>l?curl(i.z,k,s-l):vec3(0.,0.,i.z);
  float y=p.y;p.y=i.x+e.x+y*cos(e.z)-.09*A*sin(g);if(s>0.)p.z=sg*(z0+i.y+e.y-y*sin(e.z));
 }
 else if(${upTo('ribbon')}){float s=max(0.,abs(p.z)-hub[0].z);if(part==2.){float g=f+p.x*wave.x*1.6;p.y+=A*s*sin(g);p.x-=A*s*.45*cos(g);}}
 else if(${upTo('mola')}){if(part==3.){vec4 h=p.y>0.?hub[0]:hub[1];vec3 q=p-h.xyz;float s=min(length(q.xy)/h.w,1.2),soft=smoothstep(0.,.3,s),a=A*sin(f-1.2*s)*soft,v=sign(q.y);
  rot(q.xz,A*.45*cos(f-.3)*soft);p.z=h.z+q.z+abs(q.y)*sin(a)*(.6+.4*s);p.y=h.y+q.y*cos(a);p.x=h.x+q.x;}}
 else if(${upTo('squid')}){
  bool hem=gait>${V.arms}.5&&part==2.&&p.x>hub[1].x+.02;vec4 h=gait>${V.arms}.5?hub[1]:hub[0];
  if(hem){float s=max(0.,abs(p.z)-hub[0].z);p.y+=A*s*1.1*sin(f+p.x*17.);p.x-=A*s*.2*cos(f+p.x*17.);}
  else if(part==2.)arms(p,h,gait>${V.arms}.5?.6283185:.7853982);
  else if(p.x>h.x){float t=(p.x-h.x)/(.5-h.x);float g=1.+(.10*(1.-action.y)*(.5+.5*sin(phase))-.20*action.y)*smoothstep(0.,.35,t)*(1.-smoothstep(.6,1.02,t));p.yz=vec2(h.y,0.)+(p.yz-vec2(h.y,0.))*g;p.x+=.03*action.y*t;}
 }
 else if(${upTo('flight')}){
  if(part==2.){
   // The humerus turns first. The hand folds into the upstroke and
   // the outer primaries open on the slower load-bearing stroke.
   float span=hub[0].w,t=clamp((abs(p.z)-.036)/span,0.,1.12);
   float wrist=smoothstep(.41,.84,t),fold=.5+.5*cos(f-.49);
   float upper=.10+A*sin(f-.24*t)-action.w*sg*.15;
   float outer=upper-.12+A*(sin(f-1.04)-sin(f))*.82-.22*fold*A;
   float a=min(t,.53)*span,b=max(0.,t-.53)*span;
   // A bank loads the outside primaries. Twist moves down
   // the feather shafts after the wrist changes direction.
   float load=clamp(-action.w*sg,-1.,1.);
   float spread=(1.-fold)*A+.11*max(0.,load);
   outer+=.085*load*wrist;
   p.y+=a*sin(upper)+b*sin(outer)-.13*A*wrist*fold;
   p.z=sg*(min(.036,abs(p.z))+a*cos(upper)+b*cos(outer));
   p.x+=wrist*(.29*spread*(-.05-p.x)-.15*fold*A);
   p.y+=smoothstep(.06,.65,t)*(.095+.13*A*cos(f-.82*wrist)+.085*load*wrist)*(p.x-.08);
  }else if(part==1. || p.x<-.30){
   float fan=1.-smoothstep(-.47,-.22,p.x);
   p.z*=1.+fan*(.13*A+.32*abs(action.w));
   p.y+=fan*(.022*sin(phase*.71)-.14*action.w*p.z);
  }else if(p.x>.18){
   float neck=smoothstep(.18,.41,p.x);
   p.z+=.036*neck*gaze.x;p.y+=neck*.012*sin(phase*.68);
  }
  return p;
 }
 else if(${upTo('root')}){float h=max(0.,p.y+.05);p.xz+=h*(.3+h)*stride.x*vec2(sin(phase+p.z*2.),.8*cos(f+p.x*2.));p.xz*=1.-.55*action.x*smoothstep(.0,.5,h);p.y*=1.-.35*action.x;return p;}
 // A sail on the back folds down.
 if(part==3.&&gait<.5&&action.z>0.)p.y*=1.-.86*action.z*smoothstep(.030,.075,p.y);
 // Soft tips come after the stem, on flukes as on the fin of a fish.
 if(part==1.)lag=mix(abs(p.z)*2.6,abs(p.y)*1.7,stride.z);
 float b=wag(bx,lag),d=(wag(bx+.01,lag)-b)*100.;b+=d*(p.x-bx);p.x-=d*mix(p.y,p.z,stride.z);p.y+=b*(1.-stride.z);p.z+=b*stride.z;
 // It bends into a turn, the head first and the tail later.
 float u=max(0.,p.x-spine.z),v=max(0.,spine.z-p.x),k=2.*(spine.x*u-spine.y*v);return vec3(p.x-k*p.z,p.y,p.z+spine.x*u*u+spine.y*v*v);
}
${YOU_VS}
void main(){loadFish();part=floor(U.y+.001);root=.5-U.x;q=P;vec3 a=go(P),t=normalize(cross(Q,abs(Q.y)<.8?vec3(0.,1.,0.):vec3(1.,0.,0.))),b=cross(Q,t);
 // The light follows the bent skin: two small steps beside every corner say how it lies now.
 vec3 m=normalize(cross(go(P+t*.004)-a,go(P+b*.004)-a)+Q*1e-7);w=axisOf*(a*scaleOf)+centre;n=axisOf*m;su=U;sx=X;ax=axisOf;vec3 v=V*(w-cam);gl_Position=vec4(v.x*F/asp,v.y*F,-v.z-.2,-v.z);}`;

/** The same wave for the page: where a point on the back of an animal is now. */
export function wag(m: Moves, x: number): number {
  const [far, , , ] = m.K, [waves, from, power, head] = m.wave, t = Math.min(1.2, Math.max(-.1, .5 - x)), e = Math.max(0, (t - from) / (1 - from));
  return far * (e ** power * Math.sin(m.ph - waves * t) + head * (1 - t) ** 2 * Math.sin(m.ph - waves * .45));
}
/** Where a point of the skin has gone: the back, where you sit, and the ends of fins and tail, where the bubbles come from. */
export function skin(p: readonly number[], m: Moves, arc: readonly number[], fin = false): V3 {
  let [x, y, z] = p; const side = m.K[2], sg = Math.sign(z), [hx, hy, hz, long] = m.hub;
  if (m.gait === V.flight) return [x,y,z];
  if (m.gait === V.wing) y += -.09 * m.K[1] * Math.sin(m.K[3] + (x - .1) * 1.5) + (Math.abs(z) > .1 ? (Math.abs(z) - .05) * Math.sin(m.K[1] * .9 * Math.sin(m.K[3] - .5)) : 0);
  else if (fin && Math.abs(z) > .1 && m.gait <= V.sail && long > 0) {
    // Close enough for a bubble: the fin swings about its root.
    const a = m.gait === V.lion ? .32 - 1.25 * m.K[1] * (.5 - .5 * Math.cos(m.K[3])) : m.gait === V.fly || m.gait === V.four ? m.K[1] * Math.sin(m.K[3] - .9) : m.K[1] * .5 * Math.sin(m.ph - 1.9);
    const b = m.act[0] * .8, qy = y - hy, qz = Math.abs(z) - hz, z1 = qz * Math.cos(a) - qy * Math.sin(a), qx = x - hx; y = hy + qz * Math.sin(a) + qy * Math.cos(a); x = hx + qx * Math.cos(b) - z1 * Math.sin(b); z = sg * (hz + qx * Math.sin(b) + z1 * Math.cos(b));
  }
  const b = wag(m, x), d = (wag(m, x + .01) - b) * 100; x -= d * (side ? z : y); y += b * (1 - side); z += b * side;
  const u = Math.max(0, x - arc[2]), v = Math.max(0, arc[2] - x);
  return [x - 2 * (arc[0] * u - arc[1] * v) * z, y, z + arc[0] * u * u + arc[1] * v * v];
}

const NONE: V4 = [9, 9, 9, 1], hubs = new Map<string, number[]>();
/** Where the fins of a body grow, read from the way it was modelled: the longest pair, and the next one that sits somewhere else. */
export function hubsOf(id: string, gait: Gait): number[] {
  const key = id + gait; let h = hubs.get(key);
  if (!h) {
    const all = (formOf(id)?.blades ?? []).filter((b) => gait === 'mola' ? b.part === 3 : b.part === 2 && !b.pair).map((b): V4 => [b.root[0], b.root[1], Math.abs(b.root[2]), b.fan ? Math.max(...b.edge.map((e) => e[2])) : b.long]).sort((a, b) => b[3] - a[3]);
    const first = gait === 'mola' ? all.find((b) => b[1] > 0) : all[0], next = gait === 'mola' ? all.find((b) => b[1] < 0) : all.find((b) => first && Math.abs(b[0] - first[0]) > .06);
    h = [...first ?? NONE, ...next ?? NONE];
    // Arms stand in a ring: its middle, how wide it is, and how long the longest arm is. A squid has its hem before them.
    const arms = gait === 'arms' || gait === 'squid' ? (formOf(id)?.blades ?? []).filter((b) => b.flow && b.span[0] === -1) : [];
    if (arms.length) { const y = arms.reduce((n, b) => n + b.root[1], 0) / arms.length, ring: V4 = [arms[0].root[0], y, Math.hypot(arms[0].root[1] - y, arms[0].root[2]), Math.max(...arms.map((b) => b.long))], hem = all.find((b) => b[0] > ring[0] + .1); h = gait === 'arms' ? [...ring, ...NONE] : [...hem ?? NONE, ...ring]; }
    hubs.set(key, h);
  }
  return h;
}
