import { SWELL } from '../shaders/coast';
import { STONE_BOUNCES, STONE_LIFETIME, STONE_STEP, NOTE_SLOTS } from './env-notes';
import { applyCommon, type Frame } from '../frame';
import { draw, freeMesh, mesh, program, type GL, type Mesh, type Program } from '../gl';
import { COMMON } from '../shaders/common';

const SKIP_VS = `#version 300 es
${COMMON}
${SWELL}
layout(location = 0) in vec4 aPos;
uniform mat4 uViewProj;
uniform vec2 uThrows[${NOTE_SLOTS}];
out vec3 vWorld;
out vec3 vNormal;
out float vFade;
out float vAcross;
flat out float vRing;
const float stepTime = ${STONE_STEP};
const float duration = stepTime * float(${STONE_BOUNCES});
vec3 track(float time, float variation) {
  float t = time / duration;
  float flip = mod(variation, 2.0) < 0.5 ? -1.0 : 1.0;
  return vec3(flip * mix(-6.9, 7.7, t), 0.0, 18.0 - 20.0 * t - mod(variation, 3.0) * 2.3);
}
void main() {
  vec2 note = uThrows[gl_InstanceID];
  float age = uTime - note.x;
  bool ring = aPos.w > 0.0;
  vRing = ring ? 1.0 : 0.0;
  vAcross = aPos.y;
  vFade = 0.0;
  vec3 p = vec3(0.0);
  if (ring) {
    float impact = aPos.w * stepTime;
    float elapsed = age - impact;
    float spread = 0.18 + elapsed * 3.65;
    p = track(impact, note.y) + vec3(aPos.x, 0.0, aPos.z) * (spread + aPos.y * (0.11 + elapsed * 0.04));
    // A moving, shallow ridge gives the annulus a visible face at grazing angles.
    p.y = -0.11 - (1.0 - abs(aPos.y)) * 0.25 + aPos.y * 0.19;
    vFade = smoothstep(0.0, 0.055, elapsed) * (1.0 - smoothstep(0.09, 1.1, elapsed));
    vNormal = vec3(0.0, -1.0, 0.0);
  } else {
    float bounce = floor(age / stepTime);
    float t = fract(age / stepTime);
    float lift = (1.28 - bounce * 0.31) * 4.0 * t * (1.0 - t);
    float tilt = sin(age * 26.0) * 0.34;
    vec3 shape = aPos.xyz * vec3(0.68, 0.22, 0.43);
    shape.xy = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * shape.xy;
    p = track(age, note.y) + shape + vec3(0.0, lift - 0.08, 0.0);
    vNormal = normalize(aPos.xyz / vec3(0.68, 0.22, 0.43));
    vFade = step(0.0, age) * (1.0 - smoothstep(duration - 0.08, duration, age));
  }
  // Project the throw onto the moving water sheet. Keep the 3D arc, stone
  // normals and perspective scale. The far impacts approach the horizon.
  if (uSplit > 0. && vFade > 0.) {
    vec4 projected = uViewProj*vec4(p,1.);
    float sx = .5+.5*projected.x/max(projected.w,.1);
    float line = waterline(sx,uTime) + .018 + (18.-p.z)*.00125;
    projected.y = (line*2.-1.)*projected.w + p.y*(ring ? .16 : 1.9);
    vWorld = p;
    gl_Position = projected;
    return;
  }
  vWorld = p;
  gl_Position = vFade > 0.0 ? uViewProj * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;

const SKIP_FS = `#version 300 es
${COMMON}
in vec3 vWorld;
in vec3 vNormal;
in float vFade;
in float vAcross;
flat in float vRing;
out vec4 outColor;
void main() {
  if (vRing > 0.5) {
    float ridge = 1.0 - smoothstep(0.0, 1.0, abs(vAcross));
    float secondary = 1.0 - smoothstep(0.0, 0.16, abs(vAcross + 0.61));
    vec3 ring = mix(vec3(0.07, 0.59, 0.83), vec3(0.72, 0.98, 1.0), ridge);
    outColor = vec4(ring, vFade * (ridge * 0.81 + secondary * 0.32));
    return;
  }
  vec3 n = normalize(vNormal);
  vec3 v = normalize(uCam - vWorld);
  float rim = pow(1.0 - abs(dot(n, v)), 2.0);
  vec3 color = vec3(0.19, 0.14, 0.095) * (0.5 + max(n.y, 0.0));
  color += vec3(0.75, 0.61, 0.37) * (rim * 0.51 + 0.12 + 0.15 * caustics(vWorld, uTime));
  outColor = vec4(fogged(color, vWorld), vFade);
}`;

export class SkippingStones {
  private readonly program: Program;
  private readonly geometry: Mesh;
  private readonly events = new Float32Array(NOTE_SLOTS * 2);
  private next = 0;
  private last = -100;

  constructor(private readonly gl: GL) {
    this.program = program(gl, SKIP_VS, SKIP_FS, 'skipping stones');
    const positions: number[] = [], indices: number[] = [];
    const faces = 32;
    for (let impact = 1; impact <= STONE_BOUNCES; impact++) {
      const start = positions.length / 4;
      for (let i = 0; i <= faces; i++) {
        const angle = (i / faces) * 2 * Math.PI;
        for (const width of [-1, 0, 1]) positions.push(Math.cos(angle), width, Math.sin(angle), impact);
        if (i === faces) continue;
        const a = start + i * 3;
        indices.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a + 1, a + 2, a + 4, a + 2, a + 5, a + 4);
      }
    }
    const start = positions.length / 4, sides = 12, levels = 6;
    for (let j = 0; j <= levels; j++) for (let i = 0; i <= sides; i++) {
      const lat = (j / levels - 0.5) * Math.PI, lon = i / sides * Math.PI * 2;
      positions.push(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon), 0);
      if (i === sides || j === levels) continue;
      const a = start + j * (sides + 1) + i;
      indices.push(a, a + sides + 1, a + 1, a + 1, a + sides + 1, a + sides + 2);
    }
    this.geometry = mesh(gl, [{ loc: 0, size: 4, data: new Float32Array(positions) }], new Uint16Array(indices));
    this.reset();
  }

  reset(): void {
    this.events.fill(-100);
    this.last = -100;
    this.next = 0;
  }

  note(time: number): void {
    if (time-this.last < .075) return;
    const i = this.next % NOTE_SLOTS;
    this.events[i * 2] = this.last = time;
    this.events[i * 2 + 1] = this.next++;
  }

  render(f: Frame, split = 0): void {
    if (f.time - this.last >= STONE_LIFETIME) return;
    const gl = this.gl, p = this.program;
    p.use();
    applyCommon(gl, p, f);
    gl.uniform1f(p.u.uSplit,split);
    gl.uniform1f(p.u.uSea,4);
    gl.uniform2fv(p.u.uThrows, this.events);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    draw(gl, this.geometry, gl.TRIANGLES, NOTE_SLOTS);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  destroy(): void {
    freeMesh(this.gl, this.geometry);
    this.gl.deleteProgram(this.program.prog);
  }
}
