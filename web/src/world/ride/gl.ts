// The few drawing tools the ride needs, on its own canvas.
import { clamp, mix } from './sky';

export type GL = WebGL2RenderingContext;
export type Value = number | readonly number[] | Float32Array | WebGLTexture;
/** `u`: where each value goes, its kind, and for textures the unit it looks at. The third is what a value every shader knows was last. */
export interface Paint { p: WebGLProgram; u: Record<string, [WebGLUniformLocation | null, number, (number[] | number)?]>; bound: (WebGLTexture | undefined)[] }
export interface Target { tex: WebGLTexture; fb: WebGLFramebuffer; w: number; h: number }

const HEAD = '#version 300 es\nprecision highp float;precision highp sampler2D;precision highp sampler3D;\n';
export const nextFrame = () => new Promise<void>((r) => { requestAnimationFrame(() => r()); });

/** Hands every shader to the driver at once and waits without holding up the page, where the browser allows it. */
export async function compile<K extends string>(gl: GL, sources: Record<K, [string, string]>): Promise<Record<K, Paint>> {
  const ready = gl.getExtension('KHR_parallel_shader_compile'), out = {} as Record<K, Paint>;
  // Shared passes (the same quad or gait with another fragment stage)
  // may attach the same compiled shader to multiple linked programs.
  const stages = new Map<string, WebGLShader>();
  const jobs = (Object.keys(sources) as K[]).map((name) => {
    const p = gl.createProgram()!, shaders = ([gl.VERTEX_SHADER, gl.FRAGMENT_SHADER] as const).map((type, i) => {
      const source = sources[name][i], key = i + source;
      let o = stages.get(key);
      if (!o) {
        o = gl.createShader(type)!;
        gl.shaderSource(o, HEAD + source);
        gl.compileShader(o);
        stages.set(key, o);
      }
      gl.attachShader(p, o);
      return o;
    });
    gl.linkProgram(p);
    return { name, p, shaders };
  });
  for (const { name, p, shaders } of jobs) {
    while (ready && !gl.isContextLost() && !gl.getProgramParameter(p, ready.COMPLETION_STATUS_KHR)) await nextFrame();
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`ride ${name}: ${gl.isContextLost() ? 'lost' : gl.getProgramInfoLog(p) || shaders.map((o) => gl.getShaderInfoLog(o)).join()}`);
    const u: Paint['u'] = {};
    let unit = 0;
    gl.useProgram(p);
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number; i < n; i++) {
      const a = gl.getActiveUniform(p, i)!, name = a.name.replace('[0]', ''), at = gl.getUniformLocation(p, a.name), flat = a.type === gl.SAMPLER_2D;
      u[name] = [at, a.type, flat ? name === 'N' ? GRAIN : unit++ : undefined];
      if (flat) gl.uniform1i(at, u[name][2] as number);
    }
    shaders.forEach((o) => gl.detachShader(p, o));
    out[name] = { p, u, bound: boundOf(gl) };
  }
  for (const stage of stages.values()) gl.deleteShader(stage);
  return out;
}

/** The noise has a place of its own, so it is handed over once for a whole picture. */
const GRAIN = 7;
/** What every shader knows. It is the same for a whole picture, and most of it for many, so it is only told again when it changed.
 *  Everything else is told every time: a part of the world may set those by hand. */
const COMMONS = new Set('asp F V cam T go night sun top hor sunc lit shade song lamp sat look snd N3 wind iris look3 eye lamps reach dry fine arc bow most'.split(' '));
const holding = new WeakMap<GL, (WebGLTexture | undefined)[]>();
const boundOf = (gl: GL) => { let b = holding.get(gl); if (!b) holding.set(gl, b = []); return b; };
/** Somebody else may have used the units of the textures. */
export const forget = (gl: GL) => { boundOf(gl).length = 0; };
export function bind(gl: GL, unit: number, t: WebGLTexture): void { const b = boundOf(gl); if (b[unit] === t) return; b[unit] = t; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); }

/** Sets a shader ready with these values, the later ones over the earlier ones. */
export function use(gl: GL, q: Paint, ...all: Record<string, Value>[]): void {
  gl.useProgram(q.p);
  for (const vals of all) for (const k in vals) {
    const u = q.u[k], v = vals[k];
    if (!u) continue;
    const [at, type] = u;
    if (type === gl.SAMPLER_2D) { const unit = u[2] as number; if (q.bound[unit] !== v) bind(gl, unit, v as WebGLTexture); continue; }
    if (COMMONS.has(k)) {
      const was = u[2];
      if (typeof v === 'number') { if (was === v) continue; u[2] = v; }
      else { const w = v as number[]; if (was === undefined) u[2] = Array.from(w); else { const o = was as number[]; let same = true; for (let i = 0; i < w.length; i++) if (o[i] !== w[i]) { same = false; o[i] = w[i]; } if (same) continue; } }
    }
    if (type === gl.SAMPLER_3D) gl.uniform1i(at, v as number);
    else if (type === gl.FLOAT) gl.uniform1f(at, v as number);
    else if (type === gl.FLOAT_VEC2) gl.uniform2fv(at, v as number[]);
    else if (type === gl.FLOAT_VEC3) gl.uniform3fv(at, v as number[]);
    else if (type === gl.FLOAT_VEC4) gl.uniform4fv(at, v as number[]);
    else if (type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(at, false, v as number[]);
  }
}

/** Where the clouds are drawn, small and soft. */
export function target(gl: GL, w: number, h: number, half: boolean): Target {
  w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
  const tex = gl.createTexture()!, fb = gl.createFramebuffer()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, half ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  return { tex, fb, w, h };
}

/** What the sky is made of: r and g two soft clouds, b round puffs, a grain. Made in slices, so the page never stands still. */
export async function clouds(gl: GL, /** Hands over the same numbers, for whoever has to know the floor. */ keep?: (a: Float32Array) => void): Promise<WebGLTexture> {
  const n = 256, a = new Float32Array(n * n * 4);
  let seed = 5;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296, L = Float32Array.from({ length: 65536 }, rnd);
  const soft = (o: number, x: number, y: number, c: number) => {
    const X = x * c / n, Y = y * c / n, i = X | 0, j = Y | 0;
    let f = X - i, g = Y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
    const k = (u: number, v: number) => L[(o + (u % c) * 157 + (v % c) * 311) & 65535];
    return mix(mix(k(i, j), k(i + 1, j), f), mix(k(i, j + 1), k(i + 1, j + 1), f), g);
  };
  const puff = (o: number, x: number, y: number, c: number) => {
    const X = x * c / n, Y = y * c / n, i = X | 0, j = Y | 0;
    let d = 9;
    for (let u = -1; u < 2; u++) for (let v = -1; v < 2; v++) {
      const k = (o + ((i + u + c) % c) * 157 + ((j + v + c) % c) * 311) & 65535, dx = i + u + L[k] - X, dy = j + v + L[(k + 7919) & 65535] - Y;
      d = Math.min(d, dx * dx + dy * dy);
    }
    return 1 - Math.sqrt(d);
  };
  let since = performance.now();
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let r = 0, g = 0, w = .5;
      for (let c = 4, o = 0; c <= 64; c *= 2, o += 977) { r += w * soft(o, x, y, c); g += w * soft(o + 30011, x, y, c); w /= 2; }
      const i = (y * n + x) * 4;
      a[i] = (r - .48) * 1.7 + .5; a[i + 1] = (g - .48) * 1.7 + .5;
      a[i + 2] = .62 * puff(50, x, y, 8) + .27 * puff(4000, x, y, 16) + .13 * puff(9000, x, y, 32);
      a[i + 3] = rnd();
    }
    if (performance.now() - since > 12) { await nextFrame(); since = performance.now(); }
  }
  keep?.(a);
  const t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, n, n, 0, gl.RGBA, gl.FLOAT, a);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  return t;
}

/** The turn of a body: about its own height, then tipped nose up, then rolled to a side. Column by column. */
export function turn(yaw: number, nod: number, roll: number): number[] {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cn = Math.cos(nod), sn = Math.sin(nod), cr = Math.cos(roll), sr = Math.sin(roll), out: number[] = [];
  for (const [x, y, z] of [[cy, 0, -sy], [0, 1, 0], [sy, 0, cy]]) {
    const Y = y * cn - z * sn, Z = y * sn + z * cn;
    out.push(x * cr - Y * sr, x * sr + Y * cr, Z);
  }
  return out;
}
export const apply = (m: number[], v: readonly number[]) => [0, 1, 2].map((i) => m[i] * v[0] + m[i + 3] * v[1] + m[i + 6] * v[2]);
export { clamp };
