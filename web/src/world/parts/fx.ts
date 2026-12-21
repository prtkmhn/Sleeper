// All of it is placed by the GPU from fixed random seeds, and wraps around the camera so the water never runs out.
import { type GL, type Mesh, type Program, freeMesh, mesh, program } from '../gl';
import { applyCommon, type Frame } from '../frame';
import { COMMON } from '../shaders/common';
import { type V3, Rand } from '../math';

const WRAP = /* glsl */ `
vec3 wrapAround(vec3 p, float box) { return uCam + mod(p - uCam + 0.5 * box, box) - 0.5 * box; }
`;

// ---------------------------------------------------------------- particles

const PART_VS = `#version 300 es
${COMMON}
${WRAP}
layout(location = 0) in vec4 aSeed;
uniform mat4 uViewProj;
uniform vec2 uViewport;
uniform float uWater;
uniform float uKind;       // 0 snow, 1 plankton, 2 bubbles, 3 sparks
uniform float uBox;
uniform float uSize;
uniform vec3 uCurrent;
uniform float uSpeed;
uniform float uRush;       // how fast you are diving, -1..1
uniform vec4 uStir[4];     // touches in the water: xyz, start time
uniform vec4 uHold;        // a held finger: xyz, strength
out float vAlpha; out float vKind; out float vTw; out float vAngle;
void main() {
  vec3 s = aSeed.xyz;
  float ph = aSeed.w * 6.2831;
  vec3 drift;
  if (uKind < 0.5) drift = vec3(0.0, -0.18, 0.0) + uCurrent * 0.5;
  else if (uKind < 1.5) drift = uCurrent * 0.3;
  else if (uKind < 2.5) drift = vec3(0.0, 1.1 + aSeed.w * 0.9, 0.0) + uCurrent * 0.2;
  else drift = vec3(0.0, 0.7 + aSeed.w * 0.6, 0.0) + uCurrent * 0.4;
  // The water column carries ice down, air up, and spores in slow eddies.
  float side = sin(ph * 17.0);
  drift.x += side * (0.08 + 0.16 * aSeed.y);
  if (uWater == 1.0) drift.y += 0.24 * sin(ph);
  if (uWater == 2.0) drift.y += 0.34;
  if (uWater == 3.0) {
    drift.x += 0.34 * sin(ph);
    if (uKind > 2.5) drift.y = -0.22 - aSeed.x * 0.22;
  }
  if (uWater == 4.0) drift.y -= 0.35 * aSeed.z;
  if (uWater == 5.0) drift.y += 0.18;
  if (uWater == 6.0) drift *= 0.42;
  vec3 p = s * uBox + drift * uTime * uSpeed;
  float t = uTime*uSpeed;
  p += vec3(sin(t * 0.31 + ph), sin(t * 0.23 + ph * 1.3), cos(t * 0.27 + ph)) * (uKind > 1.5 && uKind < 2.5 ? 0.15 : 0.45);
  p = wrapAround(p, uBox);
  for (int i = 0; i < 4; i++) {
    float age = uTime - uStir[i].w;
    if (age < 0.0 || age > 4.0) continue;
    vec3 d = p - uStir[i].xyz;
    float r = length(d);
    float wave = exp(-pow(r - age * 4.5, 2.0) * 0.35) + exp(-r * r / 6.0);
    p += normalize(d + 1e-4) * wave * exp(-age * 1.1) * 2.2;
  }
  if (uHold.w > 0.0) {
    vec3 d = uHold.xyz - p;
    float r = length(d);
    float pull = uHold.w * exp(-r * r / 60.0);
    float a = uTime * 1.4 + ph;
    vec3 orbit = uHold.xyz + vec3(cos(a), sin(a * 0.7) * 0.5, sin(a)) * (1.2 + aSeed.w * 2.5);
    p = mix(p, orbit, clamp(pull, 0.0, 0.92));
  }
  // Expanding circles on a horizontal sheet, and streaks just below it.
  if (uKind >= 4.0) {
    float age = fract(uTime * (uKind == 4.0 ? .52 : 1.8) + aSeed.w);
    p = uCam + vec3((s.x-.5)*25., min(7.,uSurf), -3.-s.z*18.);
    if (uKind == 5.0) p.y -= age * 3.0;
    vTw = age;
  }
  vec4 clip = uViewProj * vec4(p, 1.0);
  gl_Position = clip;
  float dist = max(clip.w, 0.1);
  float size = uSize * (0.5 + aSeed.w);
  if (uKind > 1.5 && uKind < 2.5) size *= 1.0 + abs(uRush) * 2.0;
  if (uKind > 2.5) size *= uWater == 3.0 ? 2.1 : 0.9;
  gl_PointSize = clamp(size * uViewport.y / dist, 1.5, 27.0);
  float near = smoothstep(1.3, 4.6, dist), far = 1.0 - smoothstep(uBox * 0.3, uBox * 0.5, dist);
  vAlpha = near * far;
  if (uKind >= 4.0) {
    gl_PointSize = clamp(size * uViewport.y / dist * (.1 + vTw), 2., 110.);
    vAlpha *= sin(vTw*3.14159);
  }
  vKind = uKind;
  vAngle = ph + uTime * (0.21 + 0.48 * aSeed.x);
  if (uKind < 4.0) vTw = 0.55 + 0.45 * sin(uTime * (0.36 + aSeed.w * 0.76) + ph * 7.0);
}`;

const PART_FS = `#version 300 es
${COMMON}
uniform float uAmount;
uniform float uWater;
in float vAlpha; in float vKind; in float vTw; in float vAngle;
out vec4 outColor;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  if (vKind >= 4.0) {
    float d = length(q * (vKind < 4.5 ? vec2(1.,3.5) : vec2(9.,1.)));
    float a = vKind < 4.5 ? 1.-smoothstep(.015,.09,abs(d-.85)) : max(0.,1.-d);
    outColor = vec4(uAccent*a*vAlpha*.36,0.);
    return;
  }
  // Snow crystals catch light on four facets as they sink.
  vec2 flake = mat2(cos(vAngle), sin(vAngle), -sin(vAngle), cos(vAngle)) * q;
  bool ice = uWater == 4.0 && vKind < 0.5;
  bool wrack = uWater == 3.0 && vKind > 2.5;
  float r = ice ? abs(flake.x) * 1.65 + abs(flake.y) : length(q);
  if (wrack) {
    float edge = (flake.x - 0.20 * sin(flake.y * 3.3)) * 1.86;
    r = sqrt(edge * edge + flake.y * flake.y * 1.23);
  }
  if (r > 1.0) discard;
  vec3 c; float a;
  if (vKind < 0.5) { c = mix(uTop, vec3(1.0), 0.5) * (0.5 + 0.6 * uLight) + uAccent * 0.08; a = (1.0 - r) * 0.35; }
  else if (vKind < 1.5) { c = uAccent * (1.2 + 1.8 * uBeat) * vTw; a = pow(1.0 - r, 2.0); }
  else if (vKind < 2.5) {
    float ring = smoothstep(0.65, 0.9, r) * (1.0 - smoothstep(0.9, 1.0, r));
    float spec = smoothstep(0.35, 0.0, length(q - vec2(-0.35, 0.35)));
    c = mix(uTop, vec3(1.0), 0.6) * (0.3 + 0.6 * uLight);
    a = ring * 0.4 + spec * 0.5;
  } else { c = mix(vec3(1.0, 0.18, 0.025), vec3(1.0, 0.78, 0.26), 1.0 - smoothstep(0.0, 0.42, r)) * (1.9 + uBeat) * vTw; a = pow(1.0 - r, 1.4); }
  if (vKind < 1.5) {
    vec3 pollen = uWater == 4.0 ? vec3(0.48,0.85,1.0) :
      uWater == 6.0 ? mix(vec3(0.04,1.0,0.94),vec3(0.75,0.24,1.0),vTw) :
      uWater == 2.0 ? vec3(1.0,0.91,0.65) : vec3(1.0,0.54,0.09);
    float core = 1.0 - smoothstep(0.05,0.38,r);
    c = mix(c, pollen, vKind < 0.5 ? 0.56 : 0.92);
    if (uWater == 6.0 && vKind < .5) c = mix(uAccent, uTop, .4) * .56;
    a = (core + 0.48 * (1.0-r)*(1.0-r)) * (0.22 + 0.94*vTw);
  }
  if (vKind == 3.0) c = mix(uAccent, uTop, vTw*.38) * (1.+uBeat)*vTw;
  if (ice) {
    c = vec3(0.41, 0.73, 0.98) * (0.4 + 0.68 * vTw);
    a = (1.0 - smoothstep(0.65, 0.98, r)) * (0.42 + 0.5 * step(0.0, flake.x - flake.y));
  }
  if (wrack) {
    c = mix(vec3(0.08, 0.23, 0.10), vec3(0.22, 0.35, 0.12), vTw);
    float vein = 1.0 - smoothstep(0.02, 0.18, abs(flake.x - 0.20 * sin(flake.y * 3.3)));
    a = (0.44 + 0.3 * vein) * (1.0 - smoothstep(0.68, 1.0, r));
  }
  outColor = vec4(c * a * vAlpha * uAmount, 0.0);
}`;

export interface FxLook {
  realm?: string; snow: number; plankton: number; bubbles: number; sparks: number; slow?: boolean; rings?: boolean; rain?: boolean;
}

export interface Stir { p: V3; t: number }

export class Fx {
  private part: Program;
  private seeds: Mesh; private maxParticles: number;
  private look: FxLook = { snow: 0, plankton: 0, bubbles: 0, sparks: 0 };
  stirs: Stir[] = [];
  hold: [number, number, number, number] = [0, 0, 0, 0];
  rush = 0;

  constructor(private gl: GL, maxParticles: number) {
    this.part = program(gl, PART_VS, PART_FS, 'particles');
    this.maxParticles = maxParticles;
    const r = new Rand(99), s = new Float32Array(maxParticles * 4);
    for (let i = 0; i < s.length; i++) s[i] = r.next();
    this.seeds = mesh(gl, [{ loc: 0, size: 4, data: s }]);
  }

  build(look: FxLook): void { this.look = look; }

  render(f: Frame, current: V3, amount: number): void {
    const gl = this.gl;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    const p = this.part; p.use(); applyCommon(gl, p, f);
    gl.uniform3fv(p.u.uCurrent, current);
    gl.uniform1f(p.u.uSpeed, this.look.slow ? .19 : 1);
    gl.uniform1f(p.u.uRush, this.rush);
    gl.uniform4fv(p.u.uHold, this.hold);
    const st = new Float32Array(16).fill(-99);
    this.stirs.slice(-4).forEach((s, i) => st.set([s.p[0], s.p[1], s.p[2], s.t], i * 4));
    gl.uniform4fv(p.u.uStir, st);
    const water = ['', 'lagoon', 'coral', 'kelp', 'drift', 'ember', 'abyss'].indexOf(this.look.realm ?? '');
    gl.uniform1f(p.u.uWater, water);
    const N = this.maxParticles * Math.pow(amount, 0.82);
    const kinds: [number, number, number, number][] = [
      [0, this.look.snow, 34, 0.105], [1, this.look.plankton, 26, 0.145], [2, this.look.bubbles * 0.72 + Math.abs(this.rush) * 0.46, 24, 0.07], [3, this.look.sparks, 30, 0.113],
    ];
    if (this.look.rings) kinds.push([4, .035, 45, 1.25]);
    if (this.look.rain) kinds.push([5, .14, 45, .27]);
    let offset = 0;
    for (const [kind, share, box, size] of kinds) {
      const n = Math.floor(N * 0.44 * Math.min(1.5, share));
      if (n <= 0) continue;
      const start = offset % Math.max(1, this.maxParticles - n);
      offset += n;
      gl.uniform1f(p.u.uKind, kind); gl.uniform1f(p.u.uBox, box); gl.uniform1f(p.u.uSize, size);
      gl.uniform1f(p.u.uAmount, kind === 0 && water === 6 ? .65 : 1);
      gl.bindVertexArray(this.seeds.vao);
      gl.drawArrays(gl.POINTS, start, Math.min(n, this.maxParticles - start));
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  destroy(): void { freeMesh(this.gl, this.seeds); this.gl.deleteProgram(this.part.prog); }
}
