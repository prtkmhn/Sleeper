// Cuts a still mesh into cells, so a frame draws only the part of the reef it can see.
import type { M4 } from '../math';

export interface Cell { start: number; count: number; x: number; y: number; z: number; r: number; half: number[] }

const SIZE = 8, SEAT = [0, 45];

// Even the largest reefs must return control to the dive scheduler. Batch by
// index count (three per triangle) so a single dense cell can yield too.
const BATCH = 4096 * 3;

function finish<T>(work: Generator<void, T>): T {
  let step = work.next();
  while (!step.done) step = work.next();
  return step.value;
}

// Avoid building temporary arrays and strings for every corner and triangle.
// 4 bits for material, 14 for cell width in cm, and 11 per signed coordinate
// fit in an exact JS integer. Keep unusual layouts distinct outside this range.
function gridKey(group: number, size: number, x: number, y: number, z: number): string | number {
  const cm = Math.round(size * 100);
  if (group >= 0 && group < 16 && Number.isInteger(group) && cm >= 0 && cm < 16384 && cm / 100 === size &&
      x >= -1024 && x < 1024 && y >= -1024 && y < 1024 && z >= -1024 && z < 1024) {
    return (((group * 16384 + cm) * 2048 + x + 1024) * 2048 + y + 1024) * 2048 + z + 1024;
  }
  return [group, size, x, y, z].join('|');
}

/** Joins neighbouring corners of far rock, where the eye can't tell them apart, and drops the triangles that vanish.
 * Each corner moves by its own place alone, so near and far rock still meet without a gap. */
export function* coarserSteps(pos: ArrayLike<number>, idx: ArrayLike<number>, kindOf: (vertex: number) => number, keep: (vertex: number) => boolean): Generator<void, Uint32Array> {
  const first = new Map<string | number, number>(), to = new Int32Array(pos.length / 3).fill(-1);
  const joined = (v: number): number => {
    if (to[v] >= 0) return to[v];
    const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], far = Math.hypot(x - SEAT[0], z - SEAT[1]);
    if (far < 10 || keep(v)) return to[v] = v;
    const size = far < 16 ? .12 : far < 23 ? .23 : far < 30 ? .36 : far < 55 ? .7 : far < 90 ? 1.6 : 4;
    const key = gridKey(kindOf(v), size, Math.round(x / size), Math.round(y / size), Math.round(z / size));
    const match = first.get(key);
    if (match !== undefined) return to[v] = match;
    first.set(key, v);
    return to[v] = v;
  };
  // Collapsed folds can leave coincident faces. Keep the first, as the reef is two-sided.
  const stride = pos.length / 3;
  const faces = stride ** 3 <= Number.MAX_SAFE_INTEGER ? new Set<number>() : undefined;
  const out: number[] = [];
  for (let i = 0; i < idx.length; i += 3) {
    if (i && i % BATCH === 0) yield;
    const a = joined(idx[i]), b = joined(idx[i + 1]), c = joined(idx[i + 2]);
    if (a === b || b === c || a === c) continue;
    if (faces) {
      const lo = Math.min(a,b,c), hi = Math.max(a,b,c);
      const face = (lo * stride + (a+b+c-lo-hi)) * stride + hi;
      if (faces.has(face)) continue;
      faces.add(face);
    }
    out.push(a, b, c);
  }
  return new Uint32Array(out);
}

/** Reorders triangles by group, then by the cell their first corner stands in. Cells grow with distance
 * from where the viewer sits, so the far seabed costs a few draws, not hundreds. */
export function* cellSteps(pos: ArrayLike<number>, idx: ArrayLike<number>, groupOf: (vertex: number) => number, groups = 1): Generator<void, { idx: Uint32Array; cells: Cell[][] }> {
  const seen = new Map<string | number, number>(), triangles: number[][] = [], owner: number[] = [];
  for (let i = 0; i < idx.length; i += 3) {
    if (i && i % BATCH === 0) yield;
    const v = idx[i], g = groupOf(v);
    const far = Math.hypot(pos[v * 3] - SEAT[0], pos[v * 3 + 2] - SEAT[1]);
    const size = SIZE * (far < 24 ? 1 : far < 48 ? 2 : far < 90 ? 4 : 12);
    const key = gridKey(g, size, Math.floor(pos[v * 3] / size), Math.floor(pos[v * 3 + 1] / size), Math.floor(pos[v * 3 + 2] / size));
    let at = seen.get(key);
    if (at === undefined) { seen.set(key, at = triangles.length); triangles.push([]); owner.push(g); }
    triangles[at].push(i);
  }
  const out = new Uint32Array(idx.length), cells: Cell[][] = Array.from({ length: groups }, () => []);
  let n = 0;
  for (let g = 0; g < groups; g++) for (let k = 0; k < triangles.length; k++) {
    if (owner[k] !== g) continue;
    const start = n, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const i of triangles[k]) for (let j = 0; j < 3; j++) {
      const v = out[n++] = idx[i + j];
      for (let a = 0; a < 3; a++) { const p = pos[v * 3 + a]; if (p < lo[a]) lo[a] = p; if (p > hi[a]) hi[a] = p; }
      if (n % BATCH === 0) yield;
    }
    cells[g].push({ start, count: n - start, x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, z: (lo[2] + hi[2]) / 2,
      half: hi.map((v, i) => (v - lo[i]) / 2),
      r: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 });
  }
  return { idx: out, cells };
}

// Synchronous callers use the same traversal as the staged upload.
export const coarser = (...args: Parameters<typeof coarserSteps>) => finish(coarserSteps(...args));
export const intoCells = (...args: Parameters<typeof cellSteps>) => finish(cellSteps(...args));

/** The cells inside the view, nearest to `eye` first so hidden pixels are skipped early. */
export function inView(cells: readonly Cell[], m: M4, eye?: ArrayLike<number>): Cell[] {
  const planes = sidePlanes(m);
  const seen = cells.filter(c => planes.every(p => p[0] * c.x + p[1] * c.y + p[2] * c.z + p[3] >
    -Math.abs(p[0]) * c.half[0] - Math.abs(p[1]) * c.half[1] - Math.abs(p[2]) * c.half[2] - .6));
  if (eye) {
    const far = (c: Cell) => Math.hypot(c.x - eye[0], c.y - eye[1], c.z - eye[2]) - c.r;
    seen.sort((a, b) => far(a) - far(b));
  }
  return seen;
}

/** True once the view differs enough from the last pick (`last`, kept up to date) to pick again. */
export function moved(m: M4, last: Float32Array): boolean {
  let most = 0;
  for (let i = 0; i < 16; i++) most = Math.max(most, Math.abs(m[i] - last[i]) / (i > 11 ? 20 : 1));
  if (most < .012) return false;
  last.set(m);
  return true;
}

/** The four sides of the view, as planes that face inward. */
export function sidePlanes(m: M4): number[][] {
  const planes: number[][] = [];
  for (const row of [0, 1]) for (const side of [1, -1]) {
    const p = [0, 4, 8, 12].map(k => m[3 + k] + side * m[row + k]), len = Math.hypot(p[0], p[1], p[2]) || 1;
    planes.push(p.map(v => v / len));
  }
  return planes;
}
