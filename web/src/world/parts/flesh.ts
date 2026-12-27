// Skin for the sculpted animals. Its colour and its finest folds are painted once, when an animal arrives, onto a
// sheet that wraps it; after that every frame only looks the paint up. So the skin can be as rich as we like, it
// never shimmers, and it costs the phone less than working out the pattern again for every pixel.
import { freeMesh, type GL, linkBatch, type Mesh, type Program, mesh, program } from '../gl';
import { COMMON } from '../shaders/common';
import type { V3 } from '../math';
import { formOf } from './forms';
import { type Cast, type Fit, type Form, sculpt } from './sculpt';

export interface Coat { skin: WebGLTexture; bump: WebGLTexture; eye: [number, number, number, number]; look: V3; iris: V3; size: [number, number] }

const PAINT_VS = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec2 aUv;
layout(location=3) in vec3 aSkin;
layout(location=7) in vec3 aFin;
uniform vec2 uNudge;
out vec3 vP, vN; out vec2 vUv; out vec3 vFin; out float vFlip;
void main(){ vP=aPos; vN=aNrm; vUv=aUv; vFin=aFin; vFlip=aSkin.z; gl_Position=vec4(aSkin.xy*2.-1.+uNudge,0.,1.); if(aUv.y>3.99) gl_Position=vec4(2.,2.,2.,1.); }`;

/** What every painter can use: soft noise at any size, cracks between plates, spots. */
const TOOLS = `#version 300 es
${COMMON}
in vec3 vP, vN; in vec2 vUv; in vec3 vFin; in float vFlip;
layout(location=0) out vec4 oSkin;
layout(location=1) out vec4 oBump;
struct Spot { vec3 p, n; float u, part, c, t, ao; };
struct Coat { vec3 c; float high, thin, shine; };
float grain(vec3 p){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=a*vnoise(p); p=mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6)*p*2.03+3.7; a*=.5; } return s; }
float ridge(vec3 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*(1.-abs(2.*vnoise(p)-1.)); p=mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6)*p*2.1+1.3; a*=.5; } return s; }
vec3 hash3(vec3 p){ p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6))); return fract(sin(p)*43758.5453); }
// Plates: x the distance to the crack, y how far from the middle, z which plate.
vec3 plates(vec3 p,float wild){
  vec3 i=floor(p), f=fract(p), m=vec3(0.); float a=9.; float who=0.;
  for(int z=-1;z<=1;z++) for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec3 g=vec3(x,y,z), o=g+.5+(hash3(i+g)-.5)*wild-f; float d=dot(o,o);
    if(d<a){ a=d; m=o; who=dot(i+g,vec3(1.,57.,113.)); }
  }
  float e=9.;
  for(int z=-1;z<=1;z++) for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec3 g=vec3(x,y,z), o=g+.5+(hash3(i+g)-.5)*wild-f, d=o-m;
    if(dot(d,d)>1e-4) e=min(e,dot(.5*(m+o),normalize(d)));
  }
  return vec3(e,sqrt(a),fract(sin(who)*4375.5));
}
// Old scratches: each its own length, angle and bend. keep is how many of the possible ones are there.
float scars(vec3 p,float size,float keep,float body){
  vec2 q=(body>.5?vec2(p.x,atan(p.z,p.y)*.095):p.xz+p.y)*size; vec2 i=floor(q); float m=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 g=i+vec2(x,y); vec3 r=hash3(vec3(g,size)), k=hash3(vec3(g,size+9.)); if(r.z>keep) continue;
    vec2 d=q-g-r.xy; float a=k.x*3.1416, l=.25+.65*k.y; d=mat2(cos(a),-sin(a),sin(a),cos(a))*d; d.y+=(k.z-.5)*d.x*d.x*.45+.02*sin(d.x*9.+k.x*20.);
    float w=.010+.026*k.y*(1.-abs(d.x)/l); m=max(m,(1.-smoothstep(w*.3,w,abs(d.y)))*(1.-smoothstep(l*.3,l,abs(d.x)))*(.25+.75*k.z*k.z));
  }
  return m;
}
// Tooth rakes: three or four short scratches side by side, as animals leave them on each other.
float rakes(vec3 p,float size,float keep){
  vec2 q=vec2(p.x,atan(p.z,p.y)*.095)*size, i=floor(q); float m=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 g=i+vec2(x,y); vec3 r=hash3(vec3(g,size+3.)), k=hash3(vec3(g,size+5.)); if(r.z>keep) continue;
    vec2 d=q-g-r.xy; float a=(k.x-.5)*1.9, l=.16+.26*k.y; d=mat2(cos(a),-sin(a),sin(a),cos(a))*d; float n=d.y/.125;
    float who=floor(n+.5), own=fract(sin(who*12.9+r.z*70.)*437.5); d.x+=(own-.5)*l*.9; float w=.10+.18*own*(1.-abs(d.x)/l);
    m=max(m,(1.-smoothstep(w*.3,w,abs(fract(n+.5)-.5+.06*sin(d.x*14.+own*9.))))*step(abs(n),1.2+.8*k.y)*(1.-smoothstep(l*.25,l*(.6+.4*own),abs(d.x)))*(.15+.75*own*k.z));
  }
  return m;
}
// Speckles of one size, each a little different; keep is how many of the possible ones are there.
float freckles(vec3 p,float size,float keep){ vec3 g=plates(p*size,.95); return (1.-smoothstep(.10+.16*fract(g.z*7.),.22+.18*fract(g.z*7.),g.y))*step(g.z,keep); }
float line(float d,float w){ return 1.-smoothstep(w*.35,w,abs(d)); }
vec3 ink(float r,float g,float b){ return pow(vec3(r,g,b)/255.,vec3(2.2)); }
`;
const PAINT_MAIN = `
void main(){
  Spot s=Spot(vP,normalize(vN),vUv.x,floor(vUv.y),vFin.x,vFin.y,vFin.z);
  Coat c=Coat(vec3(.2),0.,0.,0.), q;
  paint(s,c);
  // The fold of the skin, felt out in three directions.
  const float e=.0017; vec3 g=vec3(0.);
  for(int i=0;i<3;i++){ vec3 d=vec3(i==0,i==1,i==2)*e; Spot t=s; t.p+=d; t.u-=d.x; q=c; paint(t,q); g[i]=(q.high-c.high)/e; }
  g-=s.n*dot(g,s.n);
  float steep=length(g); g*=min(1.,1.1/max(.01,steep));
  if(vFlip<0.) discard;
  oSkin=vec4(sqrt(clamp(c.c,0.,1.)),1.-clamp(c.thin,0.,1.));
  oBump=vec4(.5-.42*g,clamp(s.ao,0.,1.)*.5+.5*step(.5,0.));
  oBump.a=clamp(s.ao,0.,1.);
}`;

const coats = new WeakMap<Mesh, Coat>();
export const coatOf = (m: Mesh) => coats.get(m);
export function freeCoat(gl: GL, m: Mesh): void { const c = coats.get(m); if (c) { gl.deleteTexture(c.skin); gl.deleteTexture(c.bump); coats.delete(m); } }

const painters = new WeakMap<GL, Map<string, Program>>();
function painterOf(gl: GL, skin: string): Program {
  let all = painters.get(gl); if (!all) painters.set(gl, all = new Map());
  let p = all.get(skin); if (!p) all.set(skin, p = program(gl, PAINT_VS, TOOLS + skin + PAINT_MAIN, 'skin painter'));
  return p;
}

const making = new WeakMap<GL, Map<string, Promise<unknown>>>();
/** Makes the painter of a skin ready without holding up the page, where the browser allows it. */
export function painter(gl: GL, skin: string): Promise<unknown> {
  let all = making.get(gl); if (!all) making.set(gl, all = new Map());
  let p = all.get(skin);
  if (!p) { if (painters.get(gl)?.has(skin)) p = Promise.resolve(); else { const done = linkBatch(gl); painterOf(gl, skin); p = done(); } all.set(skin, p); }
  return p;
}

/** The skin itself, then a little over every edge, so no seam shows where the sheet was cut. */
const NUDGES = [[0, 0], [0, 2], [0, -2], [2, 0], [-2, 0], [4, 4], [-4, 4], [4, -4], [-4, -4]] as const;

/** Sculpts and paints one animal at once. */
export const flesh = (gl: GL, form: Form, length: number, detail: number, wide: number, share?: Mesh): Mesh => dress(gl, form, sculpt(form, detail), length, wide, share);

/** A sheet of skin on the graphics card, still empty. */
function sheet(gl: GL, unit: number, w: number, h: number): WebGLTexture {
  const t = gl.createTexture()!;
  gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texStorage2D(gl.TEXTURE_2D, 1 + Math.min(5, Math.floor(Math.log2(Math.min(w, h)))), gl.RGBA8, w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
  if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  return t;
}
/** The model as the painter needs it. */
function spread(gl: GL, b: Cast): Mesh {
  const fin = new Float32Array(b.ao.length * 3);
  for (let i = 0; i < b.ao.length; i++) { fin[i * 3] = b.fin[i * 2]; fin[i * 3 + 1] = b.fin[i * 2 + 1]; fin[i * 3 + 2] = b.ao[i]; }
  return mesh(gl, [{ loc: 0, size: 3, data: b.pos }, { loc: 1, size: 3, data: b.nrm }, { loc: 2, size: 2, data: b.uv }, { loc: 3, size: 3, data: b.skin }, { loc: 7, size: 3, data: fin }], b.idx);
}

/** Gives a modelled animal to the graphics card and paints its skin. A far-off copy borrows the coat of the near one. */
export function dress(gl: GL, form: Form, b: Cast, length: number, wide: number, share?: Mesh): Mesh {
  const big = new Float32Array(b.pos.length);
  for (let i = 0; i < big.length; i++) big[i] = b.pos[i] * length;
  const body = mesh(gl, [{ loc: 0, size: 3, data: big }, { loc: 1, size: 3, data: b.nrm }, { loc: 2, size: 2, data: b.uv }, { loc: 3, size: 3, data: b.skin }], b.idx);
  if (share) return body;
  const flat = spread(gl, b);
  const w = Math.min(2048, Math.round(wide * b.sheet.w)), h = Math.min(4096, Math.round(wide * b.sheet.h));
  const skin = sheet(gl, 5, w, h), bump = sheet(gl, 6, w, h), fb = gl.createFramebuffer()!, view = gl.getParameter(gl.VIEWPORT) as Int32Array;
  const painter = painterOf(gl, form.skin), held = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, skin, 0);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, bump, 0);
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  gl.viewport(0, 0, w, h);
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.colorMask(true, true, true, true);
  gl.clearBufferfv(gl.COLOR, 0, [.4, .4, .4, 1]); gl.clearBufferfv(gl.COLOR, 1, [.5, .5, .5, 1]);
  painter.use();
  if (painter.u.uEngine) gl.uniform1f(painter.u.uEngine, 1);
  for (const [name, list] of Object.entries(form.inks ?? {})) if (painter.u[name]) gl.uniform4fv(painter.u[name], list);
  gl.bindVertexArray(flat.vao);
  // Each pass lies one step deeper, so a point that has its colour is never worked out a second time.
  const deep = gl.createRenderbuffer()!, func = gl.getParameter(gl.DEPTH_FUNC) as number, mask = gl.getParameter(gl.DEPTH_WRITEMASK) as boolean;
  gl.bindRenderbuffer(gl.RENDERBUFFER, deep); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, deep);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clearBufferfv(gl.DEPTH, 0, [1]);
  for (const [i, [x, y]] of NUDGES.entries()) {
    gl.depthRange(i / 16, i / 16);
    gl.uniform2f(painter.u.uNudge, x * 2 / w, y * 2 / h);
    gl.drawElements(gl.TRIANGLES, flat.count, flat.indexType, 0);
  }
  gl.bindVertexArray(null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, held);
  gl.deleteFramebuffer(fb); gl.deleteRenderbuffer(deep); gl.depthRange(0, 1); gl.depthFunc(func); gl.depthMask(mask);
  for (const o of Object.values(flat.buffers)) gl.deleteBuffer(o);
  if (flat.index) gl.deleteBuffer(flat.index);
  gl.deleteVertexArray(flat.vao);
  for (const [unit, t] of [[5, skin], [6, bump]] as const) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); }
  gl.activeTexture(gl.TEXTURE0);
  gl.enable(gl.DEPTH_TEST); gl.viewport(view[0], view[1], view[2], view[3]);
  const e = form.eye;
  coats.set(body, { skin, bump, eye: e ? [...e.at, e.r] : [0, 0, 0, 0], look: e?.look ?? [0, 0, 1], iris: form.iris ?? [.05, .03, .018], size: [w, h] });
  return body;
}

/** The model as small as it gets on the graphics card: 32 bytes a corner instead of 44, and short numbers for the triangles. */
export function pack(gl: GL, b: Cast): Mesh {
  const n = b.pos.length / 3, turn = new Int8Array(n * 4), skin = new Int16Array(n * 4), vao = gl.createVertexArray()!, buffers: Mesh['buffers'] = {};
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { turn[i * 4 + k] = Math.round(b.nrm[i * 3 + k] * 127); skin[i * 4 + k] = Math.round(b.skin[i * 3 + k] * 32767); }
  gl.bindVertexArray(vao);
  for (const [loc, size, type, data] of [[0, 3, gl.FLOAT, b.pos], [1, 4, gl.BYTE, turn], [2, 2, gl.FLOAT, b.uv], [3, 4, gl.SHORT, skin]] as const) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[loc] = gl.createBuffer()!); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, type, type !== gl.FLOAT, 0, 0);
  }
  const index = gl.createBuffer()!, short = n < 65536;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, short ? new Uint16Array(b.idx) : b.idx, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, count: b.idx.length, index, indexType: short ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, buffers };
}

/** Where skins are painted, one square after the other. It is put away as soon as nobody waits for a skin. */
interface Bench { fb: WebGLFramebuffer; tex: WebGLTexture[]; deep: WebGLRenderbuffer }
const BENCH = 1024, benches = new WeakMap<GL, Bench>();
function benchOf(gl: GL): Bench {
  let b = benches.get(gl);
  if (!b) {
    const fb = gl.createFramebuffer()!, deep = gl.createRenderbuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.activeTexture(gl.TEXTURE0);
    const tex = [0, 1].map((i) => { const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, BENCH, BENCH); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); return t; });
    gl.bindRenderbuffer(gl.RENDERBUFFER, deep); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, BENCH, BENCH); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, deep);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    benches.set(gl, b = { fb, tex, deep });
  }
  return b;
}
export function clearBench(gl: GL): void { const b = benches.get(gl); if (b) { b.tex.forEach((t) => gl.deleteTexture(t)); gl.deleteFramebuffer(b.fb); gl.deleteRenderbuffer(b.deep); benches.delete(gl); } }

/** As `dress`, for the ride: a small step with every call, so that no picture waits for a skin. `wide`: how many pixels one body length gets.
 *  `twice`: painted at twice that size and drawn together, so even the finest lines lie still. Call `painter` first. Given up halfway, it takes back all it made. */
export function* sew(gl: GL, form: Form, b: Cast, wide: number, twice: boolean, rough = false): Generator<void, Mesh> {
  const w = Math.min(2048, Math.max(4, Math.round(wide * b.sheet.w))), h = Math.min(2048, Math.max(4, Math.round(wide * b.sheet.h))), k = twice ? 2 : 1, W = w * k, H = h * k;
  const body = pack(gl, b), flat = spread(gl, b), skin = sheet(gl, 5, w, h), bump = sheet(gl, 6, w, h), onto = [skin, bump].map((t) => { const fb = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return fb; });
  let done = false;
  try {
    const p = painterOf(gl, form.skin);
    for (let y = 0; y < H; y += BENCH) for (let x = 0; x < W; x += BENCH) {
      yield;
      const bench = benchOf(gl), wide_ = Math.min(BENCH, W - x), high = Math.min(BENCH, H - y);
      gl.bindFramebuffer(gl.FRAMEBUFFER, bench.fb); gl.viewport(-x, -y, W, H);
      gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.colorMask(true, true, true, true);
      gl.clearBufferfv(gl.COLOR, 0, [.4, .4, .4, 1]); gl.clearBufferfv(gl.COLOR, 1, [.5, .5, .5, 1]); gl.clearBufferfv(gl.DEPTH, 0, [1]);
      p.use(); if (p.u.uEngine) gl.uniform1f(p.u.uEngine, 1);
      for (const [name, list] of Object.entries(form.inks ?? {})) if (p.u[name]) gl.uniform4fv(p.u[name], list);
      gl.bindVertexArray(flat.vao);
      for (const [i, [u, v]] of NUDGES.entries()) { if (rough && i >= 5) break; gl.depthRange(i / 16, i / 16); gl.uniform2f(p.u.uNudge, u * k * 2 / W, v * k * 2 / H); gl.drawElements(gl.TRIANGLES, flat.count, flat.indexType, 0); }
      gl.bindVertexArray(null); gl.depthRange(0, 1);
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, bench.fb);
      onto.forEach((fb, i) => { gl.readBuffer(gl.COLOR_ATTACHMENT0 + i); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb); gl.blitFramebuffer(0, 0, wide_, high, x / k, y / k, (x + wide_) / k, (y + high) / k, gl.COLOR_BUFFER_BIT, twice ? gl.LINEAR : gl.NEAREST); });
      gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    yield;
    gl.activeTexture(gl.TEXTURE0);
    for (const t of [skin, bump]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); }
    const e = form.eye;
    coats.set(body, { skin, bump, eye: e ? [...e.at, e.r] : [0, 0, 0, 0], look: e?.look ?? [0, 0, 1], iris: form.iris ?? [.05, .03, .018], size: [w, h] });
    done = true;
    return body;
  } finally {
    freeMesh(gl, flat); onto.forEach((fb) => gl.deleteFramebuffer(fb));
    if (!done) { freeMesh(gl, body); gl.deleteTexture(skin); gl.deleteTexture(bump); }
  }
}

type Done = (casts: Cast[]) => void;
/** Hands the modelling to a worker, or does it here where there is none. */
class Studio {
  private hands?: Worker;
  private jobs = new Map<number, { id: string; details: number[]; done: Done; fit?: Fit }>();
  private count = 0;
  constructor(private formOf: (id: string) => Form | undefined) {}
  ask(id: string, details: number[], done: Done, fit?: Fit): void {
    const job = this.count++;
    this.jobs.set(job, { id, details, done, fit });
    if (!this.hands) try {
      this.hands = new Worker(new URL('./sculptor.worker.ts', import.meta.url), { type: 'module' });
      this.hands.onmessage = (e: MessageEvent<{ job: number; casts: Cast[]; saved?: boolean }>) => { if (e.data.saved && !performance.getEntriesByName('model-cache-hit').length) performance.mark('model-cache-hit'); const j = this.jobs.get(e.data.job); this.jobs.delete(e.data.job); if (j && e.data.casts.length) j.done(e.data.casts); };
      this.hands.onerror = () => this.alone();
    } catch { this.alone(); return; }
    this.hands.postMessage({ job, id, details, fit });
  }
  private alone(): void {
    this.hands?.terminate();
    this.hands = { postMessage: () => setTimeout(() => this.next()), terminate() {} } as unknown as Worker;
    for (let i = 0; i < this.jobs.size; i++) setTimeout(() => this.next());
  }
  private next(): void {
    const [job, j] = this.jobs.entries().next().value ?? []; if (!j) return;
    this.jobs.delete(job!); const form = this.formOf(j.id); if (form) j.done(j.details.map(d => sculpt(form, d, j.fit)));
  }
}
let studio: Studio | undefined;
/** No worker means no browser: the tests keep the plain bodies. */
export const canSculpt = () => typeof Worker !== 'undefined';
export function model(id: string, details: number[], done: Done, fit?: Fit): void { (studio ??= new Studio(formOf)).ask(id, details, done, fit); }

export function wear(gl: GL, p: Program, c: Coat): void {
  gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, c.skin);
  gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, c.bump);
  gl.activeTexture(gl.TEXTURE0);
  gl.uniform4fv(p.u.uEye, c.eye); gl.uniform3fv(p.u.uLook, c.look); gl.uniform3fv(p.u.uIris, c.iris);
}

/** Light on living skin. Under water skin hardly shines: water and wet skin bend light alike. It glows softly instead. */
export const FLESH_FS = `#version 300 es
${COMMON}
uniform sampler2D uSkin, uBump;
uniform vec4 uEye; uniform vec3 uLook, uIris;
uniform float uFish, uGlow, uGhost, uBrightness;
uniform vec3 uMusic, uAction, uHabit, uAccentC;
uniform highp int uPattern;
in vec3 vLp, vLn, vWp, vN; in vec2 vUv; in float vFinEdge, vVar; in vec2 vMember;
in vec3 vSkin; in vec3 vAhead, vAbove, vAside;
out vec4 outColor;
void main(){
  float part=floor(vUv.y+.001);
  if(part==35.){
    float r=length(vLp.xy*100.), edge=1.-smoothstep(.72,1.,r);
    vec3 tint=vec3(.61,.87,.95); float a=edge*(.12+.68*smoothstep(.45,.79,r))*uHabit.y;
    if(uPattern==43 || uPattern==76){ tint=vec3(.85,.72,.48); a=edge*.48*uHabit.y; }
    if(uPattern==3){ tint=vec3(.22,.48,.12)*(.77+vLp.y*21.); a=uHabit.x; }
    if(uPattern==75){ tint=mix(vec3(.24,.09,.04),vec3(.97,.68,.38),.5+vLp.y*42.); a=uHabit.x; }
    if(a<.01) discard;
    outColor=vec4(tint*uBrightness,a*vMember.x); return;
  }
  vec3 v=normalize(uCam-vWp), n=normalize(vN), albedo; float ao=1., thin=0., eye=0.;
  vec3 glassy=vec3(0.);
  if(part==24.){
    // An eye: a dark pupil in a rayed iris under clear glass, catching the bright water above.
    eye=1.;
    vec3 e=normalize(vLp-vec3(uEye.xy,uEye.z*sign(vLp.z))), look=normalize(uLook*vec3(1.,1.,sign(vLp.z)));
    float r=acos(clamp(dot(e,look),-1.,1.)), rays=vnoise(normalize(e-look*dot(e,look))*9.+2.)*.6+.55;
    vec3 iris=uIris*rays*(1.25-.6*smoothstep(.5,.8,r));
    float pupil=uFish>.5?.46:.5;
    albedo=mix(vec3(.004,.005,.007),iris,smoothstep(pupil-.05,pupil+.06,r));
    albedo=mix(albedo,uFish>.5?uIris*.9:uIris*.16,smoothstep(.8,.92,r));
    vec3 m=reflect(-v,n);
    glassy=water(m)*(.02+.14*pow(1.-max(dot(n,v),0.),4.))+vec3(.9)*smoothstep(.93,.985,dot(m,normalize(uSunDir+vec3(0.,.35,0.))));
  } else if(part>3.5){
    albedo=part==32.?vec3(.31,.29,.25):part==27.?vec3(.05,.027,.016):part==28.?vec3(.022,.03,.042):part==21.?vec3(.55,.51,.41):vec3(.02,.016,.014);
  } else {
    vec4 a=texture(uSkin,vSkin.xy), b=texture(uBump,vSkin.xy);
    albedo=a.rgb*a.rgb; thin=1.-a.a; ao=b.a;
    vec3 d=(b.rgb-.5)/.42; d.z*=vSkin.z;
    n=normalize(n+(vAhead*d.x+vAbove*d.y+vAside*d.z));
  }
  // The lamps of the deep.
  float lamp=(uPattern==23||uPattern==58||uPattern==59)&&part<20.?smoothstep(.08,.3,albedo.b-1.5*albedo.r):0.;
  float dark=1.-uLight, ndl=dot(n,uSunDir), face=clamp(dot(n,v),0.,1.);
  vec3 col;
  if(uEngine>.5){
    float vis=visibility(vWp,n);
    vec3 sky=vec3(.36,.46,.51)*mix(vec3(1.),seaTint,.6)*(.55+.45*n.y);
    sky*=mix(vec3(1.),1.25*uSunCol/max(uSunCol.b,.001),moonlit());
    // Light comes from the whole sea: strongest above, blue from the sides, a sandy breath from below.
    vec3 around=sky+vec3(.045,.14,.16)*(1.-abs(n.y))+vec3(.3,.34,.29)*max(0.,-n.y);
    float soft=pow(max(0.,(ndl+.3)/1.3),1.6);
    vec3 dapple=mix(vec3(1.),net(vWp,1.2),.62*smoothstep(.0,.55,n.y));
    float through=thin*max(0.,-ndl)*.8+.05*max(0.,-ndl)*(1.-ao);
    // The open water behind you lights the side you see, as it does for a diver's camera.
    vec3 front=mix(vec3(1.),seaTint,.45)*mix(vec3(1.),uSunCol/max(max(uSunCol.r,max(uSunCol.g,uSunCol.b)),.001),.5)*(.3+.62*face)*(.72+.28*n.y);
    col=albedo*(vec3(.02)+downLight(vWp)*(around*ao+uSunCol*vis*(soft*mix(.6,1.,ao)*dapple+through))+front*ao*(1.-.35*vis*soft));
    // Silver scales mirror the water; bare skin only takes a faint sheen along its edge.
    vec3 m=reflect(-v,n);
    col+=water(m)*(uFish*.16*(1.-thin)+.035*pow(1.-face,3.))*(1.-eye);
    col+=uSunCol*vis*pow(max(dot(n,normalize(uSunDir+v)),0.),24.)*(.012+.07*uFish)*ao*(1.-eye);
  } else {
    col=albedo*underwaterLight(vWp,n,ao)+albedo*mix(uMid,uAccent,.5)*(.16+.3*dark);
  }
  col+=glassy*mix(1.,.3,dark);
  vec3 tint=uMusic.x<0.?vec3(.10,.55,1.):vec3(1.,.47,.12);
  col=mix(col,col*tint*1.75,abs(uMusic.x)*.2);
  vec3 lit=fogged(col,uCam+(vWp-uCam)*(uEngine>.5?.5:.45));
  // A note runs down the body as a soft light in the skin.
  float rim=pow(1.-face,1.8);
  float played=uAction.z<.5?1.:1.-step(.5,abs(floor(vMember.y/uAction.z)-uMusic.z));
  float strike=clamp(played*uMusic.y,0.,1.), trail=exp(-abs(vUv.x-(1.-uMusic.y))*7.), more=clamp(uGlow-.52,0.,1.);
  lit*=1.+strike*(.1+.3*trail)+.16*more;
  lit+=mix(albedo,uAccentC,.1)*(.2*rim+.09*trail)*(strike+more)*(1.-eye);
  lit+=vec3(.3,.55,.8)*rim*dark*.05;
  lit+=lamp*mix(albedo,uAccentC,.4)*(.9+3.*strike+.8*clamp(uGlow,0.,1.2));
  // The fishing light of the angler.
  if(uPattern==42 && part==4.) lit=mix(lit,vec3(1.,.62,.23)*(.75+strike*3.4+uHabit.y*1.7),smoothstep(.6,.63,vLp.x));
  lit+=uGhost*vec3(.26,.74,.89)*(.28+rim);
  vec3 radiance=max(vec3(0.),lit*uBrightness);
  float lum=dot(radiance,vec3(.2126,.7152,.0722)), knee=mix(.72,1.4,1.-uLight), hot=max(0.,lum-knee);
  if(hot>0.) radiance*=(knee+hot/(1.+hot*2.6))/lum;
  outColor=vec4(radiance,vMember.x*(1.-.62*thin));
}`;
