// Many copies of one small mesh. Only the copies in view are drawn, and far ones in a lighter shape.
import { draw, freeMesh, mesh, update, type Attr, type GL, type Mesh } from '../gl';
import type { M4 } from '../math';
import { moved, sidePlanes } from './cells';

export interface Shape { attrs: Attr[]; index: Uint16Array; upTo: number }

/** Sorts copies by which shape they need. `ball` holds x, y, z, radius for each copy; -1 means out of view. */
export function shapeOf(ball: Float32Array, i: number, planes: number[][], eye: ArrayLike<number>, reach: number[]): number {
  const x = ball[i * 4], y = ball[i * 4 + 1], z = ball[i * 4 + 2], r = ball[i * 4 + 3];
  for (const p of planes) if (p[0] * x + p[1] * y + p[2] * z + p[3] < -r) return -1;
  const far = Math.hypot(x - eye[0], y - eye[1], z - eye[2]) - r;
  return reach.findIndex(d => far < d);
}

export class Crowd {
  readonly count: number;
  private sets: { mesh: Mesh; n: number; out: Float32Array[] }[];
  private reach: number[];
  private seen = new Float32Array(16);

  /** `copies` are per-copy vec4 attributes, bound from `loc` upward. */
  constructor(private gl: GL, private copies: Float32Array[], private loc: number, private ball: Float32Array, shapes: Shape[]) {
    this.count = ball.length / 4;
    this.reach = shapes.map(s => s.upTo);
    this.sets = shapes.map(s => {
      const out = copies.map(c => new Float32Array(c.length));
      return { n: 0, out, mesh: mesh(gl, [...s.attrs, ...out.map((data, k) => ({ loc: loc + k, size: 4, data, divisor: 1, dynamic: true }))], s.index) };
    });
  }

  /** Picks the copies again once the view has moved a little. */
  look(viewProj: M4, eye: ArrayLike<number>): void {
    if (!moved(viewProj, this.seen)) return;
    const planes = sidePlanes(viewProj);
    for (const s of this.sets) s.n = 0;
    for (let i = 0; i < this.count; i++) {
      const s = this.sets[shapeOf(this.ball, i, planes, eye, this.reach)];
      if (!s) continue;
      this.copies.forEach((c, k) => { for (let j = 0; j < 4; j++) s.out[k][s.n * 4 + j] = c[i * 4 + j]; });
      s.n++;
    }
    for (const s of this.sets) if (s.n) s.out.forEach((data, k) => update(this.gl, s.mesh, this.loc + k, data, s.n * 4));
  }

  draw(): void {
    for (const s of this.sets) if (s.n) draw(this.gl, s.mesh, this.gl.TRIANGLES, s.n);
  }

  free(): void { for (const s of this.sets) freeMesh(this.gl, s.mesh); }
}
