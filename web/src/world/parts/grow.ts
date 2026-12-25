// The gardener. What stands on the sea floor is grown from patches: a plate, a branch, one side of a boulder. Every patch
// keeps its own place on the painted sheet, whatever the detail, so nothing on it is ever painted twice and nothing is
// mirrored as it is with the animals. Lengths are in the thing's own height or width: y is up, the foot stands at 0.
import { type V3, add, clamp, cross, mix, norm, noise3, scale } from '../math';
import type { Cast, Field } from './sculpt';

export interface Patch {
  /** Its place on the sheet: how wide and high, in lengths. */
  w: number; h: number;
  /** The surface, u and v 0..1. Seen from outside, u runs to the right while v runs up. */
  at(u: number, v: number): V3;
  /** Squares along u and v, close by and far away. Far [0, 0]: left out. */
  near: readonly [number, number]; far: readonly [number, number];
  /** Leaves the end of v as a point (a tip) instead of an edge. */
  tip?: boolean;
  /** Seen from behind as well: thin things. */
  both?: boolean;
  normal?(p: V3, n: V3): V3;
  /** How open a point is to the water, 0..1. */
  ao?(p: V3, n: V3, u: number, v: number): number;
  /** Two numbers for the painter (Spot.c, Spot.t); u and v unless given. */
  mark?(u: number, v: number): readonly [number, number];
  /** 0..3, for the painter. */
  part?: number;
  /** Shares the place of an earlier patch on the sheet: for the many small ones that look alike. `place`: which part of it, 0..1. */
  like?: Patch;
  place?(u: number, v: number): readonly [number, number];
}

const GAP = .014;

/** A sheet as square as it gets, the tallest patches first. */
function lay(list: Patch[]) {
  const own = list.filter((p) => !p.like), area = own.reduce((s, p) => s + (p.w + GAP) * (p.h + GAP), 0);
  const wide = Math.max(Math.sqrt(area) * 1.06, ...own.map((p) => p.w)) + GAP, spot = new Map<Patch, [number, number]>();
  let x = GAP, y = GAP, row = 0;
  for (const p of [...own].sort((a, b) => b.h - a.h)) {
    if (x + p.w + GAP > wide + 1e-6 && x > GAP) { x = GAP; y += row + GAP; row = 0; }
    spot.set(p, [x, y]); x += p.w + GAP; row = Math.max(row, p.h);
  }
  return { spot, w: wide + GAP, h: y + row + GAP };
}

/** All patches as one body. `detail` 1 close by, 0 far away. */
export function grow(list: Patch[], detail: number): Cast {
  const sheet = lay(list), P: number[] = [], N: number[] = [], U: number[] = [], S: number[] = [], F: number[] = [], A: number[] = [], I: number[] = [];
  for (const p of list) {
    if (detail < .34 && p.far[0] === 0) continue;
    const size = (i: 0 | 1) => Math.max(1, Math.round(mix(p.far[i] || p.near[i] * .5, p.near[i], clamp(detail)))), nu = size(0), nv = size(1);
    const [sx, sy] = sheet.spot.get(p.like ?? p)!, own = p.like ?? p, e = .003;
    for (const side of p.both ? [1, -1] : [1]) {
      const base = P.length / 3, top: V3 = [0, 0, 0];
      if (p.tip) for (let k = 0; k < 4; k++) { const q = p.at(k / 4, 1); for (let m = 0; m < 3; m++) top[m] += q[m] / 4; }
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv, q = p.tip && j === nv ? top : p.at(u, v), V = Math.min(v, .994);
        const a = p.at(u + e, V), b = p.at(u - e, V), c = p.at(u, Math.min(1, V + e)), d = p.at(u, Math.max(0, V - e));
        let n = norm(cross(add(a, scale(b, -1)), add(c, scale(d, -1))));
        if (p.normal) n = p.normal(q, n);
        const ao = p.ao ? p.ao(q, n, u, v) : 1, m = p.mark ? p.mark(u, v) : [u, v], at = p.place ? p.place(u, v) : [u, v];
        P.push(...q); N.push(n[0] * side, n[1] * side, n[2] * side); U.push(v, (p.part ?? 0) + .02);
        S.push((sx + at[0] * own.w) / sheet.w, (sy + at[1] * own.h) / sheet.h, 1); F.push(m[0], m[1]); A.push(clamp(ao));
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1, last = p.tip && j === nv - 1;
        const tris = last ? [a, b, c] : [a, b, d, a, d, c];
        if (side < 0) tris.reverse();
        I.push(...tris);
      }
    }
  }
  let reach = 0;
  for (let i = 0; i < P.length; i += 3) reach = Math.max(reach, Math.hypot(P[i], P[i + 1], P[i + 2]));
  return { reach, pos: new Float32Array(P), nrm: new Float32Array(N), uv: new Float32Array(U), skin: new Float32Array(S), idx: new Uint32Array(I), fin: new Float32Array(F), ao: new Float32Array(A), sheet: { w: sheet.w, h: sheet.h } };
}

/** Darkness in folds and under ledges: how much of the water around a point is filled. */
export function shade(field: Field, p: V3, n: V3, reach = 1): number {
  let shut = 0, sum = 0;
  for (const [s, w] of [[.03, 1], [.075, .9], [.16, .7], [.3, .5]]) { const r = s * reach, d = field(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r); shut += w * clamp(1 - d / r); sum += w; }
  return 1 - .9 * shut / sum;
}

/** A lump seen from its middle: four sides and a top, each a patch. The field may fold as long as every ray leaves it once. */
export function lump(field: Field, core: V3, far: number, near: number, small: number, size: number, low = -.42, smooth = .02): Patch[] {
  const ray = (d: V3): V3 => {
    let a = 0, b = far;
    // Outwards in steps, then between the last two.
    for (let i = 1; i <= 28; i++) { const t = far * i / 28; if (field(core[0] + d[0] * t, core[1] + d[1] * t, core[2] + d[2] * t) > 0) { b = t; break; } a = t; }
    for (let i = 0; i < 9; i++) { const t = (a + b) / 2; if (field(core[0] + d[0] * t, core[1] + d[1] * t, core[2] + d[2] * t) > 0) b = t; else a = t; }
    return [core[0] + d[0] * a, core[1] + d[1] * a, core[2] + d[2] * a];
  };
  const normal = (p: V3): V3 => { const e = smooth, [x, y, z] = p; return norm([field(x + e, y, z) - field(x - e, y, z), field(x, y + e, z) - field(x, y - e, z), field(x, y, z + e) - field(x, y, z - e)]); };
  const bow = (t: number) => Math.tan(t * Math.PI / 4), ao = (p: V3, n: V3) => shade(field, p, n);
  const face = (to: (a: number, b: number) => V3, from: number): Patch => ({
    w: size, h: size * (1 - from) / 2, near: [near, Math.round(near * (1 - from) / 2)], far: [small, Math.max(2, Math.round(small * (1 - from) / 2))],
    at: (u, v) => ray(norm(to(bow(u * 2 - 1), bow(from + (1 - from) * v)))), normal, ao,
  });
  return [face((a, b) => [a, b, 1], low), face((a, b) => [-a, b, -1], low), face((a, b) => [1, b, -a], low), face((a, b) => [-1, b, a], low), face((a, b) => [a, 1, -b], -1)];
}

/** A branch or trunk along a line of points: `r` its thickness at (0..1 along, turn 0..2 pi). */
export function stem(line: V3[], r: (t: number, a: number) => number, near: readonly [number, number], far: readonly [number, number], more: Partial<Patch> = {}, thick = r(.3, 0), turn = 0): Patch {
  const n = line.length - 1, on = (t: number): V3 => {
    const s = clamp(t) * n, i = Math.min(n - 1, Math.floor(s)), f = s - i, a = line[Math.max(0, i - 1)], b = line[i], c = line[i + 1], d = line[Math.min(n, i + 2)];
    return [0, 1, 2].map((k) => b[k] + .5 * f * (c[k] - a[k] + f * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + f * (3 * (b[k] - c[k]) + d[k] - a[k])))) as V3;
  };
  let long = 0; for (let i = 0; i < n; i++) long += Math.hypot(...add(line[i + 1], scale(line[i], -1)));
  // One frame for the whole branch: it bends too little to twist.
  const whole = norm(add(line[n], scale(line[0], -1))), side = norm(cross(whole, Math.abs(whole[1]) > .8 ? [0, 0, 1] : [0, 1, 0]));
  return {
    w: Math.min(1.4, 2 * Math.PI * thick), h: long, near, far, ...more,
    at: (u, v) => {
      const a = u * 2 * Math.PI + turn, d = norm(add(on(Math.min(1, v + .02)), scale(on(Math.max(0, v - .02)), -1))), x = norm(cross(cross(d, side), d)), z = cross(d, x);
      return add(on(v), scale(add(scale(x, Math.cos(a)), scale(z, Math.sin(a))), r(v, a)));
    },
  };
}

/** Turned on a wheel, but as uneven as we like: `line` gives [radius, height] along v, for every turn. */
export const turned = (line: (v: number, a: number) => readonly [number, number], near: readonly [number, number], far: readonly [number, number], w: number, h: number, more: Partial<Patch> = {}, foot: V3 = [0, 0, 0], lean: V3 = [0, 1, 0]): Patch => {
  const up = norm(lean), x = norm(cross(up, Math.abs(up[2]) > .8 ? [1, 0, 0] : [0, 0, 1])), z = cross(up, x);
  return { w, h, near, far, ...more, at: (u, v) => { const a = u * 2 * Math.PI, [r, y] = line(v, a); return add(foot, add(scale(up, y), add(scale(x, r * Math.cos(a)), scale(z, r * Math.sin(a))))); } };
};

/** The same numbers every time. */
export const dice = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
/** Uneven all round without a seam. About -.5..+.5. */
export const rough = (x: number, y: number, z: number, octaves = 4): number => { let s = 0, a = 1, f = 1, sum = 0; for (let i = 0; i < octaves; i++) { s += a * (noise3(x * f + i * 7.1, y * f + 3.3 * i, z * f) - .5); sum += a; a *= .5; f *= 2.07; } return s / sum * 1.6; };
