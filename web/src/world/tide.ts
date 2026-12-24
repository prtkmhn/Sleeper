import { type GL, type Program, units } from './gl';
import type { V3 } from './math';

/** How many points the water line of the controls is made of. */
export const TIDE_N = 128;
/** How many drops of clear sea can sit in it: one per button. */
export const TIDE_DROPS = 5;

/**
 * The controls are a second, denser water that lies in the bottom of the picture (sailors and cave
 * divers know it as a halocline). Its surface mirrors and bends the live sea, and the buttons are
 * drops of the clear sea sunk into it. All sizes are CSS pixels, y down from the top.
 */
export interface TideLook {
  /** Height of the surface at TIDE_N evenly spaced places across the screen. */
  heights: Float32Array;
  /** 0 clear .. 1 you cannot see through it. */
  solid: number;
  /** How far down it takes to get fully dark. */
  reach: number;
  /** How brightly the surface is lit: 0 paused .. 1 playing. */
  light: number;
  /** How clearly the drops show, 0..1. */
  glass: number;
  /** The drop of light on the surface: x, radius (0 hides it), held 0..1. The line is lit up to x. */
  bead: readonly [number, number, number];
  shallow: V3; deep: V3; glow: V3;
  /** x, y, radius, pressed 0..1 for each drop. Radius 0 is no drop. */
  drops: Float32Array;
  /** It is still settling: draw it at full speed. */
  moving: boolean;
}

export const TIDE_GLSL = `
uniform float uTideOn;
uniform vec2 uCss;
uniform sampler2D uTide;
uniform vec4 uWater;
uniform vec3 uBead;
uniform vec3 uShallow; uniform vec3 uDeep; uniform vec3 uGlow;
uniform vec4 uDrop[${TIDE_DROPS}];
// How far under the dense water a point is, how far inside the nearest drop, and the free surface alone.
struct Tide { vec2 px; float wet, lens, line, press, surface; vec2 q; };
float surfaceAt(float x) { return texture(uTide,vec2((clamp(x/uCss.x,0.,1.)*${TIDE_N - 1}.+.5)/${TIDE_N}.,.5)).r; }
float joined(float a,float b,float k) { float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
Tide tideAt(vec2 at) {
  Tide t;
  t.px=vec2(at.x,1.-at.y)*uCss;
  float slope=(surfaceAt(t.px.x+3.)-surfaceAt(t.px.x-3.))/6.;
  t.surface=surfaceAt(t.px.x);
  t.line=(t.px.y-t.surface)/sqrt(1.+slope*slope);
  t.lens=1e3; t.press=0.; t.q=vec2(0.);
  for(int i=0;i<${TIDE_DROPS};i++) {
    vec4 b=uDrop[i];
    if(b.z<1.) continue;
    // A finger flattens the drop; it keeps its volume, so it also spreads.
    vec2 a=(t.px-b.xy)*vec2(1.-.13*b.w,1.+.17*b.w);
    float d=length(a)-b.z;
    if(d<t.lens) { t.lens=d; t.q=a/b.z; t.press=b.w; }
  }
  t.wet=joined(t.line,t.lens,18.);
  return t;
}
vec2 tideBend(Tide t,vec2 uv,float time) {
  if(t.lens<0.) {
    // A drop is a wide lens: the whole reef, small, the right way up.
    float r=dot(t.q,t.q);
    return clamp(vec2(.5,.56)+vec2(t.q.x,-t.q.y)*vec2(.25,.155)*(1.+.95*r*r)*(1.-.16*t.press),.002,.998);
  }
  if(t.wet<=0.) return uv;
  // Under the surface: the sea above, mirrored, broken up by small swell, more so further down.
  float s=t.surface, away=t.wet;
  // Ripples lie flat, close together at the surface and wider apart below, as they do on a lake.
  float band=30.*log(1.+away*.09);
  float a=sin(band*.62-time*1.1+t.px.x*.012), b=sin(band*.27+time*.63-t.px.x*.019+1.7);
  vec2 sway=vec2(a*(2.+away*.055)+b*(3.+away*.05),b*2.5+1.5*sin(t.px.x*.05+time*.8));
  vec2 p=vec2(t.px.x,s-away*1.3)+sway;
  return clamp(vec2(p.x,uCss.y-p.y)/uCss,.002,.998);
}
vec3 tideInk(Tide t,vec3 col,float time) {
  float light=uWater.z, glass=uWater.w;
  // The clear water just above it is a little shaded, so words can float there.
  float above=clamp(-t.line,0.,400.);
  col*=1.-.52*uWater.x*exp(-above/64.)*step(0.,-t.wet);
  if(t.wet>-1.) {
    float under=max(t.wet,0.), down=clamp((t.px.y-t.surface)/uWater.y,0.,1.);
    vec3 body=mix(uShallow*1.12,uDeep,pow(down,.78));
    float solid=uWater.x*mix(.2,1.,smoothstep(0.,uWater.y*.62,under));
    // The mirror takes on the colour of this water: the reef stays readable in it, but as light, not as mud.
    vec3 mirror=mix(col,uShallow*(.3+2.7*dot(col,vec3(.3,.59,.11))),.66)*.86;
    vec3 dense=mix(mirror,body,solid);
    // Threads of light, thrown down by the swell.
    vec2 c=t.px*.031+vec2(time*.11,-time*.07);
    float net=sin(c.x*1.7+1.9*sin(c.y*1.3+time*.31))+sin(c.y*2.3+1.6*sin(c.x*.9-time*.23));
    net=pow(max(0.,1.-abs(net)*.72),5.);
    dense+=uGlow*net*exp(-under/38.)*(.05+.13*light);
    // The bead shines down into it.
    float beam=exp(-abs(t.px.x-uBead.x)/(13.+under*.42))*exp(-under/64.);
    dense+=uGlow*beam*(.12+.26*uBead.z)*light*step(.5,uBead.y);
    col=mix(col,dense,smoothstep(-.7,.7,t.wet));
  }
  if(t.lens<1.5) {
    float r=length(t.q), in1=smoothstep(.8,-.8,t.lens);
    vec2 n=t.q/max(r,1e-3);
    vec3 g=col*mix(.6,1.16,smoothstep(.15,.86,r));
    g=mix(g,g*.3+uShallow*.34,smoothstep(.76,1.,r)*.72);
    // Light enters at the top left and gathers at the bottom right.
    g+=uGlow*smoothstep(.66,.95,r)*pow(max(0.,dot(n,vec2(.45,.89))),3.)*(.3+.42*light);
    vec2 s=(t.q-vec2(-.4,-.56))*vec2(1.,1.65);
    s=mat2(.86,.5,-.5,.86)*s;
    g+=vec3(.92,.98,1.)*exp(-dot(s*vec2(.8,1.7),s*vec2(.8,1.7))*17.)*.62;
    g+=uGlow*t.press*(.1+.2*r);
    col=mix(col,g,in1*glass);
  }
  // One bright edge runs along the surface and round every drop.
  float ownDrop=smoothstep(-7.,7.,abs(t.line)-abs(t.lens));
  float edge=abs(t.wet);
  float lit=smoothstep(uBead.x+1.,uBead.x-1.,t.px.x);
  float along=mix(.36,1.,lit)*(.45+.55*light);
  float line=smoothstep(1.5+.5*lit,.35,edge)*along+exp(-edge/5.5)*.16*along;
  vec2 rn=t.q/max(length(t.q),1e-3);
  float rim=(smoothstep(1.25,.2,edge)*(.42+.5*pow(max(0.,dot(rn,vec2(-.5,-.86))),1.5)+.3*pow(max(0.,dot(rn,vec2(.45,.89))),3.))+exp(-edge/4.)*.06)*glass;
  col+=mix(mix(vec3(.9,.98,1.),uGlow,.45*lit)*line,vec3(.86,.97,1.)*rim,ownDrop);
  if(uBead.y>.5) {
    float d=length(t.px-vec2(uBead.x,surfaceAt(uBead.x)));
    float r=uBead.y*(1.+.35*uBead.z);
    col+=uGlow*exp(-d*d/(r*r*(5.+13.*uBead.z)))*(.12+.24*light);
    col=mix(col,mix(uGlow,vec3(1.,.99,.95),smoothstep(r,r*.25,d)),smoothstep(r+.7,r-.7,d));
  }
  return col;
}`;

/** Hands the controls' water to the last pass of the picture. */
export class TideInk {
  private tex: WebGLTexture;
  constructor(private gl: GL) {
    this.tex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0 + units.uTide);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, TIDE_N, 1, 0, gl.RED, gl.FLOAT, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]] as const) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.activeTexture(gl.TEXTURE0);
  }

  /** The program is in use. */
  set(p: Program, look: TideLook | null | undefined, w: number, h: number): void {
    const { gl } = this;
    gl.uniform1f(p.u.uTideOn, look ? 1 : 0);
    if (!look) return;
    gl.activeTexture(gl.TEXTURE0 + units.uTide);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TIDE_N, 1, gl.RED, gl.FLOAT, look.heights);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(p.u.uCss, w, h);
    gl.uniform4f(p.u.uWater, look.solid, look.reach, look.light, look.glass);
    gl.uniform3fv(p.u.uBead, look.bead);
    gl.uniform3fv(p.u.uShallow, look.shallow);
    gl.uniform3fv(p.u.uDeep, look.deep);
    gl.uniform3fv(p.u.uGlow, look.glow);
    gl.uniform4fv(p.u.uDrop, look.drops);
  }

  destroy(): void { this.gl.deleteTexture(this.tex); }
}
