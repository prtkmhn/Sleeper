// The animals you can see through: jellies, comb jellies, the long chain of light, and the very first cells. They are not sculpted, a shader
// blows them like glass (ride/realms/deep.ts). They are drawn after everything solid, the farthest first.
import type { V3 } from '../math';
import { type GL, type Paint, use, type Value } from '../ride/gl';
import { clamp } from '../ride/sky';
import { SORTS } from '../ride/realms/deep';
import type { Animal } from './life';

type Look = { u: Record<string, Value>; /** Size of its bell for a size of 1. */ big: number; threads: number; arms: boolean };
const look = (sort: typeof SORTS[string], big: number): Look => ({ u: { sort: sort.sort, shape: sort.shape, limbs: sort.limbs, tone: sort.tone, core: sort.core }, big, threads: sort.limbs[1], arms: sort.limbs[2] > 0 });
const LOOKS: Record<string, Look> = {
  jelly: look(SORTS.moonJelly, 1.75), combJelly: look(SORTS.combJelly, 2.6),
  // A clear drop with a warm heart in it.
  cell: look({ ...SORTS.moonJelly, shape: [.32, .32, 3.10, 0], limbs: [0, 0, 0, 0], tone: [.70, .92, .90], core: [1, .74, .48] }, 1.2),
};
/** The chain is modelled in metres: so long is what can be seen of it at a size of 1. */
const LONG = 4.6;
export interface Lit { com: Record<string, Value>; tall: number; tier: number; cam: V3 }

export class Glass {
  private list: Animal[] = []; private own: Record<string, Value> = { wind: [0, 0, 0], fine: 0, shown: 1 }; private M = new Array<number>(9).fill(0);
  constructor(private gl: GL, private none: WebGLVertexArrayObject, private programs: () => Record<string, Paint> | undefined) {}
  get ready(): boolean { return !!this.programs(); }

  /** `me`: the one you ride, if it is one of these. */
  draw(all: readonly Animal[], o: Lit, me?: { C: V3; M: readonly number[]; S: number; lift: readonly number[] }): void {
    const { gl, list } = this; let n = 0;
    for (const a of all) if (a.kind.glass && a.u.C[2] < o.cam[2] + .5) { let i = n++; while (i && list[i - 1].u.C[2] > a.u.C[2]) { list[i] = list[i - 1]; i--; } list[i] = a; } list.length = n;
    if (!n && !me) return; const paint = this.programs(); if (!paint) return;
    this.own.fine = 1.1 / o.tall; gl.bindVertexArray(this.none); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    let mine = me; const many = o.tier > 1 ? .55 : 1;
    for (const a of list) {
      if (mine && a.u.C[2] > mine.C[2]) { this.chain(paint, o, mine.C, mine.M, mine.S, mine.lift, many); mine = undefined; }
      if (a.kind.id === 'siphonophore') this.chain(paint, o, a.u.C, a.u.M, a.kind.size, a.u.lift, many); else this.bell(paint.jelly, o, a);
    }
    if (mine) this.chain(paint, o, mine.C, mine.M, mine.S, mine.lift, many);
    gl.depthMask(true);
  }
  private bell(q: Paint, o: Lit, a: Animal): void {
    const { gl, own, M } = this, l = LOOKS[a.kind.id], { C, lift } = a.u, lean = .16 * Math.sin(a.stroke * .31 + a.seed * 9) + clamp(a.rate * .02, -.2, .2), c = Math.cos(a.way), s = Math.sin(a.way), cl = Math.cos(lean), sl = Math.sin(lean), near = Math.hypot(C[0] - o.cam[0], C[1] - o.cam[1], C[2] - o.cam[2]) < 9 && o.tier < 2;
    M[0] = c * cl; M[1] = sl; M[2] = -s * cl; M[3] = -c * sl; M[4] = cl; M[5] = s * sl; M[6] = s; M[7] = 0; M[8] = c;
    own.C = C; own.M = M; own.S = a.kind.size * l.big; own.ph = a.stroke; own.seed = a.seed; own.on = .55 + 1.3 * Math.max(...lift); own.kind = 0; own.grid = [9, 20];
    use(gl, q, o.com, own, l.u);
    const part = (kind: number, bands: number, round: number, count: number) => { gl.uniform1f(q.u.kind[0], kind); gl.uniform2f(q.u.grid[0], bands, round); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (round + 1) * 2, count); };
    if (l.threads) part(2, 1, near ? 18 : 8, near ? l.threads : Math.ceil(l.threads / 3));
    if (l.arms) part(1, 1, near ? 40 : 10, near ? 8 : 4);
    const bands = near ? 14 : 7, round = near ? 48 : 18; part(0, bands, round, bands * 2);
    // Its place in the depth, so the lens knows how far away it is.
    gl.colorMask(false, false, false, false); gl.depthMask(true); part(0, bands, round, bands); gl.depthMask(false); gl.colorMask(true, true, true, true);
  }
  private chain(paint: Record<string, Paint>, o: Lit, C: V3, m: readonly number[], size: number, lift: readonly number[], many: number): void {
    const { gl, own, M } = this; for (let i = 0; i < 9; i++) M[i] = m[i] * size / LONG;
    own.C = C; own.M = M; own.lift = lift; own.shown = 1; own.grid = [22, 24];
    use(gl, paint.stem, o.com, own); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 50, 22 + 16 + 56);
    own.grid = [4, 8]; own.run = [25, .17, 1]; use(gl, paint.chain, o.com, own); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 18, 4 * Math.round(190 * many));
    own.grid = [8, 18]; own.run = [0, .17, 1]; use(gl, paint.chain, o.com, own); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 38, 8 * 25);
    gl.colorMask(false, false, false, false); gl.depthMask(true); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 38, 8 * 25); gl.depthMask(false); gl.colorMask(true, true, true, true);
  }
}
