// The animals you can see through: jellies, comb jellies, the long chain of light, and the very first cells. They are not sculpted, a shader
// blows them like glass (ride/realms/deep.ts). They are drawn after everything solid, the farthest first.
import type { V3 } from '../math';
import { type GL, type Paint, use, type Value } from '../ride/gl';
import { clamp } from '../ride/sky';
import { bellStrips } from './bell-strips';
import { inView } from './performance';
import { SORTS } from '../ride/realms/deep';
import type { Animal } from './life';

type Look = { u: Record<string, Value>; /** Size of its bell for a size of 1. */ big: number; threads: number; arms: boolean };
const look = (sort: typeof SORTS[string], big: number): Look => ({ u: { sort: sort.sort, shape: sort.shape, limbs: sort.limbs, tone: sort.tone, core: sort.core }, big, threads: sort.limbs[1], arms: sort.limbs[2] > 0 });
const LOOKS: Record<string, Look> = {
  jelly: look(SORTS.moonJelly, 1.53), combJelly: look(SORTS.combJelly, 2.25),
  // A clear drop with a warm heart in it.
  cell: look({ ...SORTS.moonJelly, shape: [.32, .32, 3.10, 0], limbs: [0, 0, 0, 0], tone: [.70, .92, .90], core: [1, .74, .48] }, 1.2),
};
/** The chain is modelled in metres: so long is what can be seen of it at a size of 1. */
const LONG = 4.6;
export interface Lit { com: Record<string, Value>; tall: number; tier: number; cam: V3 }

export class Glass {
  private list: Animal[] = []; private own: Record<string, Value> = { wind: [0, 0, 0], fine: 0, shown: 1 }; private M = new Array<number>(9).fill(0);
  private meshes = new Map<Look, { buffer: WebGLBuffer; count: number; grid: number[]; segments: number[] }[]>();
  constructor(private gl: GL, private none: WebGLVertexArrayObject, private programs: () => Record<string, Paint> | undefined) {}
  // Build the two sets only when a transparent musician first arrives.
  private prepare(l: Look) {
    const gl = this.gl;
    const meshes = [false,true].map(near => {
      const { indices,grid,segments } = bellStrips(l.threads,l.arms,near);
      const buffer = gl.createBuffer()!;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
      return { buffer, count:indices.length, grid, segments };
    });
    this.meshes.set(l,meshes);
    return meshes;
  }
  free() {
    for (const pair of this.meshes.values()) for (const m of pair) this.gl.deleteBuffer(m.buffer);
    this.meshes.clear();
  }
  get ready(): boolean { return !!this.programs(); }

  /** `me`: the one you ride, if it is one of these. */
  draw(all: readonly Animal[], o: Lit, me?: { C: V3; M: readonly number[]; S: number; lift: readonly number[] }): void {
    const { gl, list } = this; let n = 0;
    for (const a of all) if (a.kind.glass && a.u.C[2] < o.cam[2]+.5) {
      const p = a.u.C;
      if (!inView(o.com.V as number[],p[0]-o.cam[0],p[1]-o.cam[1],p[2]-o.cam[2],a.u.S*1.65,o.com.asp as number,o.com.F as number)) continue;
      let i = n++; while (i && list[i - 1].u.C[2] > a.u.C[2]) { list[i] = list[i - 1]; i--; } list[i] = a; } list.length = n;
    if (!n && !me) return; const paint = this.programs(); if (!paint) return;
    this.own.fine = 1.1 / o.tall; gl.bindVertexArray(this.none); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    let mine = me; const many = o.tier > 1 ? .55 : 1;
    for (const a of list) {
      if (mine && a.u.C[2] > mine.C[2]) { this.chain(paint, o, mine.C, mine.M, mine.S, mine.lift, many); mine = undefined; }
      if (a.kind.id === 'siphonophore') this.chain(paint, o, a.u.C, a.u.M, a.kind.size, a.u.lift, many, true); else this.bell(paint.jelly, o, a);
    }
    if (mine) this.chain(paint, o, mine.C, mine.M, mine.S, mine.lift, many);
    gl.depthMask(true);
  }
  private bell(q: Paint, o: Lit, a: Animal): void {
    const { gl, own, M } = this, l = LOOKS[a.kind.id], { C, lift } = a.u, lean = .32 * Math.sin(a.stroke * .25 + a.seed * 9) + clamp((a.rate * Math.cos(a.way) - a.tail * Math.sin(a.way)) * .11, -.23, .23) + (a.seed - .5) * .91, c = Math.cos(a.way), s = Math.sin(a.way), cl = Math.cos(lean), sl = Math.sin(lean), d = Math.hypot(C[0] - o.cam[0], C[1] - o.cam[1], C[2] - o.cam[2]), near = d < 6.5 && o.tier < 2;
    M[0] = c * cl; M[1] = sl; M[2] = -s * cl; M[3] = -c * sl; M[4] = cl; M[5] = s * sl; M[6] = s; M[7] = 0; M[8] = c;
    own.C = C; own.M = M; own.S = a.u.S * l.big * (.83 + .27 * a.seed); own.ph = a.stroke; own.seed = a.seed; own.on = .55 + 1.3 * Math.max(...lift); own.kind = 4;
    const m = (this.meshes.get(l) ?? this.prepare(l))[near ? 1 : 0];
    own.grid = m.grid; own.segments = m.segments;
    use(gl,q,o.com,own,l.u);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.buffer);
    gl.drawElements(gl.TRIANGLE_STRIP,m.count,gl.UNSIGNED_SHORT,0);
    // Only very near tissue can blur the image behind it through the
    // depth lens. The plain lens uses no second depth pass.
    if (d < 5.5 && o.tier < 3) {
      gl.colorMask(false,false,false,false); gl.depthMask(true);
      gl.uniform1f(q.u.kind[0],0);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,2*(m.grid[1]+1),m.grid[0]);
      gl.depthMask(false); gl.colorMask(true,true,true,true);
    }
  }
  private chain(paint: Record<string, Paint>, o: Lit, C: V3, m: readonly number[], size: number, lift: readonly number[], many: number, companion = false): void {
    const { gl, own, M } = this; for (let i = 0; i < 9; i++) M[i] = m[i] * size / LONG;
    own.C = C; own.M = M; own.lift = lift; own.shown = 1; own.grid = [22, 10];
    use(gl, paint.stem, o.com, own); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 22, 22 + 16 + 56);
    // The colony keeps its full span. Only the bells nearest the
    // saddle need a fine circumference and a second pass for depth.
    own.grid = [3, 6]; own.run = [25, .17, 1]; use(gl, paint.chain, o.com, own); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 14, 3 * Math.round(190 * many));
    const sides = companion ? 9 : 14, rows = companion ? 4 : 6;
    own.grid = [rows, sides]; own.run = [0, .17, 1]; use(gl, paint.chain, o.com, own);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2*(sides+1), rows * 25);
    if (!companion && o.tier < 3) {
      gl.colorMask(false, false, false, false); gl.depthMask(true);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2*(sides+1), rows * 25);
      gl.depthMask(false); gl.colorMask(true, true, true, true);
    }
  }
}
