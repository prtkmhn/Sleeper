// Sea animals: bodies lofted from the numbers in species.ts, fins cut from their outlines, and a swimmer that
// steers each animal through the water around you. Big animals are drawn one by one; school fish are instanced.
import { type GL, type Mesh, type Program, draw, freeMesh, mesh, program, update } from '../gl';
import { applyCommon, type Frame, hex } from '../frame';
import { COMMON } from '../shaders/common';
import { type V3, Rand, add, clamp, cross, dot, len, norm, scale, sub } from '../math';
import { type FinSpec, type ShellSpec, type Species, SCHOOLS, SPECIES } from './species';
import { type Lives, MOOD_LIFT, type Voice, roleOf, voiceIn } from '../../core/voices';
import { type Mind, newMind, think } from './mind';

// ---------------------------------------------------------------- geometry

interface Geo { pos: number[]; nrm: number[]; uv: number[]; idx: number[] }

const PART = { body: 0, tail: 1, side: 2, top: 3, tusk: 4, head: 5, shell: 6 } as const;

/** Body station at u, smoothly interpolated (Catmull-Rom) between the listed stations. */
function station(sp: Species, u: number): [number, number, number] {
  const b = sp.body;
  let i = 0;
  while (i < b.length - 2 && b[i + 1][0] < u) i++;
  const p0 = b[Math.max(0, i - 1)], p1 = b[i], p2 = b[i + 1], p3 = b[Math.min(b.length - 1, i + 2)];
  const t = clamp((u - p1[0]) / Math.max(1e-6, p2[0] - p1[0]));
  const cr = (k: number) => {
    const a = p0[k], bb = p1[k], c = p2[k], d = p3[k];
    const v = 0.5 * ((2 * bb) + (-a + c) * t + (2 * a - 5 * bb + 4 * c - d) * t * t + (-a + 3 * bb - 3 * c + d) * t * t * t);
    return Math.max(k === 3 ? -1 : 0.0005, v);
  };
  return [cr(1), cr(2), cr(3)];
}

function addBody(g: Geo, sp: Species, rings: number, radial: number): void {
  const L = sp.length, flat = sp.flat ?? 0;
  const base = g.pos.length / 3;
  for (let i = 0; i <= rings; i++) {
    // more rings near the head and tail, where the shape changes fastest
    const s = i / rings;
    const u = 0.5 - 0.5 * Math.cos(s * Math.PI);
    const [hw, hh, yo] = station(sp, u);
    const x = L * (0.5 - u);
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const cy = Math.sin(a), cz = Math.cos(a);
      const y = (yo + hh * cy * (cy < 0 ? 1 - flat * 0.45 : 1)) * L;
      const z = hw * cz * L;
      g.pos.push(x, y, z); g.nrm.push(0, 0, 0); g.uv.push(u, PART.body);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < radial; j++) {
    const a = base + i * radial + j, b = base + i * radial + (j + 1) % radial;
    const c = a + radial, d = b + radial;
    g.idx.push(a, c, b, b, c, d);
  }
  // close the nose and the tail
  for (const [ring, u] of [[0, 0], [rings, 1]] as const) {
    const [, , yo] = station(sp, u);
    const tip = g.pos.length / 3;
    g.pos.push(L * (0.5 - u) + (u === 0 ? 0.004 : -0.004) * L, yo * L, 0); g.nrm.push(0, 0, 0); g.uv.push(u, PART.body);
    for (let j = 0; j < radial; j++) {
      const a = base + ring * radial + j, b = base + ring * radial + (j + 1) % radial;
      if (u === 0) g.idx.push(tip, a, b); else g.idx.push(tip, b, a);
    }
  }
  // smooth normals from the faces
  const start = base * 3;
  for (let k = 0; k < g.idx.length; k += 3) {
    const ia = g.idx[k], ib = g.idx[k + 1], ic = g.idx[k + 2];
    if (ia < base) continue;
    const pa: V3 = [g.pos[ia * 3], g.pos[ia * 3 + 1], g.pos[ia * 3 + 2]];
    const pb: V3 = [g.pos[ib * 3], g.pos[ib * 3 + 1], g.pos[ib * 3 + 2]];
    const pc: V3 = [g.pos[ic * 3], g.pos[ic * 3 + 1], g.pos[ic * 3 + 2]];
    const n = cross(sub(pb, pa), sub(pc, pa));
    for (const v of [ia, ib, ic]) { g.nrm[v * 3] += n[0]; g.nrm[v * 3 + 1] += n[1]; g.nrm[v * 3 + 2] += n[2]; }
  }
  for (let k = start; k < g.nrm.length; k += 3) {
    const n = norm([g.nrm[k], g.nrm[k + 1], g.nrm[k + 2]]);
    // normals point outward from the body's axis
    g.nrm[k] = n[0]; g.nrm[k + 1] = n[1]; g.nrm[k + 2] = n[2];
  }
}

/** Adds a flat fin as a fan of triangles from its first outline point. */
function addFlat(g: Geo, pts: V3[], n: V3, u: number, part: number): void {
  const base = g.pos.length / 3;
  for (const p of pts) { g.pos.push(p[0], p[1], p[2]); g.nrm.push(n[0], n[1], n[2]); g.uv.push(u, part); }
  for (let i = 1; i < pts.length - 1; i++) g.idx.push(base, base + i, base + i + 1);
}

function addFin(g: Geo, sp: Species, f: FinSpec): void {
  const L = sp.length;
  const [hw, hh, yo] = station(sp, f.at);
  const x0 = L * (0.5 - f.at);
  const u = f.at;
  switch (f.kind) {
    case 'dorsal': {
      const y0 = (yo + hh * 0.9) * L;
      addFlat(g, f.shape.map(([a, b]) => [x0 - a * L, y0 + b * L, 0] as V3), [0, 0, 1], u, PART.top);
      break;
    }
    case 'anal': {
      const y0 = (yo - hh * 0.9) * L;
      addFlat(g, f.shape.map(([a, b]) => [x0 - a * L, y0 - b * L, 0] as V3), [0, 0, 1], u, PART.top);
      break;
    }
    case 'caudal':
      addFlat(g, f.shape.map(([a, b]) => [x0 - a * L, yo * L + b * L, 0] as V3), [0, 0, 1], 1, PART.tail);
      break;
    case 'fluke':
      addFlat(g, f.shape.map(([a, b]) => [x0 - a * L, yo * L, b * L] as V3), [0, 1, 0], 1, PART.tail);
      break;
    case 'foil':
      addFlat(g, f.shape.map(([a, b]) => [x0 + 0.02 * L - a * L, yo * L + 0.01 * L, b * L] as V3), [0, 1, 0], u, PART.head);
      break;
    case 'pectoral':
    case 'flipper':
      for (const s of [-1, 1]) {
        const droop = f.droop ?? 0.5, sweep = f.sweep ?? 0.4;
        const out = norm([-Math.sin(sweep), -Math.sin(droop) * Math.cos(sweep), s * Math.cos(droop) * Math.cos(sweep)]);
        let back: V3 = [-1, 0, 0];
        back = norm(sub(back, scale(out, dot(back, out))));
        const o: V3 = [x0, (yo - hh * 0.3) * L, s * hw * 0.8 * L];
        const n = norm(cross(back, out));
        addFlat(g, f.shape.map(([a, b]) => add(o, add(scale(back, a * L), scale(out, b * L)))), n, u, PART.side);
      }
      break;
    case 'horns':
      for (const s of [-1, 1]) {
        const o: V3 = [x0, yo * L - 0.01 * L, s * hw * 0.8 * L];
        addFlat(g, f.shape.map(([a, b]) => [o[0] - a * L, o[1] - b * 0.3 * L, o[2] + s * b * 0.4 * L] as V3), [0, 1, 0], 0, PART.head);
      }
      break;
    case 'claw': {
      // two spiny grasping arms under the head, reaching forward and curling down and back
      const length = f.shape[1][0] * L, r0 = f.shape[1][1] * L, segs = f.count ?? 12;
      const R = length / 2.6;
      for (const s of [-1, 1]) {
        const o: V3 = [x0 - 0.02 * L, (yo - hh * 0.4) * L, s * hw * 0.35 * L];
        const pts: V3[] = [];
        for (let i = 0; i <= segs; i++) {
          const th = (i / segs) * 2.6;
          pts.push([o[0] + R * Math.sin(th), o[1] - R * (1 - Math.cos(th)), o[2] + s * (i / segs) * 0.04 * L]);
        }
        addTube(g, pts, (t) => r0 * (1 - 0.65 * t) * (0.85 + 0.15 * Math.cos(t * segs * Math.PI * 2)), 0, PART.tusk, 6);
        // a spine under every segment
        for (let i = 2; i < segs; i++) {
          const p = pts[i], d = norm(sub(pts[i + 1], pts[i - 1]));
          const dn: V3 = norm(cross(d, [0, 0, s]));
          const tip = add(p, add(scale(dn, -r0 * 2.6), scale(d, -r0)));
          const nn: V3 = [0, 0, s];
          addFlat(g, [add(p, scale(d, r0 * 0.6)), tip, add(p, scale(d, -r0 * 0.6))], nn, 0, PART.tusk);
        }
      }
      break;
    }
    case 'tentacles': {
      // arms trailing forward from the head, spread in a loose cone
      const n = f.count ?? 8, length = f.shape[1][0] * L, r0 = f.shape[1][1] * L;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        const o: V3 = [x0, yo * L + Math.sin(a) * hh * 0.6 * L, Math.cos(a) * hw * 0.6 * L];
        const spread = 0.35 + 0.1 * Math.sin(k * 2.3);
        const d: V3 = norm([1, Math.sin(a) * spread - 0.12, Math.cos(a) * spread]);
        const len2 = length * (0.75 + 0.25 * Math.abs(Math.sin(k * 1.7)));
        const pts: V3[] = [];
        for (let i = 0; i <= 6; i++) { const t = i / 6; pts.push(add(o, add(scale(d, t * len2), [0, -t * t * 0.05 * L, 0]))); }
        addTube(g, pts, (t) => r0 * (1 - 0.85 * t), 0, PART.tusk, 4);
      }
      break;
    }
    case 'tusk': {
      const length = f.shape[1][0] * L, r = f.shape[1][1] * L;
      const base = g.pos.length / 3, sides = 6;
      const tip: V3 = [x0 + length, yo * L - 0.004 * L, 0];
      for (let j = 0; j < sides; j++) {
        const a = (j / sides) * Math.PI * 2;
        g.pos.push(x0 - 0.02 * L, yo * L + Math.sin(a) * r, Math.cos(a) * r); g.nrm.push(0, Math.sin(a), Math.cos(a)); g.uv.push(0, PART.tusk);
      }
      g.pos.push(...tip); g.nrm.push(1, 0, 0); g.uv.push(0, PART.tusk);
      for (let j = 0; j < sides; j++) g.idx.push(base + j, base + (j + 1) % sides, base + sides);
      break;
    }
  }
}

/** A tapering tube through a list of points (arms, tentacles), its rings facing along the path. */
function addTube(g: Geo, pts: V3[], radius: (t: number) => number, u: number, part: number, sides = 5): void {
  const base = g.pos.length / 3;
  for (let i = 0; i < pts.length; i++) {
    const t = i / (pts.length - 1);
    const d = norm(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]));
    const a = norm(cross(d, Math.abs(d[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1]));
    const b = cross(d, a);
    const r = radius(t);
    for (let j = 0; j < sides; j++) {
      const ang = (j / sides) * Math.PI * 2;
      const n = add(scale(a, Math.cos(ang)), scale(b, Math.sin(ang)));
      const q = add(pts[i], scale(n, r));
      g.pos.push(q[0], q[1], q[2]); g.nrm.push(n[0], n[1], n[2]); g.uv.push(u, part);
    }
  }
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < sides; j++) {
    const a = base + i * sides + j, b = base + i * sides + (j + 1) % sides;
    g.idx.push(a, a + sides, b, b, a + sides, b + sides);
  }
}

/** A coiled shell: a tube wound in a logarithmic spiral, growing a little over three times wider each turn. */
function addShell(g: Geo, sp: Species, sh: ShellSpec, detail: number): void {
  const L = sp.length;
  const turns = sh.turns, tMax = turns * Math.PI * 2, b = Math.log(3.2) / (Math.PI * 2);
  const rings = Math.round(60 + 90 * detail), sides = Math.round(10 + 8 * detail);
  const base = g.pos.length / 3;
  for (let i = 0; i <= rings; i++) {
    const th = 0.8 + (tMax - 0.8) * (i / rings);
    const k = Math.exp(b * (th - tMax));
    const r = sh.r * k, rho = r * 0.5, w = sh.width * k;
    const phi = -0.6 + (tMax - th);
    const rad: V3 = [Math.cos(phi), Math.sin(phi), 0];
    const c: V3 = [(sh.cx + rad[0] * r) * L, (sh.cy + rad[1] * r) * L, 0];
    for (let j = 0; j < sides; j++) {
      const ps = (j / sides) * Math.PI * 2;
      const q = add(c, add(scale(rad, Math.cos(ps) * rho * L), [0, 0, Math.sin(ps) * w * L]));
      const n = norm(add(scale(rad, Math.cos(ps) / rho), [0, 0, Math.sin(ps) / w]));
      g.pos.push(q[0], q[1], q[2]); g.nrm.push(n[0], n[1], n[2]); g.uv.push(0.5, PART.shell);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
    const a = base + i * sides + j, bb = base + i * sides + (j + 1) % sides;
    g.idx.push(a, bb, a + sides, bb, bb + sides, a + sides);
  }
}

export function buildCreature(gl: GL, sp: Species, detail: number): Mesh {
  const g: Geo = { pos: [], nrm: [], uv: [], idx: [] };
  addBody(g, sp, Math.round(14 + 18 * detail), Math.round(8 + 10 * detail));
  for (const f of sp.fins) addFin(g, sp, f);
  if (sp.shell) addShell(g, sp, sp.shell, detail);
  return mesh(gl, [
    { loc: 0, size: 3, data: new Float32Array(g.pos) },
    { loc: 1, size: 3, data: new Float32Array(g.nrm) },
    { loc: 2, size: 2, data: new Float32Array(g.uv) },
  ], new Uint32Array(g.idx));
}

// ---------------------------------------------------------------- shaders

const VS = (school: boolean) => `#version 300 es
${school ? '#define SCHOOL' : ''}
${COMMON}
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNrm;
layout(location = 2) in vec2 aUv;
#ifdef SCHOOL
layout(location = 4) in vec4 iPos;
layout(location = 5) in vec4 iDir;
layout(location = 6) in vec4 iCol;
#else
uniform mat4 uModel;
uniform float uPhase;
uniform float uBend;
#endif
uniform mat4 uViewProj;
uniform float uLen;
uniform vec4 uSwim;
out vec3 vLp;
out vec3 vLn;
out vec3 vWp;
out vec3 vN;
out vec2 vUv;
out float vVar;

vec3 swim(vec3 p, float u, float part, float t, float bend) {
  float style = uSwim.x;
  float A = uSwim.z * uLen;
  float ph = t * uSwim.y * 6.2831853;
  float env = 0.1 + 0.9 * u * u;
  if (part > 0.5 && part < 1.5) env = 1.0;
  float w = sin(ph - u * uSwim.w) * env * A;
  if (style < 0.5) p.y += w;
  else if (style < 1.5) p.z += w;
  else if (style < 2.5) {
    float span = clamp(abs(p.z) / (uLen * 0.9), 0.0, 1.6);
    p.y += sin(ph - u * uSwim.w - span * 0.9) * A * 1.3 * pow(span, 1.5);
    p.y += (abs(p.z) < uLen * 0.06 ? 1.0 : 0.0) * sin(ph * 2.0 - u * 6.0) * uLen * 0.01 * u;
  } else if (style < 3.5) {
    if (part > 1.5 && part < 2.5) {
      float front = step(0.0, p.x);
      float reach = abs(p.z) / uLen;
      float s = sin(ph + (1.0 - front) * 1.4);
      p.y += s * reach * uLen * (front * 0.55 + (1.0 - front) * 0.25);
      p.x += cos(ph) * reach * uLen * 0.25 * front;
    }
    p.y += sin(ph + 1.0) * uLen * 0.008;
  } else {
    if (part > 2.5 && part < 3.5) p.z += sin(ph) * abs(p.y) * 0.45;
    if (part > 3.5 && part < 4.5) {
      float reach = max(0.0, p.x / uLen - 0.45);
      p.y += sin(ph * 1.7 - p.x / uLen * 14.0) * uLen * 0.5 * reach * reach;
      p.z += cos(ph * 1.3 - p.x / uLen * 11.0 + p.z * 9.0) * uLen * 0.35 * reach * reach;
    }
    // drifters pulse: a slow swell, like a cell breathing or a shell jetting
    float pulse = 1.0 + sin(ph * 0.5) * 0.03 * step(part, 0.5);
    p.yz *= pulse;
    p.z += sin(ph * 0.3 - u * 2.0) * uLen * 0.01;
  }
  if (part > 1.5 && part < 2.5 && style < 1.5) p.y += sin(ph * 0.5 + 1.0) * abs(p.z) * 0.12;
  p.z += bend * p.x * p.x / uLen;
  return p;
}

void main() {
  float u = aUv.x, part = aUv.y;
#ifdef SCHOOL
  vec3 f = normalize(iDir.xyz);
  vec3 up = normalize(vec3(0.0, 1.0, 0.0) - f * f.y);
  vec3 side = cross(f, up);
  float s = iPos.w;
  vec3 lp = swim(aPos, u, part, uTime * iCol.z + iDir.w, iCol.y);
  vec3 wp = iPos.xyz + (f * lp.x + up * lp.y + side * lp.z) * s;
  vN = normalize(f * aNrm.x + up * aNrm.y + side * aNrm.z);
  vVar = iCol.x;
#else
  vec3 lp = swim(aPos, u, part, uTime + uPhase, uBend);
  vec3 wp = (uModel * vec4(lp, 1.0)).xyz;
  vN = normalize(mat3(uModel) * aNrm);
  vVar = 0.0;
#endif
  vLp = aPos / uLen;
  vLn = aNrm;
  vWp = wp;
  vUv = aUv;
  gl_Position = uViewProj * vec4(wp, 1.0);
}`;

const FS = `#version 300 es
${COMMON}
uniform vec3 uTopC;
uniform vec3 uBellyC;
uniform vec3 uAccentC;
uniform int uPattern;
uniform float uGlow;
uniform float uShine;
in vec3 vLp;
in vec3 vLn;
in vec3 vWp;
in vec3 vN;
in vec2 vUv;
in float vVar;
out vec4 outColor;

vec2 cells(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 9.0, d2 = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec2 o = hash2(i + g) * 0.8 + 0.1;
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  }
  return vec2(d1, d2);
}
float spot(vec2 p, float r) { return 1.0 - smoothstep(r * 0.75, r, cells(p).x); }

vec3 skin(vec3 lp, vec3 ln, float u, float part, out float emit, out float shine) {
  emit = 0.0;
  shine = uShine;
  float up = ln.y;
  float shade = smoothstep(-0.3, 0.35, up + lp.y * 3.0);
  vec3 c = mix(uBellyC, uTopC, shade);
  int p = uPattern;
  if (p == 1) {
    c = uTopC;
    float belly = smoothstep(0.15, -0.25, up) * (1.0 - smoothstep(0.52, 0.66, u));
    float flank = (1.0 - smoothstep(0.0, 0.025, abs(lp.y + 0.03 - (u - 0.6) * 0.3))) * step(0.56, u) * step(u, 0.76) * step(0.025, abs(lp.z));
    c = mix(c, uBellyC, max(belly, flank));
    vec2 e = vec2((u - 0.155) / 0.05, (lp.y - 0.03) / 0.017);
    float eye = (1.0 - smoothstep(0.75, 1.0, length(e))) * step(0.03, abs(lp.z));
    c = mix(c, uBellyC, eye);
    float saddle = (1.0 - smoothstep(0.0, 0.07, abs(u - 0.5))) * smoothstep(0.35, 0.85, up);
    c = mix(c, uAccentC, saddle * 0.6);
    if (part > 0.5 && part < 1.5) c = mix(uTopC, uBellyC, smoothstep(0.0, -0.6, ln.y) * 0.9);
    if (part > 2.5) c = uTopC;
  } else if (p == 2) {
    float s = spot(vec2(lp.x * 1.0, lp.y + lp.z) * 36.0, 0.22);
    float stripe = 1.0 - smoothstep(0.0, 0.04, abs(fract(lp.x * 11.0) - 0.5) - 0.44);
    c = mix(c, uAccentC, max(s, stripe * 0.5) * shade);
  } else if (p == 3) {
    float blaze = (1.0 - smoothstep(0.0, 0.03, abs(lp.y + 0.012 - sin(u * 6.0) * 0.012))) * step(0.15, u) * step(u, 0.72) * step(0.035, abs(lp.z));
    c = mix(c, uAccentC, blaze * 0.55);
  } else if (p == 4) {
    c *= 0.95 + 0.08 * vnoise(lp * 30.0);
    shine *= 1.3;
  } else if (p == 5 || p == 6 || p == 13) {
    float m = fbm(lp * (p == 5 ? 24.0 : 15.0));
    c = mix(c, uAccentC, smoothstep(0.52, 0.68, m) * (p == 5 ? 0.85 : 0.45));
    if (p == 13) c *= 0.8 + 0.3 * vnoise(vec3(lp.x * 90.0, lp.y * 7.0, lp.z * 7.0));
  } else if (p == 7 || p == 14) {
    float edge = smoothstep(-0.12, 0.12, up);
    c = mix(uBellyC, uTopC, edge);
    if (p == 7) {
      float patchT = smoothstep(0.38, 0.18, length(vec2((u - 0.26) * 2.2, abs(lp.z) - 0.36))) * edge;
      c = mix(c, uAccentC * 1.8, patchT * 0.55);
      float sp = spot(lp.xz * 9.0, 0.3) * (1.0 - edge) * step(u, 0.58);
      c = mix(c, uTopC * 1.4, sp * 0.8);
    } else {
      float sp = spot(lp.xz * 24.0, 0.26) * edge;
      c = mix(c, uAccentC, sp);
    }
  } else if (p == 8) {
    bool shell = u > 0.17 && u < 0.93 && part < 0.5 && up > -0.2;
    if (shell) {
      vec2 d = cells(vec2(lp.x, lp.z) * 13.0);
      float seam = 1.0 - smoothstep(0.0, 0.09, d.y - d.x);
      float streak = vnoise(vec3(lp.x * 40.0, lp.z * 40.0, 0.0));
      c = mix(uTopC * (0.75 + 0.6 * streak), mix(uTopC, vec3(0.42, 0.3, 0.16), 0.6), smoothstep(0.1, 0.5, d.x));
      c = mix(c, uAccentC, seam * 0.8);
      shine *= 1.6;
    } else {
      float sc = 1.0 - smoothstep(0.0, 0.12, cells(vec2(lp.x, lp.y + lp.z) * 40.0).y - cells(vec2(lp.x, lp.y + lp.z) * 40.0).x);
      c = mix(uBellyC, uAccentC * 2.0, sc * 0.5) * (up > 0.0 ? 0.75 : 1.0);
    }
  } else if (p == 10) {
    c *= 0.85 + 0.3 * fbm(lp * 18.0);
    shine *= 0.6;
  } else if (p == 11) {
    float bars = smoothstep(0.35, 0.5, abs(fract(lp.x * 22.0) - 0.5)) * smoothstep(0.3, -0.1, abs(lp.y) - 0.02) * step(0.2, u);
    c = mix(c, uAccentC, bars * 0.7);
    if (part > 2.5 && part < 3.5) { c = mix(uTopC * 1.5, uAccentC, spot(lp.xy * 30.0, 0.3)); emit = 0.15; }
    shine *= 1.6;
  } else if (p == 12) {
    if (part > 1.5 && part < 2.5) c = mix(uAccentC, uTopC, smoothstep(0.3, 0.9, fbm(lp * 20.0)) * 0.6);
    float grooves = (1.0 - smoothstep(0.1, 0.35, abs(fract(lp.z * 60.0) - 0.5))) * smoothstep(0.0, -0.6, up) * step(u, 0.45);
    c = mix(c, uTopC, grooves * 0.4);
  } else if (p == 20 || p == 22) {
    float stripe = 1.0 - smoothstep(0.0, 0.015, abs(lp.y - 0.008));
    c = mix(c, uAccentC, stripe * 0.6);
    if (p == 22) c = mix(c, uTopC * 0.4, spot(vec2(lp.x * 40.0, lp.y * 10.0), 0.25) * step(0.0, lp.y) * 0.5);
    shine *= 2.2;
  } else if (p == 21) {
    vec3 body = vVar < 0.5 ? vec3(1.0, 0.72, 0.08) : vec3(0.08, 0.22, 0.95);
    vec3 tail = vVar < 0.5 ? vec3(1.0, 0.85, 0.3) : vec3(1.0, 0.75, 0.1);
    c = mix(body, tail, step(0.82, u));
    c = mix(c, vec3(0.02, 0.03, 0.08), (1.0 - smoothstep(0.0, 0.03, abs(lp.y - 0.05 + (u - 0.4) * 0.2))) * step(0.5, vVar) * 0.8);
    shine *= 1.2;
  } else if (p == 23) {
    float dots = spot(vec2(lp.x * 70.0, (lp.y + 0.035) * 70.0), 0.32) * (1.0 - smoothstep(0.0, 0.012, abs(lp.y + 0.035)));
    emit = dots * 3.0;
  } else if (p == 24) {
    // trilobite: a head shield with crescent eyes, then ribbed segments split into three lobes
    float side = abs(lp.z);
    float axial = 1.0 - smoothstep(0.075, 0.095, side);
    float groove = 1.0 - smoothstep(0.0, 0.018, abs(side - 0.085));
    float seg = smoothstep(0.32, 0.5, abs(fract(lp.x * 26.0) - 0.5)) * step(0.18, u);
    c = mix(uTopC * 0.8, uAccentC, axial * 0.45 + seg * 0.25);
    c *= 1.0 - groove * 0.45 - seg * 0.2 * (1.0 - axial);
    float eye = (1.0 - smoothstep(0.0, 0.02, length(vec2((u - 0.1) * 1.4, side - 0.13)) - 0.02)) * step(0.0, ln.y);
    c = mix(c, vec3(0.05, 0.04, 0.03), eye * 0.85);
    if (ln.y < -0.2) c = uBellyC;
    shine *= 1.5;
  } else if (p == 30) {
    if (part > 5.5) {
      // ammonite shell: ribs that follow the coil, brown flame bands, and a mother-of-pearl sheen
      vec2 q = lp.xy - vec2(-0.16, 0.04);
      float ang = atan(q.y, q.x), rr = length(q);
      float ribs = 0.5 + 0.5 * sin(ang * 26.0 + log(rr + 0.01) * 3.0);
      float bands = smoothstep(0.55, 0.8, sin(ang * 7.0 + rr * 30.0 + sin(ang * 3.0)));
      c = mix(uTopC, uAccentC, bands * 0.75) * (0.78 + 0.3 * ribs);
      emit = 0.04 * ribs;
      shine *= 2.4;
    } else {
      c = mix(uBellyC, uAccentC, 0.4 + 0.4 * vnoise(lp * 40.0));
      if (part > 3.5 && part < 4.5) c = mix(uBellyC, uTopC, 0.3);
    }
  } else if (p == 31) {
    c = uTopC;
  } else if (p == 32) {
    // anomalocaris: banded back, see-through flaps with veins, black stalked eyes, orange spiny arms
    float bands = smoothstep(0.3, 0.5, abs(fract(lp.x * 20.0) - 0.5));
    c = mix(uTopC, uTopC * 0.6, bands * step(0.08, u));
    if (part > 1.5 && part < 2.5) { c = mix(uBellyC, uAccentC, 0.4); c *= 0.8 + 0.3 * smoothstep(0.85, 1.0, abs(sin(atan(lp.z, lp.x) * 30.0))); emit = 0.05; }
    if (part > 3.5 && part < 4.5) { c = uAccentC * (0.7 + 0.3 * sin(lp.x * 160.0)); shine *= 1.5; }
    float eye = 1.0 - smoothstep(0.02, 0.035, length(vec2((u - 0.05) * 1.0, abs(lp.z) - 0.085)));
    c = mix(c, vec3(0.02), eye * step(0.0, ln.y + 0.3));
  } else if (p == 33) {
    // dunkleosteus: a head of bony plates with dark seams and a shine like old bronze; mottled body behind
    if (u < 0.3) {
      vec2 d = cells(vec2(lp.x, lp.y + lp.z) * 11.0);
      float seam = 1.0 - smoothstep(0.0, 0.06, d.y - d.x);
      c = mix(uTopC * 1.25, uBellyC, smoothstep(0.1, -0.4, ln.y) * 0.6) * (0.9 + 0.2 * vnoise(lp * 50.0));
      c = mix(c, uAccentC, seam * 0.8);
      float jaw = 1.0 - smoothstep(0.0, 0.012, abs(lp.y + 0.02 - (0.08 - u) * 0.3));
      c = mix(c, vec3(0.9, 0.85, 0.7), jaw * step(u, 0.12) * 0.8);
      shine *= 2.6;
    } else {
      c *= 0.8 + 0.35 * fbm(lp * 16.0);
    }
    float eye = 1.0 - smoothstep(0.012, 0.022, length(vec2(u - 0.1, lp.y - 0.04)));
    c = mix(c, vec3(0.9, 0.8, 0.4), eye * step(0.04, abs(lp.z)));
  } else if (p == 34) {
    // coelacanth: deep blue with white blotches, and fleshy fin lobes
    float bl = smoothstep(0.62, 0.78, fbm(vec3(lp.x * 9.0, lp.y * 9.0, abs(lp.z) * 9.0) + 3.0));
    c = mix(uTopC, uAccentC, bl * 0.85) * (0.85 + 0.25 * vnoise(lp * 70.0));
    if (part > 1.5 && part < 2.5) c = mix(uBellyC, uTopC, 0.5);
    float eye = 1.0 - smoothstep(0.012, 0.022, length(vec2(u - 0.07, lp.y - 0.025)));
    c = mix(c, vec3(0.75, 0.85, 0.5), eye * step(0.03, abs(lp.z)));
    shine *= 1.4;
  } else if (p == 35) {
    // ichthyosaur: counter-shaded, faint stripes, and a huge eye ringed with bone
    float st = smoothstep(0.45, 0.5, abs(fract(lp.x * 9.0 + lp.y * 3.0) - 0.5)) * smoothstep(0.0, 0.5, ln.y);
    c = mix(c, uTopC * 0.7, st * 0.3);
    float e = length(vec2((u - 0.2) * 1.2, lp.y - 0.025));
    c = mix(c, uAccentC, (1.0 - smoothstep(0.024, 0.03, e)) * step(0.025, abs(lp.z)));
    c = mix(c, vec3(0.02), (1.0 - smoothstep(0.012, 0.016, e)) * step(0.025, abs(lp.z)));
    shine *= 1.3;
  } else if (p == 36) {
    // plesiosaur: dappled back, pale belly
    float dap = smoothstep(0.55, 0.7, fbm(lp * 22.0)) * smoothstep(-0.2, 0.4, ln.y);
    c = mix(c, uAccentC, dap * 0.6);
  } else if (p == 37) {
    // tiktaalik: rough scales, mottled olive, eyes on top of a flat head
    vec2 d = cells(vec2(lp.x * 60.0, (lp.y + lp.z) * 60.0));
    c *= 0.75 + 0.35 * smoothstep(0.0, 0.25, d.y - d.x);
    c = mix(c, uAccentC, smoothstep(0.6, 0.75, fbm(lp * 14.0)) * 0.5);
    float eye = 1.0 - smoothstep(0.01, 0.018, length(vec2(u - 0.09, abs(lp.z) - 0.04)));
    c = mix(c, vec3(0.85, 0.75, 0.3), eye * step(0.2, ln.y));
  } else if (p == 38) {
    // a freediver: dark wetsuit with a pale side stripe, bare face and hands, dark hair, a mask strap, a glossy monofin
    c = mix(uTopC, uBellyC, smoothstep(0.3, -0.3, ln.y));
    c = mix(c, vec3(0.55, 0.75, 0.85), (1.0 - smoothstep(0.0, 0.01, abs(lp.y))) * step(0.15, u) * step(u, 0.78) * 0.5);
    float head = step(u, 0.105);
    c = mix(c, uAccentC * (0.85 + 0.15 * ln.y), head);
    c = mix(c, vec3(0.07, 0.05, 0.04), head * smoothstep(0.0, 0.5, ln.y - ln.x * 0.6) * 0.95);
    c = mix(c, vec3(0.08, 0.1, 0.12), head * (1.0 - smoothstep(0.0, 0.008, abs(u - 0.035))) * step(-0.2, ln.y));
    if (part > 0.5 && part < 1.5) { c = mix(vec3(0.05, 0.2, 0.35), vec3(0.2, 0.65, 0.85), smoothstep(0.0, 0.25, abs(lp.z))); shine *= 2.5; }
    if (part > 1.5 && part < 2.5) c = mix(c, uAccentC, smoothstep(0.2, 0.12, lp.x));
  }
  return c;
}

void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  float emit, shine;
  vec3 albedo = skin(vLp, normalize(vLn), vUv.x, vUv.y, emit, shine);
  // skin that isn't plastic: fine wrinkles and scars bend the light and break up the colour a little
  vec3 bq = vLp * 46.0;
  vec3 bump = vec3(vnoise(bq), vnoise(bq + 7.3), vnoise(bq + 13.1)) - 0.5;
  n = normalize(n + bump * 0.22);
  albedo *= 0.9 + 0.2 * vnoise(vLp * 23.0 + 4.0);
  vec3 v = normalize(uCam - vWp);
  float ao = 0.55 + 0.45 * smoothstep(-1.0, 0.6, n.y);
  vec3 col = albedo * underwaterLight(vWp, n, ao);
  // in the dark deep the glow you hold lights the animals from your side, so they keep their shape
  float dark = 1.0 - uLight;
  float wrap = dot(n, v) * 0.5 + 0.5;
  col += albedo * mix(uMid, uAccent, 0.5) * (0.16 + 0.34 * dark) * wrap * wrap;
  vec3 h = normalize(uSunDir + v);
  float spec = pow(max(dot(n, h), 0.0), 40.0) * shine * uLight;
  float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  col += uTop * spec * 1.2 + water(-v) * fres * 0.12;
  // the water's light wraps round the silhouette
  col += mix(uTop, uAccent, 0.5 * dark) * fres * (0.22 + 0.4 * dark);
  col += uAccent * (emit * (0.7 + 0.6 * uBeat) + uGlow * fres);
  if (uPattern == 31) {
    // a living cell: you see through the membrane to a bright nucleus and drifting grains
    float facing = max(dot(n, v), 0.0);
    float grains = smoothstep(0.72, 0.9, vnoise(vLp * 26.0 + vec3(0.0, uTime * 0.4, 0.0)));
    col = uBellyC * 0.35 + uTopC * pow(1.0 - facing, 2.5) * 1.6;
    col += uAccentC * (pow(facing, 7.0) * 1.4 + grains * 0.35 * facing) * (0.75 + 0.5 * uBeat);
  }
  // animals stay a little clearer than the water around them, so they read from further away
  outColor = vec4(fogged(col, uCam + (vWp - uCam) * 0.72), 1.0);
}`;

// ---------------------------------------------------------------- swimmers

const STYLE = { vertical: 0, lateral: 1, wing: 2, paddle: 3, drift: 4 } as const;

/** Steers one animal from waypoint to waypoint around the camera, turning like an animal of its size would. */
export class Swimmer {
  pos: V3; dir: V3; speed: number; bend = 0; roll = 0;
  private target: V3; private retarget = 0; private yawRate = 0; boost = 1;
  /** Set by the group each frame: a nudge away from others, and how fast it feels like swimming. */
  push: V3 = [0, 0, 0]; pace = 1;
  /** A pass across the view: after reaching the target, swim on to this point. */
  private then: V3 | null = null;
  constructor(public sp: Species, private rnd: Rand, start: V3, dir: V3, public size = 1) {
    this.pos = start; this.dir = norm(dir); this.speed = sp.speed; this.target = start;
  }
  /** Picks a new place to swim to: a point around the camera, mostly in view. */
  choose(cam: V3, fwd: V3, yBand: number, near: number, far: number): void {
    const r = this.rnd;
    const yaw = Math.atan2(fwd[2], fwd[0]) + r.range(-1.3, 1.3);
    const d = r.range(near, far);
    this.target = [cam[0] + Math.cos(yaw) * d, yBand + r.range(-6, 6), cam[2] + Math.sin(yaw) * d];
    this.retarget = r.range(10, 22);
  }
  steer(to: V3, hurry = 1.4): void { this.target = to; this.retarget = 8; this.boost = hurry; this.then = null; }
  /** Swim through a then b: a slow pass in front of the camera. */
  pass(a: V3, b: V3): void { this.target = a; this.then = b; this.retarget = 14; this.boost = 1.25; }
  get passing(): boolean { return this.then !== null || this.boost > 1.1; }
  step(dt: number, cam: V3, fwd: V3, yBand: number, near: number, far: number): void {
    this.retarget -= dt;
    const toT = sub(this.target, this.pos);
    if (this.retarget <= 0 || len(toT) < this.sp.length * 1.5) {
      if (this.then) { this.target = this.then; this.then = null; this.retarget = 12; this.boost = 0.9; }
      else { this.choose(cam, fwd, yBand, near, far); this.boost = 1; }
    }
    let want = norm(sub(this.target, this.pos));
    if (this.push[0] || this.push[1] || this.push[2]) want = norm(add(want, this.push));
    // keep clear of the camera
    const away = sub(this.pos, cam);
    const dc = len(away);
    const clearance = this.then ? this.sp.length * this.size * 0.25 + 1.2 : this.sp.length * this.size * 0.6 + 2.5;
    if (dc < clearance * 2) want = norm(add(want, scale(norm(away), (clearance * 2 - dc) / clearance * 1.5)));
    // limit climbing and diving
    want[1] = clamp(want[1], -0.45, 0.45);
    want = norm(want);
    const turnRate = (this.speed / (this.sp.length * this.size * 1.6)) * 1.2;
    const c = cross(this.dir, want);
    const angle = Math.acos(clamp(dot(this.dir, want), -1, 1));
    const stepA = Math.min(angle, turnRate * dt);
    if (angle > 1e-4) {
      // rotate dir toward want by stepA (Rodrigues around the turn axis)
      const k = norm(c);
      const d = this.dir;
      const cosA = Math.cos(stepA), sinA = Math.sin(stepA);
      this.dir = norm(add(add(scale(d, cosA), scale(cross(k, d), sinA)), scale(k, dot(k, d) * (1 - cosA))));
    }
    const yaw = c[1] >= 0 ? stepA / Math.max(dt, 1e-3) : -stepA / Math.max(dt, 1e-3);
    this.yawRate += (yaw - this.yawRate) * Math.min(1, dt * 2);
    this.bend = clamp(-this.yawRate * 0.35, -0.35, 0.35);
    this.roll = clamp(this.yawRate * 0.5, -0.5, 0.5);
    const v = this.speed * (0.85 + 0.15 * Math.sin(performance.now() / 4000 + this.pos[0])) * this.boost * this.pace;
    this.pos = add(this.pos, scale(this.dir, v * dt));
  }
  model(): Float32Array {
    const f = this.dir;
    let up = norm(sub([0, 1, 0], scale(f, f[1])));
    let side = cross(f, up);
    const cr = Math.cos(this.roll), sr = Math.sin(this.roll);
    const up2 = add(scale(up, cr), scale(side, sr));
    side = cross(f, up2); up = up2;
    const s = this.size;
    return new Float32Array([f[0] * s, f[1] * s, f[2] * s, 0, up[0] * s, up[1] * s, up[2] * s, 0, side[0] * s, side[1] * s, side[2] * s, 0, this.pos[0], this.pos[1], this.pos[2], 1]);
  }
}

interface Pod { sp: Species; mesh: Mesh; leader: Swimmer; members: { sw: Swimmer; offset: V3; phase: number }[]; role: Voice; mind: Mind; look: number }

/** One group in the water and the part of the music it plays. */
export interface Group { id: string; voice: Voice; school: boolean }

interface School {
  sp: Species; mesh: Mesh; leader: Swimmer; n: number; ball: boolean; mind: Mind; look: number;
  pos: Float32Array; vel: Float32Array; off: Float32Array; phase: Float32Array; inst: Mesh;
  bufPos: Float32Array; bufDir: Float32Array; bufCol: Float32Array;
}

export interface Disturbance { p: V3; t: number; s: number }

export class Creatures {
  private hero: Program;
  private fish: Program;
  private pods: Pod[] = [];
  private schools: School[] = [];
  private rnd: Rand;
  /** The soundscape's layer levels and your trims: which part each group plays, and how loud. */
  private layers: Record<string, number> = {};
  private trims: Record<string, number> = {};
  /** The group you're holding, or -1. */
  selected = -1;
  /** The group under the mouse, or -1: it lights up to show it can be led. */
  hover = -1;
  /** Each group's light from its last note, 1 on the note and fading. */
  private flash: number[] = [];
  constructor(private gl: GL) {
    this.hero = program(gl, VS(false), FS, 'creature');
    this.fish = program(gl, VS(true), FS, 'school');
    this.rnd = new Rand(7);
  }

  get animals(): string[] { return this.pods.map((p) => p.sp.id); }

  /** Fills the water with today's animals and the realm's school fish. */
  populate(species: string[], schoolKind: string, schoolCount: number, cam: V3, fwd: V3, seed: number, detail: number): void {
    this.clear();
    this.rnd = new Rand(seed);
    const r = this.rnd;
    species.forEach((id, si) => {
      const sp = SPECIES[id];
      if (!sp) return;
      const m = buildCreature(this.gl, sp, detail);
      const yaw = Math.atan2(fwd[2], fwd[0]) + r.range(-0.8, 0.8);
      const dist = sp.length * 1.4 + r.range(10, 22);
      const start: V3 = [cam[0] + Math.cos(yaw) * dist, cam[1] + r.range(-4, 4), cam[2] + Math.sin(yaw) * dist];
      const leader = new Swimmer(sp, r, start, [-Math.sin(yaw), 0, Math.cos(yaw)], r.range(0.9, 1.1));
      leader.choose(cam, fwd, cam[1], sp.length + 8, sp.length * 2 + 30);
      const n = Math.round(r.range(sp.group[0], sp.group[1]));
      const members: Pod['members'] = [];
      for (let i = 1; i < n; i++) {
        const off: V3 = [-r.range(0.6, 2.2) * sp.length, r.range(-0.5, 0.5) * sp.length, r.sign() * r.range(0.5, 1.6) * sp.length];
        const sw = new Swimmer(sp, r, add(start, off), leader.dir, r.range(0.75, 1.05));
        members.push({ sw, offset: off, phase: r.range(0, 10) });
      }
      this.pods.push({ sp, mesh: m, leader, members, role: roleOf(sp, si === 0, false), mind: newMind(() => r.next()), look: 0 });
    });
    const ssp = SCHOOLS[schoolKind];
    if (ssp && schoolCount > 0) {
      const groups = schoolCount > 240 ? 4 : schoolCount > 120 ? 3 : schoolCount > 50 ? 2 : 1;
      for (let gi = 0; gi < groups; gi++) {
        const n = Math.floor(schoolCount / groups);
        const yaw = Math.atan2(fwd[2], fwd[0]) + r.range(-1.2, 1.2);
        const d = r.range(7, 17);
        const start: V3 = [cam[0] + Math.cos(yaw) * d, cam[1] + r.range(-3, 3), cam[2] + Math.sin(yaw) * d];
        const leader = new Swimmer({ ...ssp, length: 3 }, r, start, [Math.sin(yaw), 0, -Math.cos(yaw)]);
        leader.speed = ssp.speed;
        leader.choose(cam, fwd, cam[1], 8, 24);
        const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), off = new Float32Array(n * 3), phase = new Float32Array(n);
        const ball = r.next() < 0.45;
        for (let i = 0; i < n; i++) {
          // offsets on a loose ellipsoid; a bait ball rolls round its centre
          const a = r.range(0, Math.PI * 2), b = Math.acos(r.range(-1, 1)), rad = Math.cbrt(r.next());
          const R = ball ? 2.6 : 3.4;
          off[i * 3] = Math.sin(b) * Math.cos(a) * rad * R * (ball ? 1 : 2.2);
          off[i * 3 + 1] = Math.cos(b) * rad * R * 0.55;
          off[i * 3 + 2] = Math.sin(b) * Math.sin(a) * rad * R;
          pos[i * 3] = start[0] + off[i * 3]; pos[i * 3 + 1] = start[1] + off[i * 3 + 1]; pos[i * 3 + 2] = start[2] + off[i * 3 + 2];
          phase[i] = r.range(0, 20);
        }
        const fm = buildCreature(this.gl, ssp, 0);
        const bufPos = new Float32Array(n * 4), bufDir = new Float32Array(n * 4), bufCol = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) {
          bufCol[i * 4] = r.next(); bufCol[i * 4 + 2] = r.range(0.85, 1.2);
          bufPos[i * 4 + 3] = r.range(1.35, 2.05);
        }
        const inst = this.instanceMesh(fm, bufPos, bufDir, bufCol);
        this.schools.push({ sp: ssp, mesh: fm, leader, n, ball, mind: newMind(() => r.next()), look: 0, pos, vel, off, phase, inst, bufPos, bufDir, bufCol });
      }
    }
  }

  /** A second vertex array over the fish mesh's buffers, with per-fish data added. */
  private instanceMesh(base: Mesh, p: Float32Array, d: Float32Array, c: Float32Array): Mesh {
    const gl = this.gl;
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    for (const loc of [0, 1, 2]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, base.buffers[loc]);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, loc === 2 ? 2 : 3, gl.FLOAT, false, 0, 0);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, base.index!);
    const buffers: Record<number, WebGLBuffer> = {};
    for (const [loc, data] of [[4, p], [5, d], [6, c]] as [number, Float32Array][]) {
      const b = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0);
      gl.vertexAttribDivisor(loc, 1);
      buffers[loc] = b;
    }
    gl.bindVertexArray(null);
    return { vao, count: base.count, index: base.index, indexType: base.indexType, buffers };
  }

  /** Every group in the water, pods first, then schools, with the part each one plays now. */
  get groups(): Group[] {
    return [
      ...this.pods.map((p) => ({ id: p.sp.id, voice: voiceIn(p.role, this.layers), school: false })),
      ...this.schools.map((s) => ({ id: s.sp.id, voice: voiceIn('arp', this.layers), school: true })),
    ];
  }

  setMix(layers: Record<string, number>, trims: Record<string, number>): void { this.layers = layers; this.trims = trims; }

  private leaderOf(i: number): Swimmer | null {
    return i < this.pods.length ? this.pods[i]?.leader ?? null : this.schools[i - this.pods.length]?.leader ?? null;
  }

  /** How loud group i's part plays (your trim on it), 1 as composed. */
  levelOf(i: number): number {
    const g = this.groups[i];
    return g ? this.trims[g.voice] ?? 1 : 1;
  }

  /** Group i's mood now: what it feels like doing, which colours its part of the music. */
  moodOf(i: number): string {
    const g = i < this.pods.length ? this.pods[i] : this.schools[i - this.pods.length];
    return !g ? 'roam' : this.selected === i ? 'curious' : g.mind.mood;
  }

  /** How each part's animals feel and where they swim on screen, averaged over the groups that play it. */
  lives(viewProj: Float32Array | null): Lives {
    const sum: Partial<Record<Voice, { lift: number; pan: number; n: number }>> = {};
    this.groups.forEach((g, i) => {
      const s = viewProj ? this.screenOf(viewProj, i) : null;
      const a = (sum[g.voice] ??= { lift: 0, pan: 0, n: 0 });
      a.lift += MOOD_LIFT[this.moodOf(i)] ?? 1;
      a.pan += s ? Math.max(-1, Math.min(1, s.x)) : 0;
      a.n++;
    });
    const out: Lives = {};
    for (const [v, a] of Object.entries(sum)) out[v as Voice] = { lift: a!.lift / a!.n, pan: a!.pan / a!.n };
    return out;
  }

  /** Where group i is, for leading it. */
  groupPos(i: number): V3 | null { return this.leaderOf(i)?.pos ?? null; }

  /** Where group i is on screen (-1..1, y up) and how far its reach goes, or null when it is behind you. */
  screenOf(viewProj: Float32Array, i: number): { x: number; y: number; r: number } | null {
    const L = this.leaderOf(i);
    if (!L) return null;
    const p = L.pos, m = viewProj;
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    if (w < 0.5) return null;
    const x = (m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w;
    const y = (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w;
    if (Math.abs(x) > 1.2 || Math.abs(y) > 1.2) return null;
    const size = i < this.pods.length ? this.pods[i].sp.length * (1 + this.pods[i].members.length * 0.5) : 6;
    return { x, y, r: Math.max(0.16, Math.min(0.5, (size / w) * 0.9)) };
  }

  /** The group under a screen point (-1..1, y up), or -1: nearest on screen within reach of its size. */
  groupAt(viewProj: Float32Array, nx: number, ny: number): number {
    let best = -1, bd = 1e9;
    const n = this.pods.length + this.schools.length;
    for (let i = 0; i < n; i++) {
      const s = this.screenOf(viewProj, i);
      if (!s) continue;
      const d = Math.hypot(s.x - nx, s.y - ny);
      if (d < s.r && d / s.r < bd) { bd = d / s.r; best = i; }
    }
    return best;
  }

  /** A note of this part sounded: every group playing it lights up and surges. */
  note(voice: Voice): void { this.groups.forEach((g, i) => { if (g.voice === voice) this.flash[i] = 1; }); }
  flashOf(i: number): number { return this.flash[i] ?? 0; }

  /** Leads group i toward a point: it follows your finger. */
  lead(i: number, p: V3): void { this.leaderOf(i)?.steer(p, 1.7); }

  /** Sends the nearest animal toward a point you touched. */
  call(p: V3): void {
    let best: Swimmer | null = null, bd = 1e9;
    for (const pod of this.pods) { const d = len(sub(pod.leader.pos, p)); if (d < bd) { bd = d; best = pod.leader; } }
    if (best) best.steer(add(p, [this.rnd.range(-3, 3), this.rnd.range(-1, 1), this.rnd.range(-3, 3)]), 1.5);
  }

  private passIndex = 0;
  /** Index of the pod on its pass, for the camera to follow. */
  passing = -1;

  /** Brings the next animal on a slow pass close in front of the camera, so you see it up close. */
  flyby(f: Frame): void {
    if (!this.pods.length) return;
    const i = this.passIndex++ % this.pods.length;
    const pod = this.pods[i];
    const L = pod.sp.length;
    const d = Math.max(3, L * 0.7 + 1.6);
    const flat = norm([f.fwd[0], 0, f.fwd[2]]);
    const side = norm(cross(flat, [0, 1, 0]));
    const w = d * 0.85 + L * 0.6;
    const dir = this.rnd.next() < 0.5 ? 1 : -1;
    const y = Math.min(-1.6, f.cam[1] + f.fwd[1] * d + this.rnd.range(-0.6, 0.6));
    const mid = add(f.cam, scale(flat, d));
    const a: V3 = [mid[0] - side[0] * w * dir, y, mid[2] - side[2] * w * dir];
    const b: V3 = [mid[0] + side[0] * w * dir, y, mid[2] + side[2] * w * dir];
    // start just outside the edge of the view, so the pass begins at once and nobody sees the jump
    // slow drifters (the first cells, jellies) would take minutes to cross, so they appear already in view
    const slow = pod.sp.speed < 0.6;
    const start = slow ? add(mid, add(scale(side, -dir * w * 0.25), [0, this.rnd.range(-0.5, 0.5), 0])) : add(a, scale(side, -dir * 3));
    const shift = sub(start, pod.leader.pos);
    if (len(shift) > (slow ? 2 : 6)) {
      pod.leader.pos = start;
      pod.leader.dir = norm(sub(b, a));
      for (const m of pod.members) { m.sw.pos = add(m.sw.pos, shift); m.sw.dir = pod.leader.dir; }
    }
    pod.leader.pass(a, b);
    this.passing = i;
  }

  update(dt: number, f: Frame, disturb: Disturbance[]): void {
    const cam = f.cam, fwd = f.fwd;
    // animals keep to the height the camera looks at, so looking up toward the surface still shows them
    const band = Math.min(-1.5, cam[1] + fwd[1] * 12);
    if (this.passing >= 0 && !this.pods[this.passing]?.leader.passing) this.passing = -1;
    const groups: { leader: Swimmer; sp: Species; mind: Mind; look: number }[] = [...this.pods, ...this.schools];
    const fade = Math.exp(-dt * 3.5);
    for (let i = 0; i < groups.length; i++) this.flash[i] = (this.flash[i] ?? 0) * fade;
    groups.forEach((g, i) => this.live(g, i, dt, f, disturb));
    // pods keep their distance from each other
    for (let a = 0; a < this.pods.length; a++) {
      for (let b = a + 1; b < this.pods.length; b++) {
        const A = this.pods[a].leader, B = this.pods[b].leader;
        const d = sub(A.pos, B.pos), dd = len(d), room = (A.sp.length + B.sp.length) * 0.8 + 3;
        if (dd < room && dd > 1e-3) {
          const k = (1 - dd / room) * 1.5;
          A.push = add(A.push, scale(d, k / dd)); B.push = add(B.push, scale(d, -k / dd));
        }
      }
    }
    for (const pod of this.pods) {
      const sp = pod.sp;
      pod.leader.step(dt, cam, fwd, band, sp.length + 6, sp.length * 2 + 34);
      for (const m of pod.members) {
        // followers keep their place beside the leader, with a little lag
        const L = pod.leader;
        const up: V3 = [0, 1, 0];
        const side = norm(cross(L.dir, up));
        const want = add(L.pos, add(add(scale(L.dir, m.offset[0]), scale(up, m.offset[1] + Math.sin(f.time * 0.3 + m.phase) * 0.3)), scale(side, m.offset[2])));
        const to = sub(want, m.sw.pos);
        const dist = len(to);
        const dir = norm(add(scale(L.dir, 2), scale(to, 1 / Math.max(1, sp.length))));
        m.sw.dir = norm(add(scale(m.sw.dir, 0.95), scale(dir, 0.05)));
        m.sw.pos = add(m.sw.pos, add(scale(m.sw.dir, L.speed * dt * (0.9 + clamp(dist / (sp.length * 4), 0, 0.6))), scale(to, dt * 0.15)));
        m.sw.bend = L.bend; m.sw.roll = L.roll;
      }
    }
    for (const s of this.schools) this.stepSchool(s, dt, f, disturb);
  }

  /** One group's mood for this frame: how lively its part is, the beat, whether it is tired or wants a look at you. */
  private live(g: { leader: Swimmer; sp: Species; mind: Mind; look: number }, i: number, dt: number, f: Frame, disturb: Disturbance[]): void {
    const L = g.leader, lv = this.levelOf(i);
    L.push = [0, 0, 0];
    const held = this.selected === i || (i < this.pods.length && this.passing === i);
    const changed = held ? false : think(g.mind, dt, () => this.rnd.next(), L.boost);
    const mood = held ? 'roam' : g.mind.mood;
    // a muted part swims slowly; a loud one is livelier and surges a little on the beat
    // a hushed part all but stops; each of its notes gives the group a little surge
    const lively = lv < 0.05 ? 0.25 : 0.8 + 0.2 * Math.min(2, lv);
    L.pace = lively * (mood === 'rest' ? 0.4 : 1) * (1 + 0.12 * f.beat * Math.min(2, lv)) * (1 + 0.3 * this.flashOf(i));
    if (mood === 'curious') {
      g.look -= dt;
      if (changed || g.look <= 0) { L.steer(this.lookPoint(f, g.sp.length), 0.9); g.look = 5; }
    } else if (mood === 'rest' && changed) {
      // sink a little and drift on ahead
      L.steer(add(L.pos, add(scale(L.dir, g.sp.length * 2 + 6), [0, -2, 0])), 0.6);
    } else if (mood === 'roam' && !held && i < this.pods.length) {
      // now and then a roaming pod falls in behind another group for a while, so the sea has company in it
      g.look -= dt;
      if (g.look <= 0) {
        g.look = 9 + this.rnd.range(0, 9);
        const n = this.pods.length + this.schools.length;
        const j = Math.floor(this.rnd.range(0, n));
        const other = j !== i ? this.leaderOf(j) : null;
        if (other && this.rnd.next() < 0.45) {
          const gap = g.sp.length + other.sp.length + 4;
          L.steer(add(other.pos, add(scale(other.dir, -gap), [this.rnd.range(-2, 2), this.rnd.range(-1, 1), this.rnd.range(-2, 2)])), 1.1);
        }
      }
    }
    if (held) return;
    // a touch in the water: small animals dart away from it, big ones turn to see what it was
    for (const d of disturb) {
      const age = f.time - d.t;
      if (age < 0 || age > 0.25) continue;
      const to = sub(d.p, L.pos), dd = len(to);
      const reach = (10 + g.sp.length * 2) * d.s;
      if (dd > reach || dd < 1e-3) continue;
      if (g.sp.length < 2.5) L.steer(add(L.pos, scale(to, -(g.sp.length * 3 + 8) / dd)), 2.2);
      else L.steer(add(d.p, scale(to, -(g.sp.length + 3) / dd)), 1.0);
      g.look = 6;
    }
  }

  /** A spot just in front of you, a little to one side, for a curious animal to come and look. */
  private lookPoint(f: Frame, size: number): V3 {
    const flat = norm([f.fwd[0], 0, f.fwd[2]]);
    const side = norm(cross(flat, [0, 1, 0]));
    const d = size * 0.9 + 5;
    const p = add(add(f.cam, scale(flat, d)), scale(side, this.rnd.range(-0.5, 0.5) * d));
    return [p[0], Math.min(-1.6, f.cam[1] + this.rnd.range(-1, 1)), p[2]];
  }

  private stepSchool(s: School, dt: number, f: Frame, disturb: Disturbance[]): void {
    const L = s.leader;
    // school fish keep clear of the big animals: the school turns away and fish near one scatter
    const big = this.pods.filter((p) => p.sp.length >= 3).map((p) => ({ p: p.leader.pos, R: p.sp.length * 0.8 + 5 }));
    for (const b of big) {
      const d = sub(L.pos, b.p), dd = len(d);
      if (dd < b.R * 1.6 && dd > 1e-3) L.push = add(L.push, scale(d, (1 - dd / (b.R * 1.6)) * 2 / dd));
    }
    L.step(dt, f.cam, f.fwd, Math.min(-1.5, f.cam[1] + f.fwd[1] * 10), 7, 26);
    const fw = L.dir, up: V3 = [0, 1, 0], side = norm(cross(fw, up));
    const t = f.time;
    const spin = s.ball ? t * 0.35 : 0;
    const cs = Math.cos(spin), sn = Math.sin(spin);
    const k = 1 - Math.exp(-dt * 2.2), damp = Math.exp(-dt * 1.5);
    for (let i = 0; i < s.n; i++) {
      const i3 = i * 3;
      const tight = 1 - 0.12 * f.beat;
      let ox = s.off[i3] * tight, oy = s.off[i3 + 1] * tight, oz = s.off[i3 + 2] * tight;
      if (s.ball) { const x = ox * cs - oz * sn, z = ox * sn + oz * cs; ox = x; oz = z; }
      oy += Math.sin(t * 0.7 + s.phase[i]) * 0.25;
      const wx = L.pos[0] + fw[0] * ox + up[0] * oy + side[0] * oz;
      const wy = L.pos[1] + fw[1] * ox + up[1] * oy + side[1] * oz;
      const wz = L.pos[2] + fw[2] * ox + up[2] * oy + side[2] * oz;
      let vx = s.vel[i3] * damp + (wx - s.pos[i3]) * k * 3;
      let vy = s.vel[i3 + 1] * damp + (wy - s.pos[i3 + 1]) * k * 3;
      let vz = s.vel[i3 + 2] * damp + (wz - s.pos[i3 + 2]) * k * 3;
      for (const b of big) {
        const dx = s.pos[i3] - b.p[0], dy = s.pos[i3 + 1] - b.p[1], dz = s.pos[i3 + 2] - b.p[2];
        const dd = Math.hypot(dx, dy, dz);
        if (dd < b.R && dd > 1e-3) {
          const push = (1 - dd / b.R) * 9 * dt;
          vx += (dx / dd) * push; vy += (dy / dd) * push; vz += (dz / dd) * push;
        }
      }
      for (const d of disturb) {
        const age = t - d.t;
        if (age > 3) continue;
        const dx = s.pos[i3] - d.p[0], dy = s.pos[i3 + 1] - d.p[1], dz = s.pos[i3 + 2] - d.p[2];
        const dd = Math.hypot(dx, dy, dz);
        const R = 6 * d.s;
        if (dd < R && dd > 1e-3) {
          const push = (1 - dd / R) * 14 * d.s * Math.exp(-age * 1.5) * dt;
          vx += (dx / dd) * push; vy += (dy / dd) * push; vz += (dz / dd) * push;
        }
      }
      s.vel[i3] = vx; s.vel[i3 + 1] = vy; s.vel[i3 + 2] = vz;
      s.pos[i3] += vx * dt; s.pos[i3 + 1] += vy * dt; s.pos[i3 + 2] += vz * dt;
      const sp = Math.hypot(vx, vy, vz);
      // fish face where they swim; when nearly still they face the school's way
      const blend = clamp(sp / (L.speed + 0.1));
      const dx = fw[0] * (1 - blend) + (vx / (sp || 1)) * blend, dy = (fw[1] * (1 - blend) + (vy / (sp || 1)) * blend) * 0.6;
      const dz = fw[2] * (1 - blend) + (vz / (sp || 1)) * blend;
      s.bufPos[i * 4] = s.pos[i3]; s.bufPos[i * 4 + 1] = s.pos[i3 + 1]; s.bufPos[i * 4 + 2] = s.pos[i3 + 2];
      s.bufDir[i * 4] = dx; s.bufDir[i * 4 + 1] = dy; s.bufDir[i * 4 + 2] = dz; s.bufDir[i * 4 + 3] = s.phase[i];
      s.bufCol[i * 4 + 1] = L.bend * 0.5;
      s.bufCol[i * 4 + 2] = 0.9 + clamp(sp / (L.speed + 0.1), 0, 2) * 0.5;
    }
    update(this.gl, s.inst, 4, s.bufPos);
    update(this.gl, s.inst, 5, s.bufDir);
    update(this.gl, s.inst, 6, s.bufCol);
  }

  private setSpecies(p: Program, sp: Species, glow: number): void {
    const gl = this.gl;
    gl.uniform1f(p.u.uLen, sp.length);
    gl.uniform4f(p.u.uSwim, STYLE[sp.swim], sp.freq, sp.amp, sp.wave);
    gl.uniform3fv(p.u.uTopC, hex(sp.top));
    gl.uniform3fv(p.u.uBellyC, hex(sp.belly));
    gl.uniform3fv(p.u.uAccentC, hex(sp.accent));
    gl.uniform1i(p.u.uPattern, sp.pattern);
    gl.uniform1f(p.u.uGlow, glow);
    gl.uniform1f(p.u.uShine, sp.pattern >= 20 ? 1.0 : 0.6);
  }

  render(f: Frame, glow: number): void {
    const gl = this.gl;
    gl.disable(gl.CULL_FACE);
    let p = this.hero;
    p.use(); applyCommon(gl, p, f);
    const glowOf = (i: number) => {
      const lv = this.levelOf(i);
      // a hushed part goes dark; a note lights its group; the one under the mouse or the finger shines
      if (lv < 0.05) return glow * 0.04 + (this.selected === i ? 0.5 : this.hover === i ? 0.3 : 0);
      return glow * (0.6 + 0.4 * Math.min(2, lv)) + 1.4 * this.flashOf(i) + (this.selected === i ? 1.2 : this.hover === i ? 0.6 : 0);
    };
    for (const [pi, pod] of this.pods.entries()) {
      this.setSpecies(p, pod.sp, glowOf(pi));
      for (const sw of [pod.leader, ...pod.members.map((m) => m.sw)]) {
        gl.uniformMatrix4fv(p.u.uModel, false, sw.model());
        gl.uniform1f(p.u.uPhase, (sw.pos[0] * 0.37) % 10);
        gl.uniform1f(p.u.uBend, sw.bend);
        draw(gl, pod.mesh, gl.TRIANGLES);
      }
    }
    p = this.fish;
    p.use(); applyCommon(gl, p, f);
    for (const [si, s] of this.schools.entries()) {
      this.setSpecies(p, s.sp, glowOf(this.pods.length + si));
      draw(gl, s.inst, gl.TRIANGLES, s.n);
    }
  }

  /** Where the main animal is, for the camera to glance at. */
  heroPos(): V3 | null { return this.pods[this.passing >= 0 ? this.passing : 0]?.leader.pos ?? null; }

  clear(): void {
    const gl = this.gl;
    for (const p of this.pods) freeMesh(gl, p.mesh);
    for (const s of this.schools) {
      for (const loc of [4, 5, 6]) gl.deleteBuffer(s.inst.buffers[loc]);
      gl.deleteVertexArray(s.inst.vao);
      freeMesh(gl, s.mesh);
    }
    this.pods = []; this.schools = [];
  }
}
