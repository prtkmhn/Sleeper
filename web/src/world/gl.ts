// Tide: Lull's own 3D engine for the water world. This file wraps the WebGL2 calls the rest of the engine needs:
// shader programs with cached uniform locations, vertex arrays, and render targets for the bloom chain.

export const units = { uStaticDepth: 8, uMovingDepth: 9, uRelief: 10, uWaves: 11, uShafts: 12 };

export type GL = WebGL2RenderingContext;

export interface Program {
  prog: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null>;
  use(): void;
}

function compile(gl: GL, type: number, src: string, name: string): WebGLShader {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) ?? '';
    const lines = src.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n');
    throw new Error(`Shader ${name} did not compile: ${log}\n${lines.slice(0, 4000)}`);
  }
  return sh;
}

/** Builds a program; every `uniform` declared in either stage gets its location looked up once. */
export function program(gl: GL, vs: string, fs: string, name: string): Program {
  const prog = gl.createProgram()!;
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, vs, name + '.vs'));
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, fs, name + '.fs'));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(`Program ${name} did not link: ${gl.getProgramInfoLog(prog)}`);
  const u: Record<string, WebGLUniformLocation | null> = {};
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
  return { prog, u, use: () => gl.useProgram(prog) };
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
