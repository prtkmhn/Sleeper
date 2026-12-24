import { TIDE_GLSL, TideInk, type TideLook } from './tide';
import { multisample } from './msaa';
import { SWELL } from './shaders/coast';
// The lens: the scene is drawn into a bright (HDR) image, its brightest light spills into a soft bloom, and a final
// pass tones it down to the screen with a gentle underwater wobble, vignette, grain, and the veil used when you
// dive from one realm into another.
import { FULLSCREEN_VS, type GL, type Program, type Target, freeTarget, program, target } from './gl';
import type { V3 } from './math';

const PREFILTER = `#version 300 es
precision highp float;
uniform sampler2D uSrc; uniform vec2 uTexel; uniform float uThreshold;
uniform float uEngine;
in vec2 vUv; out vec4 o;
void main() {
  // Share the four taps. Only the HDR reef needs brightness weighting.
  vec4 sum = vec4(0.);
  for(int i=0;i<4;i++) {
    vec2 offset=vec2(i&1,i>>1)*2.-1.;
    vec3 tap=texture(uSrc,vUv+offset*uTexel).rgb;
    float w = uEngine>.5 ? 1./(1.+dot(tap,vec3(.2126,.7152,.0722))) : 1.;
    sum+=vec4(tap,1.)*w;
  }
  vec3 c=sum.rgb/sum.a;
  float b = max(c.r, max(c.g, c.b));
  // A knee wider than the threshold turns even black water luminous.
  float knee = min(.5, uThreshold*.65);
  float soft = clamp(b - uThreshold + knee, 0., 2.*knee);
  soft = soft*soft / max(4.*knee,1e-4);
  float w = max(soft, b - uThreshold) / max(b, 1e-4);
  o = vec4(c * w, 1.0);
}`;

const DOWN = `#version 300 es
precision highp float;
uniform sampler2D uSrc; uniform vec2 uTexel;
in vec2 vUv; out vec4 o;
void main() {
  vec3 c = texture(uSrc, vUv).rgb * 4.0;
  c += texture(uSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
  c += texture(uSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb;
  c += texture(uSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb;
  c += texture(uSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  o = vec4(c / 8.0, 1.0);
}`;

const UP = `#version 300 es
precision highp float;
uniform sampler2D uSrc; uniform vec2 uTexel; uniform float uSpread;
in vec2 vUv; out vec4 o;
void main() {
  vec2 d = uTexel * uSpread;
  vec3 c = texture(uSrc, vUv).rgb * 4.0;
  c += (texture(uSrc, vUv + vec2(d.x, 0.0)).rgb + texture(uSrc, vUv - vec2(d.x, 0.0)).rgb + texture(uSrc, vUv + vec2(0.0, d.y)).rgb + texture(uSrc, vUv - vec2(0.0, d.y)).rgb) * 2.0;
  c += texture(uSrc, vUv + d).rgb + texture(uSrc, vUv - d).rgb + texture(uSrc, vUv + vec2(d.x, -d.y)).rgb + texture(uSrc, vUv + vec2(-d.x, d.y)).rgb;
  o = vec4(c / 16.0, 1.0);
}`;

const COMPOSITE = `#version 300 es
precision highp float;
uniform sampler2D uScene; uniform sampler2D uBloom;
uniform float uTime; uniform float uBloomAmt; uniform float uExposure; uniform float uVeil; uniform vec3 uVeilColor;
uniform sampler2D uDepth;
uniform vec3 uMist;
uniform float uClose;
uniform float uEngine;
uniform float uSmooth;
uniform float uCrisp;
uniform float uDensity;
uniform float uShaftMode;
uniform highp sampler2D uShafts;
vec3 shafts(vec2 uv,float depth) {
  vec2 size=vec2(textureSize(uShafts,0));
  vec2 pos=uv*size-.5, f=fract(pos);
  vec3 sum=vec3(0.);
  float total=0.;
  for(int i=0;i<4;i++){
    vec2 off=vec2(i&1,i>>1);
    vec4 s=texture(uShafts,(floor(pos)+off+.5)/size);
    vec2 b=mix(1.-f,f,off);
    float dz=s.a-min(1.,depth/60.);
    float w=b.x*b.y/(1.+8000.*dz*dz);
    sum+=s.rgb*w; total+=w;
  }
  return sum/total;
}
uniform vec3 uTint;
uniform vec3 uScatter;
uniform float uRaw;
uniform float uShadowLift;
${SWELL}
uniform vec3 uRipple;
/** The soloist's light: where it is, how wide, how strong. */
uniform vec4 uSpot;
uniform float uWobble; uniform float uAberr; uniform float uGrain; uniform vec2 uRes; uniform float uFlash; uniform float uLow;
${TIDE_GLSL}
in vec2 vUv; out vec4 o;
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  if (uRaw > .5) {
    o = vec4(pow(max(texture(uScene,vUv).rgb,vec3(0.)),vec3(1./2.2)),1.);
    return;
  }
  vec2 uv = vUv;
  Tide tide;
  bool controls = uTideOn > .5;
  if (controls) {
    tide = tideAt(vUv);
    controls = tide.wet > -240. || tide.lens < 9.;
    if (controls) uv = tideBend(tide,vUv,uTime);
  }
  if (uSplit > 0.) {
    float h = uv.y-waterline(uv.x,uTime);
    // The film of water on the glass bends the picture a little, close to its edge only.
    uv += vec2(.0028*sin(h*95.+uTime),.0022*cos(uv.x*31.-uTime*1.7))*exp(-abs(h)*70.);
  }
  float age = uTime-uRipple.z;
  float ring = 0.;
  if (age >= 0. && age < 2.2) {
    vec2 diff = uv-uRipple.xy;
    float dist = length(diff*vec2(uRes.x/uRes.y,1.));
    float wave = dist-age*.154;
    float fade = exp(-age*1.65-abs(wave)*61.);
    uv -= normalize(diff+1e-5)*cos(wave*280.)*fade*.018;
    ring = fade*pow(max(0.,cos(wave*280.)),4.);
  }
  // the water bends the view slightly
  uv += uWobble * vec2(sin(uv.y * 14.0 + uTime * 0.9) + sin(uv.y * 31.0 - uTime * 1.3) * 0.4, cos(uv.x * 12.0 + uTime * 0.7)) * 0.0016;
  vec2 c = uv - 0.5;
  vec3 col;
  if (uLow > 0.5 || uAberr == 0.) col = texture(uScene, uv).rgb;
  else {
    vec2 sh = c * uAberr * 0.006;
    col = vec3(texture(uScene, uv + sh).r, texture(uScene, uv).g, texture(uScene, uv - sh).b);
  }
  if (controls && tide.wet > 0.) {
    // The mirror loses its detail with depth.
    vec2 soft = (1.+min(tide.wet,90.)*.11)/uCss;
    col = col*.28 + .18*(texture(uScene,uv+soft).rgb+texture(uScene,uv-soft).rgb+texture(uScene,uv+vec2(soft.x,-soft.y)).rgb+texture(uScene,uv+vec2(-soft.x,soft.y)).rgb);
  }
  // Linearize the 0.1..420 perspective depth. Leave sky pixels clear.
  float z = texture(uDepth,uv).r;
  float meters = 42. / (420. - z * 419.9);
  // Up close the sea behind the players goes out of focus.
  float blur = uClose*smoothstep(12.,26.,meters);
  float near = 0.;
  if(uClose>.01) {
    // How much of this pixel the animal covers, smoothly between the depth samples.
    ivec2 last=textureSize(uDepth,0)-1;
    vec2 at=uv*vec2(last+1)-.5, w=fract(at); ivec2 cell=ivec2(floor(at));
    vec4 d=vec4(texelFetch(uDepth,clamp(cell,ivec2(0),last),0).r,texelFetch(uDepth,clamp(cell+ivec2(1,0),ivec2(0),last),0).r,
      texelFetch(uDepth,clamp(cell+ivec2(0,1),ivec2(0),last),0).r,texelFetch(uDepth,clamp(cell+1,ivec2(0),last),0).r);
    d=1.-step(.9918,d);
    // Reach half a sample past the outline: that ring already holds the softened edge.
    near=min(1.,2.*mix(mix(d.x,d.y,w.x),mix(d.z,d.w,w.x),w.y));
    if(blur<=.01 && near<.99) blur=uClose;
  }
  if(blur>.01) {
    vec3 own=col, sum=col*(1.-near); float n=1.-near+.001;
    // Four turns of the pattern, one per pixel of a 2x2 block, so bright points spread into soft discs.
    float turn=.6*mod(floor(gl_FragCoord.x)+2.*mod(floor(gl_FragCoord.y),2.),4.);
    for(int i=0;i<12;i++) {
      float a=float(i)*2.4+turn;
      vec2 at=uv+vec2(cos(a),sin(a))*sqrt(float(i)+.6)*1.5*blur/uCss;
      // Leave the animal's own light out of the blur.
      float far=step(.9918,texture(uDepth,at).r);
      sum+=far*texture(uScene,at).rgb; n+=far;
    }
    col=mix(sum/n,own,near);
  }
  if(uCrisp>0. && blur<.01) {
    // The picture is drawn smaller than the glass. Firm up its edges, never past the light that is already around them.
    vec2 px=1./vec2(textureSize(uScene,0));
    vec3 n=texture(uScene,uv+vec2(0.,px.y)).rgb, s=texture(uScene,uv-vec2(0.,px.y)).rgb;
    vec3 e=texture(uScene,uv+vec2(px.x,0.)).rgb, w=texture(uScene,uv-vec2(px.x,0.)).rgb;
    col=clamp(col+(col-(n+s+e+w)*.25)*uCrisp,min(min(min(n,s),min(e,w)),col),max(max(max(n,s),max(e,w)),col));
  }
  if(uShadowLift>.5) {
    // Meter warm fur or cool skin in the foreground depth range. Lift
    // mid-shadows proportionally, leaving black water and hot rims alone.
    float peak=max(max(col.r,col.g),col.b);
    float nearField=1.-smoothstep(35.,60.,meters);
    float gain=uShadowLift<1.5
      ? smoothstep(.006,.04,col.r-col.b)*1.3/(1.+5.*peak)
      : smoothstep(.003,.019,peak)*smoothstep(.06,.33,col.r/max(.001,peak))*3.1/(1.+20.*peak);
    col*=1.+gain*nearField;
  }
  // The waterline only varies by .049. Outside its soft edge the mask
  // is constant, and shafts and haze can share the same result.
  float shoreHeight = -1.;
  if (uSplit > 0. && uv.y > uSplit-.08) {
    shoreHeight = uv.y >= uSplit+.05 ? 1. : uv.y-waterline(uv.x,uTime);
  }
  if(uShaftMode>.5) {
    // Keep the high-contrast part of the shaft offshore. The full-size
    // depth sample follows the wing edge even on the half-size march.
    float offshore = smoothstep(40.,60.,meters);
    vec3 beam=shafts(uv,meters)*mix(.075,1.,offshore);
    if(uShaftMode>1.5) { o=vec4(sqrt(beam*3.),1.); return; }
    // Shafts live in the water, not in the sky above it.
    col+=beam*(1.-smoothstep(-.03,-.002,shoreHeight));
  }
  float bank = smoothstep(24.,62.,meters) * (1. - smoothstep(75.,140.,meters));
  float haze = (1.-exp(-uDensity * max(meters-19.,0.))) * bank;
  haze *= 1.-smoothstep(-.026,-.002,shoreHeight);
  col = mix(col, uMist*(.46+.54*uv.y),haze);
  col += texture(uBloom, uv).rgb * uBloomAmt;
  // Integrate bright openings toward the sun. The bloom pyramid
  // prefilters these taps, keeping foliage edges from streaking.
  if (uScatter.x > .01) {
    vec2 delta = (vec2(.5 + uScatter.y,1.18) - uv) * .095;
    vec3 light = vec3(0.);
    for (int i = 1; i <= 6; ++i) {
      light += texture(uBloom, min(uv + delta * float(i),vec2(.999))).rgb * (7.-float(i));
    }
    col += min(light * .003,vec3(.15)) * uScatter.x * smoothstep(.05,.95,uv.y);
  }
  col += ring*(.17+uTint*.52);
  col *= 1. + (uTint-.5) * uScatter.z;
  if (uSpot.w > .001) {
    vec2 away=(uv-uSpot.xy)*vec2(uRes.x/uRes.y,1.)/uSpot.z;
    col *= mix(1.,.3+.98*exp(-dot(away,away)),uSpot.w);
  }
  col *= uExposure * (1.0 + uFlash);
  // Preserve warm colony tips against the blue shadows after tone mapping.
  col = aces(col);
  if(uSmooth>.5) {
    vec2 stepUV=.65/vec2(textureSize(uScene,0));
    vec3 a=aces(texture(uScene,uv+stepUV.xy).rgb*uExposure);
    vec3 b=aces(texture(uScene,uv-stepUV.xy).rgb*uExposure);
    vec3 c1=aces(texture(uScene,uv+vec2(stepUV.x,-stepUV.y)).rgb*uExposure);
    vec3 d=aces(texture(uScene,uv-vec2(stepUV.x,-stepUV.y)).rgb*uExposure);
    // Without multisampling a thin bright edge can sit between all four
    // taps. Include the centre in the contrast test, using the same taps.
    vec3 avg=(a+b+c1+d)*.25;
    float edge=max(max(length(a-b),length(c1-d)),length(col-avg));
    col=mix(col,avg,.42*smoothstep(.14,.56,edge));
  }
  float luma = dot(col,vec3(.2126,.7152,.0722));
  col = max(vec3(0.),mix(vec3(luma),col,1.+uScatter.z*.62));
  if(uEngine>.5) {
    col=max(vec3(0.),mix(vec3(luma),col,1.23-.31*smoothstep(.72,.98,luma)));
    col=pow(col,vec3(1.12,1.065,1.04));
  }
  float vig = 1. - smoothstep(.26,.79,length(c * vec2(1.,.85)));
  col *= mix(uEngine>.5 ? .78 : .55, 1.0, vig);
  col = pow(col, vec3(1.0 / 2.2));
  // Moving bands of scattered light conceal the geometry handoff.
  float wash = sin(vUv.y * 12.0 + uTime * 1.5 + sin(vUv.x * 4.0 + uTime));
  col = mix(col, uVeilColor * (0.90 + wash * 0.075), uVeil);
  if (controls) col = tideInk(tide,col,uTime);
  // A fixed, two-code-value dither breaks up bands without swimming.
  col += (h(gl_FragCoord.xy) - 0.5) * (uGrain*.46);
  o = vec4(col, 1.0);
}`;

export interface PostSettings {
  /** The water of the controls, and the size of the picture it is measured in. */
  tide?: TideLook | null; css?: readonly [number, number];
  shadowLift?: number;
  engine?: number;
  shafts?: number;
  spot?: readonly number[]; ripple?: V3; sea?: number; split?: number; mist?: V3; close?: number; density?: number; tint?: V3; rays?: number; sunX?: number; threshold?: number;
  bloom: number; exposure: number; veil: number; veilColor: V3; wobble: number; aberr: number; grain: number; flash: number;
}

export class Post {
  raw = false;
  /** How much the edges are firmed up on their way to the glass. */
  firm = .8;
  msaa?: ReturnType<typeof multisample>;
  private level = -1;
  hdr: boolean;
  scene: Target | null = null;
  private mips: Target[] = [];
  private pre: Program; private down: Program; private up: Program; private comp: Program;
  private vao: WebGLVertexArrayObject;
  private ink: TideInk;
  w = 0; h = 0;

  constructor(private gl: GL, private levels = 5) {
    this.hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    this.pre = program(gl, FULLSCREEN_VS, PREFILTER, 'bloom-pre');
    this.down = program(gl, FULLSCREEN_VS, DOWN, 'bloom-down');
    this.up = program(gl, FULLSCREEN_VS, UP, 'bloom-up');
    this.comp = program(gl, FULLSCREEN_VS, COMPOSITE, 'composite');
    this.vao = gl.createVertexArray()!;
    this.ink = new TideInk(gl);
  }

  resize(w: number, h: number, levels: number, level: number): void {
    if (w === this.w && h === this.h && levels === this.levels && level===this.level && this.scene) return;
    this.free();
    this.w = w; this.h = h; this.levels = levels;
    try { this.scene = target(this.gl, w, h, this.hdr, true); }
    catch { this.hdr = false; this.scene = target(this.gl, w, h, false, true); }
    this.level=level;
    this.msaa=multisample(this.gl,this.scene,this.hdr,level);
    // Keep the three bloom bands, starting on a smaller grid on mobile.
    const scale = level === 2 ? Math.min(.75, 864 / Math.max(w, h)) : 1;
    let mw = w * scale, mh = h * scale;
    for (let i = 0; i < levels; i++) {
      mw = Math.max(1, mw >> 1); mh = Math.max(1, mh >> 1);
      this.mips.push(target(this.gl, mw, mh, this.hdr, false));
    }
  }

  /** Binds the scene image so the world can draw into it. */
  begin(): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.msaa?.fb ?? this.scene!.fb);
    gl.viewport(0, 0, this.w, this.h);
  }

  private pass(p: Program, src: WebGLTexture, dst: Target | null, w: number, h: number, sw: number, sh: number): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.fb : null);
    gl.viewport(0, 0, w, h);
    p.use();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src);
    gl.uniform1i(p.u.uSrc, 0);
    if (p.u.uTexel) gl.uniform2f(p.u.uTexel, 1 / sw, 1 / sh);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  finish(time: number, s: PostSettings, outW: number, outH: number): void {
    const gl = this.gl;
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    const sc = this.scene!;
    let bloomTex = this.mips[0]?.tex;
    if (this.mips.length && s.bloom > 0) {
      this.pre.use();
      gl.uniform1f(this.pre.u.uEngine,s.engine ?? 0);
      gl.uniform1f(this.pre.u.uThreshold, s.threshold ?? (this.hdr ? 0.9 : 0.6));
      this.pass(this.pre, sc.tex, this.mips[0], this.mips[0].w, this.mips[0].h, sc.w, sc.h);
      for (let i = 1; i < this.mips.length; i++) this.pass(this.down, this.mips[i - 1].tex, this.mips[i], this.mips[i].w, this.mips[i].h, this.mips[i - 1].w, this.mips[i - 1].h);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = this.mips.length - 1; i > 0; i--) {
        this.up.use(); gl.uniform1f(this.up.u.uSpread, 1.0);
        this.pass(this.up, this.mips[i].tex, this.mips[i - 1], this.mips[i - 1].w, this.mips[i - 1].h, this.mips[i].w, this.mips[i].h);
      }
      gl.disable(gl.BLEND);
      bloomTex = this.mips[0].tex;
    }
    const p = this.comp;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, outW, outH);
    p.use();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sc.tex); gl.uniform1i(p.u.uScene, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, bloomTex ?? sc.tex); gl.uniform1i(p.u.uBloom, 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, sc.depthTex ?? null);
    gl.uniform1i(p.u.uDepth, 2);
    gl.uniform3fv(p.u.uMist, s.mist ?? s.veilColor);
    gl.uniform1f(p.u.uShadowLift,s.shadowLift ?? 0);
    gl.uniform1f(p.u.uShaftMode,s.shafts ?? 0);
    gl.uniform1f(p.u.uEngine,s.engine ?? 0);
    gl.uniform1f(p.u.uSmooth,this.msaa ? 0 : 1);
    gl.uniform1f(p.u.uCrisp, this.msaa ? this.firm : 0);
    gl.uniform1f(p.u.uClose, s.close ?? 0);
    gl.uniform1f(p.u.uDensity, s.density ?? 0);
    gl.uniform1f(p.u.uRaw, import.meta.env.DEV && this.raw ? 1 : 0);
    gl.uniform3fv(p.u.uTint, s.tint ?? s.veilColor);
    gl.uniform3f(p.u.uScatter, bloomTex ? s.rays ?? 0 : 0, s.sunX ?? 0, s.tint ? .23 : 0);
    gl.uniform1f(p.u.uTime, time);
    gl.uniform1f(p.u.uBloomAmt, bloomTex ? s.bloom : 0);
    gl.uniform1f(p.u.uExposure, s.exposure);
    gl.uniform1f(p.u.uVeil, s.veil);
    gl.uniform3fv(p.u.uVeilColor, s.veilColor);
    gl.uniform3fv(p.u.uRipple, s.ripple ?? [0,0,-100]);
    gl.uniform4fv(p.u.uSpot, s.spot ?? [0,0,1,0]);
    gl.uniform1f(p.u.uSea, s.sea ?? 0);
    gl.uniform1f(p.u.uSplit, s.split ?? 0);
    gl.uniform1f(p.u.uWobble, s.wobble);
    gl.uniform1f(p.u.uAberr, s.aberr);
    gl.uniform1f(p.u.uGrain, s.grain);
    gl.uniform1f(p.u.uFlash, s.flash);
    gl.uniform1f(p.u.uLow, this.levels < 3 ? 1 : 0);
    gl.uniform2f(p.u.uRes, outW, outH);
    this.ink.set(p, s.tide, s.css?.[0] ?? outW, s.css?.[1] ?? outH);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
  }

  free(): void {
    this.msaa?.destroy(); this.msaa=undefined;
    if (this.scene) freeTarget(this.gl, this.scene);
    for (const m of this.mips) freeTarget(this.gl, m);
    this.scene = null; this.mips = []; this.w = this.h = 0;
  }

  destroy(): void {
    this.free();
    this.ink.destroy();
    for (const p of [this.pre,this.down,this.up,this.comp]) this.gl.deleteProgram(p.prog);
    this.gl.deleteVertexArray(this.vao);
  }
}
