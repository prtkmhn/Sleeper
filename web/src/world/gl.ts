// Tide: Lull's own 3D engine for the water world. This file wraps the WebGL2 calls the rest of the engine needs:
// shader programs with cached uniform locations, vertex arrays, and render targets for the bloom chain.

export const units = { uStaticDepth: 8, uMovingDepth: 9, uRelief: 10, uWaves: 11, uShafts: 12, uNoise: 13, uTide: 14, uSkin: 5, uBump: 6 };

export type GL = WebGL2RenderingContext;

export interface Program {
  prog: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null>;
  use(): void;
}

function compile(gl: GL, type: number, src: string): WebGLShader {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  return sh;
}

function check(gl: GL, sh: WebGLShader, src: string, name: string) {
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) ?? '';
    const lines = src.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n');
    throw new Error(`Shader ${name} did not compile: ${log}\n${lines.slice(0, 4000)}`);
  }
}

// Bake the signed hash lattice once. The fragment shader keeps the same
// smoothstep interpolation, but one filtered sample replaces eight hashes.
export function noiseLattice(gl: GL) {
  const size = 128;
  const bytes = new Uint8Array(size ** 3);
  const axis = new Float32Array(size);
  const f = Math.fround;
  for (let i=0; i<size; i++) {
    const x = f(f((i < size/2 ? i : i-size) * f(.3183099)) + f(.1));
    axis[i] = (x-Math.floor(x))*17;
  }
  let at=0;
  for (const z of axis) for (const y of axis) for (let i=0; i<size; i++) {
    const x=axis[i];
    const h=f(f(f(x*y)*z)*f(f(x+y)+z));
    bytes[at++]=Math.round((h-Math.floor(h))*255);
  }
  const tex=gl.createTexture();
  gl.activeTexture(gl.TEXTURE0+units.uNoise);
  gl.bindTexture(gl.TEXTURE_3D,tex);
  gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texImage3D(gl.TEXTURE_3D,0,gl.R8,size,size,size,0,gl.RED,gl.UNSIGNED_BYTE,bytes);
  gl.activeTexture(gl.TEXTURE0);
  return tex;
}

interface Pending {
  prog: WebGLProgram;
  finish(): void;
}
const queues = new WeakMap<GL, Pending[]>();

// Submit an entire wave of links before any status or uniform query.
export function linkBatch(gl: GL) {
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  const jobs: Pending[] = [];
  queues.set(gl, jobs);
  return async (waiting?: () => void) => {
    queues.delete(gl);
    gl.flush();
    if (parallel) {
      while (jobs.some(job => !gl.getProgramParameter(job.prog, parallel.COMPLETION_STATUS_KHR))) {
        if (gl.isContextLost()) throw new Error('context-lost');
        waiting?.();
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
      }
    }
    for (const job of jobs) job.finish();
  };
}

/** Builds a program; every `uniform` declared in either stage gets its location looked up once. */
export function program(gl: GL, vs: string, fs: string, name: string): Program {
  const prog = gl.createProgram()!;
  const vert = compile(gl, gl.VERTEX_SHADER, vs);
  const frag = compile(gl, gl.FRAGMENT_SHADER, fs);
  gl.attachShader(prog, vert);
  gl.attachShader(prog, frag);
  gl.linkProgram(prog);
  const u: Program['u'] = {};
  const finish = () => {
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      check(gl, vert, vs, name + '.vs');
      check(gl, frag, fs, name + '.fs');
      throw new Error(`Program ${name} did not link: ${gl.getProgramInfoLog(prog)}`);
    }
    gl.deleteShader(vert);
    gl.deleteShader(frag);
    bindUniforms(gl,prog,u);
  };
  const queue = queues.get(gl);
  if (queue) queue.push({prog, finish});
  else finish();
  return { prog, u, use: () => gl.useProgram(prog) };
}

function bindUniforms(gl: GL, prog: WebGLProgram, u: Program['u']) {
  const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) as number;
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(prog, i)!;
    const key = info.name.replace(/\[0\]$/, '');
    u[key] = gl.getUniformLocation(prog, info.name);
  }
  for (const [name, unit] of Object.entries(units)) {
    if (!u[name]) continue;
    gl.useProgram(prog);
    gl.uniform1i(u[name], unit);
  }
}

export interface Attr { loc: number; size: number; data: Float32Array; divisor?: number; dynamic?: boolean }

export interface Mesh {
  vao: WebGLVertexArrayObject;
  count: number;
  index?: WebGLBuffer;
  indexType: number;
  buffers: Record<number, WebGLBuffer>;
}

/** Uploads vertex attributes (and optional indices) into one vertex array. */
export function mesh(gl: GL, attrs: Attr[], indices?: Uint32Array | Uint16Array): Mesh {
  const vao = gl.createVertexArray()!;
  gl.bindVertexArray(vao);
  const buffers: Record<number, WebGLBuffer> = {};
  let count = 0;
  for (const a of attrs) {
    const b = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, a.data, a.dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    gl.enableVertexAttribArray(a.loc);
    gl.vertexAttribPointer(a.loc, a.size, gl.FLOAT, false, 0, 0);
    if (a.divisor) gl.vertexAttribDivisor(a.loc, a.divisor);
    else count = a.data.length / a.size;
    buffers[a.loc] = b;
  }
  let index: WebGLBuffer | undefined;
  let indexType = 0;
  if (indices) {
    index = gl.createBuffer()!;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    count = indices.length;
    indexType = indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
  }
  gl.bindVertexArray(null);
  return { vao, count, index, indexType, buffers };
}

/** Replaces the data of one attribute buffer (for per-frame instance data). */
export function update(gl: GL, m: Mesh, loc: number, data: Float32Array, count?: number): void {
  gl.bindBuffer(gl.ARRAY_BUFFER, m.buffers[loc]);
  if (count === undefined) gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  else gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count);
}

export function draw(gl: GL, m: Mesh, mode: number, instances = 0): void {
  gl.bindVertexArray(m.vao);
  if (m.index) {
    if (instances > 0) gl.drawElementsInstanced(mode, m.count, m.indexType, 0, instances);
    else gl.drawElements(mode, m.count, m.indexType, 0);
  } else if (instances > 0) gl.drawArraysInstanced(mode, 0, m.count, instances);
  else gl.drawArrays(mode, 0, m.count);
}

export function freeMesh(gl: GL, m: Mesh): void {
  for (const b of Object.values(m.buffers)) gl.deleteBuffer(b);
  if (m.index) gl.deleteBuffer(m.index);
  gl.deleteVertexArray(m.vao);
}

export interface Target { fb: WebGLFramebuffer; tex: WebGLTexture; depth?: WebGLRenderbuffer; depthTex?: WebGLTexture; w: number; h: number }

export function target(gl: GL, w: number, h: number, hdr: boolean, withDepth: boolean): Target {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  if (hdr) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fb = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  let depthTex: WebGLTexture | undefined;
  if (withDepth) {
    depthTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, depthTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTex, 0);
  }
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (!ok) { freeTarget(gl, { fb, tex, depthTex, w, h }); throw new Error('framebuffer'); }
  return { fb, tex, depthTex, w, h };
}

export function freeTarget(gl: GL, t: Target): void {
  gl.deleteFramebuffer(t.fb); gl.deleteTexture(t.tex);
  if (t.depthTex) gl.deleteTexture(t.depthTex);
  if (t.depth) gl.deleteRenderbuffer(t.depth);
}

/** A single triangle that covers the screen; the vertex shader makes it from gl_VertexID. */
export const FULLSCREEN_VS = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;
