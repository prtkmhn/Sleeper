// Spray, a foam ring and a sinking curtain of bubbles where an animal breaks the surface.
import { type GL, type Mesh, type Program, draw, freeMesh, mesh, program } from '../gl';
import { applyCommon, type Frame } from '../frame';
import { type V3, Rand } from '../math';

const COUNT = 700, LIFE = 3.4, MOST = 8;

const VS = `#version 300 es
layout(location = 0) in vec4 aSeed;
uniform mat4 uViewProj; uniform vec2 uViewport;
uniform vec4 uAt; uniform float uAge; uniform float uLens;
out float vAlpha; out float vFoam;
void main() {
  float a = aSeed.x * 6.2832, s = uAt.w, t = uAge;
  vec3 p; float size, alpha;
  vec2 way = vec2(cos(a), sin(a));
  vFoam = 0.;
  if (aSeed.w < .58) {
    // The crown opens outward; a few drops climb straight up behind the tail.
    float column = step(aSeed.w, .14);
    float late = aSeed.z * .16 + column * .1;
    float k = max(0., t - late);
    float up = mix(3.2 + 5.4 * aSeed.y, 7. + 5. * aSeed.y, column) * sqrt(s) * 1.25;
    float out1 = mix(1.2 + 3.1 * aSeed.z, .5 * aSeed.z, column) * s * 1.4;
    p = vec3(way.x * (out1 * k + .7 * s), up * k - 5.6 * k * k, way.y * (out1 * k + .7 * s));
    alpha = step(late, t) * smoothstep(-.25, .15, p.y) * exp(-k * 1.1) * .75;
    size = (.02 + .055 * aSeed.z * aSeed.z) * (.6 + .6 * s) * (1. + k * .5);
  } else if (aSeed.w < .8) {
    float r = s * (1. + 2.9 * sqrt(t)) * (.72 + .4 * aSeed.y);
    p = vec3(way.x * r, .05 * sin(a * 5. + t * 3.), way.y * r);
    alpha = .2 * exp(-t * 1.2); size = (.1 + .16 * aSeed.z) * (.4 + s); vFoam = 1.;
  } else {
    float sink = (2.4 + 4.5 * aSeed.y) * s * (1. - exp(-t * 2.6)) - t * (.5 + .7 * aSeed.z);
    p = vec3(way.x * s * (.4 + aSeed.z + .4 * t), -max(.1, sink), way.y * s * (.4 + aSeed.z + .4 * t));
    alpha = .35 * smoothstep(0., .1, t) * exp(-t * 1.1); size = (.02 + .05 * aSeed.z) * (.5 + s); vFoam = 1.;
  }
  gl_Position = uViewProj * vec4(uAt.xyz + p, 1.);
  gl_PointSize = clamp(size * uLens / max(1., gl_Position.w), 1., 60.);
  vAlpha = alpha * smoothstep(1., 3., gl_Position.w);
}`;

const FS = `#version 300 es
precision highp float;
uniform vec3 uTop;
in float vAlpha; in float vFoam; out vec4 o;
void main() {
  vec2 q = gl_PointCoord * 2. - 1.;
  float r = dot(q, q);
  if (r > 1. || vAlpha < .004) discard;
  float body = vFoam > .5 ? (1. - r) * .75 : pow(1. - r, .7);
  vec3 c = mix(vec3(.86, .95, 1.), uTop * 1.5 + .25, .3) + .35 * smoothstep(.5, 0., length(q + vec2(.3, .35)));
  o = vec4(c, body * vAlpha);
}`;

export class Splashes {
  private p?: Program; private seeds?: Mesh;
  private live: { p: V3; s: number; t: number }[] = [];
  constructor(private gl: GL) {}
  add(p: V3, s: number, t: number): void {
    // A pod can land together. Let nearby entries share one crown.
    if (this.live.some(o => t - o.t < .12 && Math.hypot(o.p[0] - p[0], o.p[2] - p[2]) < 1)) return;
    this.live.push({ p, s, t });
    if (this.live.length > MOST) this.live.shift();
  }
  clear(): void { this.live.length = 0; }
  prepare(): void {
    if (this.p) return;
    const r = new Rand(17), data = new Float32Array(COUNT * 4);
    for (let i = 0; i < data.length; i++) data[i] = r.next();
    this.p = program(this.gl, VS, FS, 'splash');
    this.seeds = mesh(this.gl, [{ loc: 0, size: 4, data }]);
  }
  render(f: Frame): void {
    while (this.live.length && f.time - this.live[0].t > LIFE) this.live.shift();
    if (!this.live.length) return;
    this.prepare();
    const gl = this.gl, p = this.p!;
    p.use(); applyCommon(gl, p, f);
    gl.uniform1f(p.u.uLens, f.height * f.proj[5]);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    for (const s of this.live) {
      gl.uniform4f(p.u.uAt, s.p[0], s.p[1], s.p[2], s.s);
      gl.uniform1f(p.u.uAge, f.time - s.t);
      draw(gl, this.seeds!, gl.POINTS);
    }
    gl.depthMask(true); gl.disable(gl.BLEND);
  }
  destroy(): void {
    if (this.p) this.gl.deleteProgram(this.p.prog);
    if (this.seeds) freeMesh(this.gl, this.seeds);
  }
}
