// Everything that glows or drifts in the water around you: marine snow, plankton, bubbles and embers that answer
// your touch, jellyfish pulsing past, strings of glowing siphonophores in the deep, and small bubbles.
// All of it is placed by the GPU from fixed random seeds, and wraps around the camera so the water never runs out.
import { POKED } from './env-shoal';
import { type GL, type Mesh, type Program, draw, freeMesh, mesh, program } from '../gl';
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
uniform float uDream;
uniform vec4 uBurst;
uniform float uRush;       // how fast you are diving, -1..1
uniform float uOut;        // how many of the small lights are out, 0..1
uniform vec4 uStir[4];     // touches in the water: xyz, start time
uniform vec4 uHold;        // a held finger: xyz, strength
out vec3 particlePos;
out float vAlpha; out float vKind; out float vTw; out float vAngle;
out float vFine;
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
  if (uKind >= 6.0) {
    float age = uBurst.w;
    vec2 radial = vec2(sin(ph),cos(ph));
    p = uBurst.xyz + vec3(radial.x,0.,radial.y)*(.15+age*1.65)*s.x;
    p.y += .1+age*(.6+1.8*s.y)*(uKind==7. ? 1.8 : .7);
    if (uKind==8.) p = uBurst.xyz + vec3(radial.x,0.,radial.y)*(age*4.+s.y*.18);
  }
  particlePos=p;
  vec4 clip = uViewProj * vec4(p, 1.0);
  gl_Position = clip;
  float dist = max(clip.w, 0.1);
  float size = uSize * (0.5 + aSeed.w);
  if (uKind > 1.5 && uKind < 2.5) size *= 1.0 + abs(uRush) * 2.0;
  if (uKind > 2.5) size *= uWater == 3.0 ? 2.1 : 0.9;
  gl_PointSize = clamp(size * uViewport.y / dist, 1.5, 27.0);
  float near = smoothstep(1.3, 4.6, dist), far = 1.0 - smoothstep(uBox * 0.3, uBox * 0.5, dist);
  vAlpha = near * far;
  // They come and go one by one, each in its own turn.
  if (uKind < 4.0) vAlpha *= smoothstep(0.0, 0.06, uOut - fract(aSeed.w * 7.31 + aSeed.x * 3.7));
  if (uKind >= 4.0) {
    gl_PointSize = clamp(size * uViewport.y / dist * (.1 + vTw), 2., 110.);
    vAlpha *= sin(vTw*3.14159);
  }
  // Blur foreground snow into a circle of confusion and conserve energy
  // as the disk grows. In Lullaby, nearby plankton become soft pink bokeh.
  if (uWater == 6. && uKind < 1.5) {
    float blur = 1.-smoothstep(2.,10.,dist);
    gl_PointSize *= mix(.50,1.+uDream*1.35,blur);
    vAlpha *= (1.-.82*blur);
  }
  vKind = uKind;
  if (uKind >= 6.) {
    vKind = uKind == 7. ? 2. : uKind == 6. ? 0. : 1.;
    vTw = .9;
    gl_PointSize = clamp(size*uViewport.y/dist,2.,46.);
    vAlpha = (1.-smoothstep(.1,1.8,uBurst.w))*(uKind==6. ? .53 : 1.);
  }
  // The core of a glint occupies only a fraction of its point sprite.
  // Fade it away as that core becomes smaller than a scene pixel.
  vFine = smoothstep(1.5,7.,gl_PointSize);
  if (uKind < 4.) vAlpha *= mix(.22,1.,vFine);
  vAngle = ph + uTime * (0.21 + 0.48 * aSeed.x);
  if (uKind < 4.0) vTw = 0.55 + 0.45 * sin(uTime * (0.36 + aSeed.w * 0.76) + ph * 7.0);
}`;

const PART_FS = `#version 300 es
${COMMON}
in vec3 particlePos;
uniform float uAmount;
uniform float uStageMotes;
uniform float uWater;
in float vAlpha; in float vKind; in float vTw; in float vAngle;
in float vFine;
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
    // Small bubble rims otherwise flash as a whole pixel crosses the ring.
    float ring = smoothstep(mix(.32,.65,vFine), .84, r) * (1.0 - smoothstep(.84, 1.0, r));
    float spec = 1.0 - smoothstep(0.,.35,length(q - vec2(-.35,.35)));
    c = mix(uTop, vec3(1.0), 0.6) * (0.3 + 0.6 * uLight);
    a = ring * 0.4 + spec * 0.5;
  } else { c = mix(vec3(1.0, 0.18, 0.025), vec3(1.0, 0.78, 0.26), 1.0 - smoothstep(0.0, 0.42, r)) * (1.9 + uBeat) * vTw; a = pow(1.0 - r, 1.4); }
  if (vKind < 1.5) {
    vec3 pollen = uWater == 4.0 ? vec3(0.48,0.85,1.0) :
      uWater == 6.0 ? mix(vec3(0.04,1.0,0.94),vec3(0.75,0.24,1.0),vTw) :
      uWater == 2.0 ? vec3(1.0,0.91,0.65) : vec3(1.0,0.54,0.09);
    pollen = mix(pollen,uAccent,uStageMotes*.67);
    if (uWater == 6.) pollen = mix(uAccent, uTop, .35*vTw);
    float core = (1.0 - smoothstep(0.05,mix(.57,.38,vFine),r)) * mix(.44,1.,vFine);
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
  if(uEngine>.5 && vKind<4.) c*=.075+.54*visibility(particlePos,vec3(0.,1.,0.))*min(1.4,net(particlePos,1.).g);
  outColor = vec4(c * a * vAlpha * uAmount, 0.0);
}`;

// ---------------------------------------------------------------- jellyfish

const JELLY_VS = `#version 300 es
${COMMON}
${POKED}
${WRAP}
layout(location = 0) in vec3 aPos;      // bell: unit dome; tentacle: x across, y along
layout(location = 4) in vec4 iSeed;     // xyz in 0..1, size
layout(location = 5) in vec4 iMore;     // phase, hue, tentacle index (-1 for the bell), speed
uniform mat4 uViewProj;
uniform float uBox;
uniform float uIceChannel;
uniform float uNursery;
uniform float uTouchT;
uniform vec3 uTouchP;
out vec3 vWp; out vec3 vN; out vec2 vUv; out float vHue; out float vPart; out float vPoke;
void main() {
  float ph = iMore.x, size = iSeed.w, sp = iMore.w;
  float t = uTime * sp + ph;
  float pulse = pow(0.5 + 0.5 * sin(t * 1.6), 3.0);
  vec3 c = iSeed.xyz * uBox + vec3(sin(t * 0.13) * 3.0, t * 0.35 - pulse * 0.2, cos(t * 0.11) * 3.0);
  // Keep one moon jelly in the open channel between the two currents.
  if (iSeed.x < 0.0) {
    c = vec3(7.0 + 2.0 * sin(t * 0.17), -uSurf + 3.0 + 2.8 * sin(t * 0.11) - pulse * 0.2, 29.0 + 3.0 * cos(t * 0.13));
  } else {
    c = wrapAround(c, uBox);
  }
  if (uNursery > .5 && iSeed.x < 0.) {
    float j = -1.-iSeed.x;
    c = vec3(-11.+9.*j+1.7*sin(t*.37),-uSurf+8.-j*5.+1.7*cos(t*.4),17.-3.*j);
    size *= 1.95-.31*j;
  }
  if (uIceChannel > 0.0) {
    // The cave walls flank this corridor. Keep the bells and their trailing
    // tentacles in the water column between the opposing ice faces.
    c = vec3((iSeed.y - 0.5) * 21.0 + sin(t * 0.21) * 2.2,
      -uSurf + 4.1 + (iSeed.z - 0.48) * 18.0 + sin(t * 0.29) * 1.8,
      -23.0 + fract(iSeed.z * 3.71) * 52.0 + cos(t * 0.19) * 2.5);
  }
  // a touch nearby makes them pulse away
  float since = max(uTime - uTouchT, 0.0);
  float near = exp(-pow(length(c - uTouchP), 2.0) / 30.0) * smoothstep(0.0, 0.6, since) * exp(-since * 0.7);
  c += normalize(c - uTouchP + 1e-4) * near * 3.0;
  c.y += uRise * 1.6;
  vec4 centre = uViewProj * vec4(c, 1.0);
  vPoke = poked(centre);
  pulse = mix(pulse, 1.0, vPoke * .8);
  vec3 p;
  if (iMore.z < 0.0) {
    vec3 q = aPos;
    float squeeze = 1.0 - pulse * 0.28;
    q.xz *= squeeze * (1.0 + 0.06 * sin(atan(q.z, q.x) * 8.0 + t * 2.0) * (1.0 - q.y));
    q.y *= 1.0 + pulse * 0.2;
    p = c + q * size;
    vN = normalize(vec3(aPos.x, aPos.y * 1.4, aPos.z));
    vUv = vec2(atan(aPos.z, aPos.x), aPos.y);
    vPart = 0.0;
  } else {
    float k = iMore.z, along = aPos.y;
    float a = k * 0.785 + ph;
    vec3 root = c + vec3(cos(a), -0.05, sin(a)) * size * 0.7 * (1.0 - pulse * 0.25);
    float L = size * (3.0 + 2.0 * fract(k * 0.37));
    vec3 wave = vec3(sin(t * 1.2 - along * 5.0 + k), 0.0, cos(t * 1.1 - along * 4.0 + k * 2.0)) * along * size * 0.5;
    p = root + vec3(0.0, -along * L, 0.0) + wave;
    vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), uCam - root));
    float width = mix(0.026, 0.078, mod(k, 2.0)) * (0.8 + 0.2 * sin(along * 26.0 + t));
    p += right * aPos.x * width * size * (1.0 - along);
    vN = vec3(0.0, 0.0, 1.0);
    vUv = vec2(aPos.x, along);
    vPart = 1.0;
  }
  vHue = iMore.y;
  vWp = p;
  gl_Position = uViewProj * vec4(p, 1.0);
  gl_Position.xy += slip(centre, vPoke);
}`;

const JELLY_FS = `#version 300 es
${COMMON}
uniform float uBellLight;
uniform vec3 uJellyA; uniform vec3 uJellyB;
uniform float uGlow;
in vec3 vWp; in vec3 vN; in vec2 vUv; in float vHue; in float vPart; in float vPoke;
out vec4 outColor;
void main() {
  vec3 v = normalize(uCam - vWp);
  vec3 tint = mix(uJellyA, uJellyB, vHue);
  float dist = length(uCam - vWp);
  float k = exp(-dist * uFog * 0.62) * uBellLight;
  float near = smoothstep(9.0, 21.0, dist) * (1.0 - smoothstep(47.0, 62.0, dist)) * 0.6;
  if (vPart < 0.5) {
    vec3 n = normalize(vN);
    float rim = pow(1.0 - abs(dot(n, v)), 2.2);
    float canals = smoothstep(0.85, 1.0, abs(sin(atan(n.z, n.x) * 4.0 + vUv.y * 0.65))) * (1.0 - vUv.y);
    float gonads = (1.0 - smoothstep(0.06, 0.22, abs(vUv.y - 0.55))) * (0.5 + 0.5 * cos(atan(n.z, n.x) * 4.0)) * 0.6;
    float edge = 1.0 - smoothstep(0.0, 0.1, vUv.y);
    vec3 c = tint * (.16 + rim * 1.45 + canals * 0.68 + gonads * 1.3 + edge * 1.0) * (0.35 + 0.5 * uGlow + 0.35 * uBeat);
    outColor = vec4(c * k * near * (1.0 + 1.6 * vPoke), 0.0);
  } else {
    // Edge samples can lie just outside the strand, where this would turn negative and paint it black.
    float a = max(0.0, 1.0 - abs(vUv.x)) * max(0.0, 1.0 - vUv.y) * 1.2;
    outColor = vec4(tint * a * (0.35 + 0.6 * uGlow) * k * near * (1.0 + 1.6 * vPoke), 0.0);
  }
}`;

// ---------------------------------------------------------------- siphonophores: long strings of glowing beads

const BEAD_VS = `#version 300 es
${COMMON}
${POKED}
${WRAP}
layout(location = 0) in vec4 aBead;     // chain seed xyz (0..1), bead index
layout(location = 1) in vec4 aChain;    // heading, phase, length, hue
uniform mat4 uViewProj;
uniform vec2 uViewport;
uniform float uBox;
out float vA; out float vHue; out float vI;
void main() {
  float t = uTime * 0.25 + aChain.y;
  vec3 dir = normalize(vec3(cos(aChain.x + sin(t * 0.2) * 0.5), sin(t * 0.13) * 0.25, sin(aChain.x + sin(t * 0.2) * 0.5)));
  vec3 head = wrapAround(aBead.xyz * uBox + dir * t * 2.0, uBox);
  float i = aBead.w;
  vec3 side = normalize(cross(dir, vec3(0.0, 1.0, 0.0)));
  vec3 p = head - dir * i * 0.32 + side * sin(i * 0.25 - uTime * 1.3 + aChain.y) * 0.6 + vec3(0.0, cos(i * 0.18 - uTime) * 0.35, 0.0);
  vec4 clip = uViewProj * vec4(p, 1.0);
  float k = poked(clip);
  gl_Position = clip;
  gl_Position.xy += slip(clip, k * (.6 + .5 * sin(i)));
  gl_PointSize = (1.0 + k) * clamp(0.16 * uViewport.y / max(clip.w, 0.1), 1.0, 8.0);
  vA = (1.0 - i / aChain.z) * smoothstep(11.0, 22.0, clip.w) * (1.0 - smoothstep(uBox * 0.3, uBox * 0.5, clip.w)) * (1.0 + 2.0 * k);
  vHue = aChain.w; vI = i;
}`;

const BEAD_FS = `#version 300 es
${COMMON}
in float vA; in float vHue; in float vI;
out vec4 outColor;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  if (r > 1.0) discard;
  float wave = 0.5 + 0.5 * sin(vI * 0.4 - uTime * 3.0);
  vec3 c = mix(uAccent, vec3(0.55, 0.85, 1.0), vHue) * (0.6 + 1.6 * wave) * (0.8 + 0.6 * uBeat);
  outColor = vec4(c * pow(1.0 - r, 2.0) * vA, 0.0);
}`;

export interface FxLook {
  realm?: string; mode?: string; snow: number; plankton: number; bubbles: number; sparks: number; jellies?: number; siphon?: number; slow?: boolean; rings?: boolean; rain?: boolean; storm?: boolean;
}

export interface Stir { p: V3; t: number }

function dome(gl: GL): Mesh {
  const rings = 10, seg = 24, p: number[] = [], idx: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const a = (i / rings) * Math.PI * 0.5;
    for (let j = 0; j <= seg; j++) {
      const b = (j / seg) * Math.PI * 2;
      p.push(Math.sin(a) * Math.cos(b), Math.cos(a) * 0.75, Math.sin(a) * Math.sin(b));
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j;
    idx.push(a, a + seg + 1, a + 1, a + 1, a + seg + 1, a + seg + 2);
  }
  return mesh(gl, [{ loc: 0, size: 3, data: new Float32Array(p) }], new Uint16Array(idx));
}

function ribbon(gl: GL, segs: number): Mesh {
  const p: number[] = [], idx: number[] = [];
  for (let i = 0; i <= segs; i++) p.push(-1, i / segs, 0, 1, i / segs, 0);
  for (let i = 0; i < segs; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  return mesh(gl, [{ loc: 0, size: 3, data: new Float32Array(p) }], new Uint16Array(idx));
}

function withInstances(gl: GL, base: Mesh, size: number, data: number[][]): Mesh {
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, base.buffers[0]);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, size, gl.FLOAT, false, 0, 0);
  if (base.index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, base.index);
  const buffers: Record<number, WebGLBuffer> = {};
  data.forEach((d, i) => {
    const b = gl.createBuffer()!, loc = 4 + i;
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(loc, 1);
    buffers[loc] = b;
  });
  gl.bindVertexArray(null);
  return { vao, count: base.count, index: base.index, indexType: base.indexType, buffers };
}

function freeInstances(gl: GL, m: Mesh | null): void {
  if (!m) return;
  for (const [loc, b] of Object.entries(m.buffers)) if (+loc >= 4) gl.deleteBuffer(b);
  gl.deleteVertexArray(m.vao);
}

export class Fx {
  private part: Program; private jelly: Program; private bead: Program;
  private seeds: Mesh; private maxParticles: number;
  private bell: Mesh; private strand: Mesh;
  private bells: Mesh | null = null; private strands: Mesh | null = null; private jellyN = 0;
  private beads: Mesh | null = null;
  /** What the shaders draw from, kept to find the drawn animal under a finger. */
  private jellySeeds: { s: number[]; ph: number; sp: number }[] = [];
  private chains: { s: number[]; head: number; ph: number; L: number }[] = [];
  private look: FxLook = { snow: 0.5, plankton: 0.3, bubbles: 0.3, sparks: 0, jellies: 0, siphon: 0 };
  private jellyCols: [V3, V3] = [[0.6, 0.8, 1], [1, 0.6, 0.9]];
  stirs: Stir[] = [];
  hold: [number, number, number, number] = [0, 0, 0, 0];
  touch = { p: [0, -999, 0] as V3, t: -99 };
  contact = { p: [0,0,0] as V3, t: -99, kind: 'water' };
  rush = 0;

  constructor(private gl: GL, maxParticles: number) {
    this.part = program(gl, PART_VS, PART_FS, 'particles');
    this.jelly = program(gl, JELLY_VS, JELLY_FS, 'jelly');
    this.bead = program(gl, BEAD_VS, BEAD_FS, 'beads');
    this.maxParticles = maxParticles;
    const r = new Rand(99), s = new Float32Array(maxParticles * 4);
    for (let i = 0; i < s.length; i++) s[i] = r.next();
    this.seeds = mesh(gl, [{ loc: 0, size: 4, data: s }]);
    this.bell = dome(gl); this.strand = ribbon(gl, 16);
  }

  build(look: FxLook, jellyA: V3, jellyB: V3, seed: number, detail: number): void {
    this.free();
    this.look = look; this.jellyCols = [jellyA, jellyB];
    this.jellySeeds = []; this.chains = [];
    const r = new Rand(seed + 5), gl = this.gl;
    this.jellyN = Math.ceil(Math.pow((look.jellies ?? 0), 0.68) * (6 + 9 * detail));
    if (look.realm === 'drift') this.jellyN = Math.min(this.jellyN, 11);
    if (this.jellyN) {
      const bs: number[][] = [[], []], ts: number[][] = [[], []];
      for (let i = 0; i < this.jellyN; i++) {
        const seedV = [r.next(), r.next(), r.next(), r.range(1.04, 1.86)], ph = r.range(0, 30), hue = r.next(), spd = r.range(0.38, 0.7);
        if (i < (look.mode === 'lullaby' ? 3 : 1) && (look.jellies ?? 0) >= 2) seedV[0] = -1-i;
        this.jellySeeds.push({ s: seedV, ph, sp: spd });
        bs[0].push(...seedV); bs[1].push(ph, hue, -1, spd);
        for (let k = 0; k < 8; k++) { ts[0].push(...seedV); ts[1].push(ph, hue, k, spd); }
      }
      this.bells = withInstances(gl, this.bell, 3, bs);
      this.strands = withInstances(gl, this.strand, 3, ts);
    }
    const chains = Math.round((look.siphon ?? 0) * (2 + 3 * detail));
    if (chains) {
      const a: number[] = [], b: number[] = [];
      for (let c = 0; c < chains; c++) {
        const s = [r.next(), r.next(), r.next()], L = Math.round(r.range(40, 90)), head = r.range(0, 6.28), ph = r.range(0, 40), hue = r.next();
        this.chains.push({ s, head, ph, L });
        for (let i = 0; i < L; i++) { a.push(s[0], s[1], s[2], i); b.push(head, ph, L, hue); }
      }
      this.beads = mesh(gl, [{ loc: 0, size: 4, data: new Float32Array(a) }, { loc: 1, size: 4, data: new Float32Array(b) }]);
    }
  }

  private bellLight(f: Frame): number {
    const mode = this.look.mode;
    return (mode === 'lullaby' ? 1.51 : mode === 'hibernation' ? .008 : mode === 'sleep' ? 1.58 : 1) * (1 - .88 * (f.close ?? 0));
  }

  /** The moon jelly or glowing chain drawn under a point of the glass, with its place there. It moves as the shaders above move it. */
  under(f: Frame, nx: number, ny: number, width: number, height: number, reach = 34): { kind: 'jelly' | 'siphonophore'; n: number; x: number; y: number } | undefined {
    const { cam, time } = f, { sin, cos } = Math, m = f.viewProj, focal = f.proj[5] * height * .5;
    const wrap = (p: number, c: number, box: number) => c + ((p - c + .5 * box) % box + box) % box - .5 * box;
    const project = (x: number, y: number, z: number) => {
      const w = m[3] * x + m[7] * y + m[11] * z + m[15];
      return { x: (m[0] * x + m[4] * y + m[8] * z + m[12]) / w, y: (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, w };
    };
    let best = reach, found: { kind: 'jelly' | 'siphonophore'; n: number; x: number; y: number } | undefined;
    const step = (a: number, b: number, v: number) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
    this.jellySeeds.forEach(({ s, ph, sp }, n) => {
      const t = time * sp + ph, pulse = Math.pow(.5 + .5 * sin(t * 1.6), 3);
      let size = s[3], c: V3;
      if (this.look.realm === 'drift') c = [(s[1] - .5) * 21 + sin(t * .21) * 2.2, -f.surf + 4.1 + (s[2] - .48) * 18 + sin(t * .29) * 1.8, -23 + (s[2] * 3.71 % 1) * 52 + cos(t * .19) * 2.5];
      else if (s[0] < 0 && this.look.mode === 'lullaby') {
        const j = -1 - s[0];
        c = [-11 + 9 * j + 1.7 * sin(t * .37), -f.surf + 8 - j * 5 + 1.7 * cos(t * .4), 17 - 3 * j];
      } else if (s[0] < 0) c = [7 + 2 * sin(t * .17), -f.surf + 3 + 2.8 * sin(t * .11) - pulse * .2, 29 + 3 * cos(t * .13)];
      else c = [wrap(s[0] * 100 + sin(t * .13) * 3, cam[0], 100), wrap(s[1] * 100 + t * .35 - pulse * .2, cam[1], 100), wrap(s[2] * 100 + cos(t * .11) * 3, cam[2], 100)];
      if (s[0] < 0 && this.look.mode === 'lullaby') size *= 1.95 - .31 * (-1 - s[0]);
      const y = c[1] + (f.rise ?? 0) * 1.6, far = Math.hypot(c[0] - cam[0], y - cam[1], c[2] - cam[2]);
      // Above the water, too deep in the haze, or too close to the glass: not to be seen.
      if (y > -1 || Math.exp(-far * f.fog * .62) * this.bellLight(f) * step(9, 21, far) * (1 - step(47, 62, far)) < .08) return;
      const at = project(c[0], y, c[2]);
      if (at.w < .5) return;
      const body = focal * size / at.w, dx = (nx - at.x) * width * .5, dy = (ny - at.y) * height * .5;
      // The bell, and the arms that hang under it.
      const d = Math.hypot(dx, dy - Math.max(-2.5 * body, Math.min(0, dy))) - body;
      if (d < best) { best = d; found = { kind: 'jelly', n, x: at.x, y: at.y }; }
    });
    this.chains.forEach(({ s, head, ph, L }, n) => {
      const t = time * .25 + ph, turn = head + sin(t * .2) * .5, d0 = [cos(turn), sin(t * .13) * .25, sin(turn)], len = Math.hypot(...d0);
      const d = d0.map(v => v / len), h = [0, 1, 2].map(k => wrap(s[k] * 70 + d[k] * t * 2, cam[k], 70)), flat = Math.hypot(d[0], d[2]);
      for (let i = 0; i < L; i += 3) {
        const sway = sin(i * .25 - time * 1.3 + ph) * .6;
        const at = project(h[0] - d[0] * i * .32 - d[2] / flat * sway, h[1] - d[1] * i * .32 + cos(i * .18 - time) * .35, h[2] - d[2] * i * .32 + d[0] / flat * sway);
        if (at.w < 14 || at.w > 32) continue;
        const off = Math.hypot((nx - at.x) * width * .5, (ny - at.y) * height * .5);
        if (off < best) { best = off; found = { kind: 'siphonophore', n, x: at.x, y: at.y }; }
      }
    });
    return found;
  }

  /** `full` is how full the song is: it decides how many small lights are out. `wet` is how hard it rains. */
  render(f: Frame, current: V3, glow: number, amount: number, full = 1, wet = 1): void {
    const gl = this.gl;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    const mode = this.look.mode, nursery = mode === 'lullaby';
    if (this.bells) {
      const p = this.jelly; p.use(); applyCommon(gl, p, f);
      gl.uniform1f(p.u.uBox, 100);
      gl.uniform1f(p.u.uNursery, Number(nursery));
      gl.uniform1f(p.u.uBellLight, this.bellLight(f));
      gl.uniform1f(p.u.uIceChannel, this.look.realm === 'drift' ? 1 : 0);
      gl.uniform3fv(p.u.uJellyA, this.jellyCols[0]); gl.uniform3fv(p.u.uJellyB, this.jellyCols[1]);
      gl.uniform1f(p.u.uGlow, glow);
      gl.uniform3fv(p.u.uTouchP, this.touch.p); gl.uniform1f(p.u.uTouchT, this.touch.t);
      draw(gl, this.bells, gl.TRIANGLES, this.jellyN);
      draw(gl, this.strands!, gl.TRIANGLES, this.jellyN * 8);
    }
    if (this.beads) {
      const p = this.bead; p.use(); applyCommon(gl, p, f);
      gl.uniform1f(p.u.uBox, 70);
      draw(gl, this.beads, gl.POINTS);
    }
    const p = this.part; p.use(); applyCommon(gl, p, f);
    gl.uniform3fv(p.u.uCurrent, current);
    gl.uniform1f(p.u.uStageMotes, Number(Boolean(mode)));
    gl.uniform1f(p.u.uDream, Number(nursery));
    gl.uniform1f(p.u.uSpeed, this.look.slow ? .19 : mode === 'recovery' || mode === 'relax' || mode === 'ocean' ? .48 : mode === 'move' ? 1.4 : 1);
    gl.uniform1f(p.u.uRush, this.rush);
    gl.uniform1f(p.u.uOut, mode ? .16 + 1.05 * full : 1.1);
    gl.uniform4fv(p.u.uHold, this.hold);
    const st = new Float32Array(16).fill(-99);
    this.stirs.slice(-4).forEach((s, i) => st.set([s.p[0], s.p[1], s.p[2], s.t], i * 4));
    gl.uniform4fv(p.u.uStir, st);
    const water = ['', 'lagoon', 'coral', 'kelp', 'drift', 'ember', 'abyss'].indexOf(this.look.realm ?? '');
    gl.uniform1f(p.u.uWater, water);
    const N = this.maxParticles * Math.pow(amount, 0.82);
    const kinds: [number, number, number, number][] = [
      [0, this.look.snow, 34, 0.105], [1, this.look.plankton, 26, 0.145], [2, this.look.bubbles * 0.72 + Math.abs(this.rush) * 0.46, 24, 0.043], [3, Math.max(this.look.sparks,mode === 'study' ? .37 : 0), 30, 0.113],
    ];
    const pour = this.look.storm || this.look.rain ? wet : 1;
    if (this.look.rings || this.look.storm) kinds.push([4, .035 * pour, 45, 1.25]);
    if (this.look.rain || this.look.storm) kinds.push([5, .055 * pour, 45, .22]);
    const age = f.time - this.contact.t;
    if (age < 1.8) {
      gl.uniform4f(p.u.uBurst, ...this.contact.p, age);
      const kind = this.contact.kind;
      if (kind === 'sand') kinds.push([6,.09,90,.61]);
      else if (kind === 'rock' || kind === 'sponge') kinds.push([7,.04,90,.22]);
      else kinds.push([8,.23,90,.11]);
    }
    let offset = 0;
    for (const [kind, share, box, size] of kinds) {
      const n = Math.floor(N * 0.44 * Math.min(1.5, share));
      if (n <= 0) continue;
      const start = offset % Math.max(1, this.maxParticles - n);
      offset += n;
      gl.uniform1f(p.u.uKind, kind); gl.uniform1f(p.u.uBox, box); gl.uniform1f(p.u.uSize, size);
      gl.uniform1f(p.u.uAmount, mode === 'hibernation' && kind < 6 ? .028 : kind === 0 && water === 6 ? .65 : 1);
      gl.bindVertexArray(this.seeds.vao);
      gl.drawArrays(gl.POINTS, start, Math.min(n, this.maxParticles - start));
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  counts() { return { bells: this.jellyN, siphonBeads: this.beads?.count ?? 0 }; }

  free(): void {
    const gl = this.gl;
    freeInstances(gl, this.bells); freeInstances(gl, this.strands);
    if (this.beads) freeMesh(gl, this.beads);
    this.bells = this.strands = this.beads = null; this.jellyN = 0;
  }

  destroy(): void { this.free(); for (const m of [this.seeds, this.bell, this.strand]) freeMesh(this.gl, m); for (const p of [this.part,this.jelly,this.bead]) this.gl.deleteProgram(p.prog); }
}
