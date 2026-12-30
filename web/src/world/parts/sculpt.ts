// The sculptor. Each animal is modelled like clay: rounded masses (skull, muscle, belly) melt into one another,
// folds and sockets are pressed in, and the result is wrapped in one continuous skin of small triangles.
// Fins are thin foils that grow out of the flesh. Nothing is loaded from a model file.
// Lengths are in body lengths: x runs from the nose (+.5) to the tail (-.5), y is up, z is the animal's side.
import { type V3, add, clamp, cross, mix, norm, scale, smooth } from '../math';

/** How far a point is from the animal's skin, roughly: below zero inside. Only asked for z >= 0, the other side mirrors it. */
export type Field = (x: number, y: number, z: number) => number;

export const melt = (a: number, b: number, k: number): number => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
/** Keeps only what is inside both. */
export const carve = (a: number, b: number, k: number): number => -melt(-a, -b, k);

/** An egg, turned by `turn` in the side view. */
export function egg(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, turn = 0): Field {
  const c = Math.cos(turn), s = Math.sin(turn);
  return (x, y, z) => {
    const X = x - cx, Y = y - cy, a = (X * c + Y * s) / rx, b = (Y * c - X * s) / ry, d = (z - cz) / rz;
    const k = Math.sqrt(a * a + b * b + d * d);
    if (k < 1e-4) return -Math.min(rx, ry, rz);
    const e = Math.sqrt(a * a / (rx * rx) + b * b / (ry * ry) + d * d / (rz * rz));
    return k * (k - 1) / e;
  };
}

/** A limb between two points, thick at one end and thin at the other. */
export function limb(a: V3, b: V3, ra: number, rb: number, flat = 1): Field {
  const X = b[0] - a[0], Y = b[1] - a[1], Z = b[2] - a[2], q = 1 / (X * X + Y * Y + Z * Z);
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * X + py * Y + pz * Z) * q);
    return Math.hypot(px - X * t, (py - Y * t) / flat, pz - Z * t) - (ra + (rb - ra) * t);
  };
}

/** A smooth line through [at, value, value ...] rows, ready to be read many times. */
export function curve(rows: number[][], n = 256): (at: number, k: number) => number {
  const wide = rows[0].length - 1, out = new Float32Array((n + 1) * wide), from = rows[0][0], span = rows[rows.length - 1][0] - from;
  let i = 0;
  for (let j = 0; j <= n; j++) {
    const u = from + span * j / n;
    while (i < rows.length - 2 && rows[i + 1][0] < u) i++;
    const a = rows[Math.max(0, i - 1)], b = rows[i], c = rows[i + 1], d = rows[Math.min(rows.length - 1, i + 2)], h = c[0] - b[0] || 1, t = clamp((u - b[0]) / h);
    for (let k = 1; k <= wide; k++) {
      // Monotone slopes: a smooth line that never bulges past its own points.
      const s = (c[k] - b[k]) / h, l = i > 0 ? (b[k] - a[k]) / (b[0] - a[0]) : s, r = i < rows.length - 2 ? (d[k] - c[k]) / (d[0] - c[0]) : s;
      const m0 = l * s <= 0 ? 0 : 2 * l * s / (l + s), m1 = r * s <= 0 ? 0 : 2 * r * s / (r + s), t2 = t * t, t3 = t2 * t;
      out[j * wide + k - 1] = (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * h * m0 + (3 * t2 - 2 * t3) * c[k] + (t3 - t2) * h * m1;
    }
  }
  return (at, k) => {
    const s = clamp((at - from) / span) * n, j = Math.min(n - 1, Math.floor(s)), f = s - j;
    return out[j * wide + k] * (1 - f) + out[(j + 1) * wide + k] * f;
  };
}

/** The trunk: rows of [along 0 nose .. 1 tail, half width, height above the middle line, depth below it, middle line, squareness]. */
export function trunk(rows: number[][]): Field {
  const c = curve(rows.map(r => r.length > 5 ? r : [...r, 2]));
  const from = rows[0][0], to = rows[rows.length - 1][0];
  return (x, y, z) => {
    const u = .5 - x, k = u < from ? from : u > to ? to : u, w = Math.max(.0012, c(k, 0)), dy = y - c(k, 3), h = Math.max(.0012, dy > 0 ? c(k, 1) : c(k, 2)), p = c(k, 4);
    const a = Math.abs(z) / w, b = Math.abs(dy) / h, over = u < from ? from - u : u > to ? u - to : 0;
    const r = p === 2 ? Math.sqrt(a * a + b * b) : (a ** p + b ** p) ** (1 / p);
    // Distance across the oval, eased by its steepest side.
    const e = r < 1e-4 ? 1 / Math.min(w, h) : Math.sqrt((a / w) ** 2 + (b / h) ** 2) / Math.sqrt(a * a + b * b);
    const d = (r - 1) / e;
    return over ? Math.hypot(Math.max(0, d), over) + Math.min(0, d) * .2 : d;
  };
}

/** A fin: rows of [along the span 0..1, front edge, back edge], both measured backwards from the root. */
export interface Blade {
  /** 1 tail, 2 at the side (made twice), 3 on the middle line. */
  part: 1 | 2 | 3;
  root: V3; span: V3; long: number; edge: number[][];
  chord?: V3;
  /** Half its thickness against its width, how it curls (up or down, in span lengths), how thick the root is. */
  thick?: number; curl?: number; root2?: number;
  /** Bumps along the front edge, and notches at the back between the rays. */
  knobs?: number; notch?: number;
  ribs?: number;
  /** Both lobes of a fluke: a side fin that belongs to the tail. */
  pair?: boolean;
  /** A thin sheet standing on the body, as on fish: the span runs along its foot and the chord out to its free edge. */
  fan?: boolean;
  /** Bends with the body along its whole width, like a ray's wing. */
  flow?: boolean;
  /** Too small to be worth drawing far away. */
  small?: boolean;
}

/** A fin's outline as rows, read from a drawn line of points: `along` picks the direction that is walked. */
export function outline(points: [number, number][], along: 0 | 1, rows = 24, closed = true): number[][] {
  const n = points.length, line: number[][] = [], other = 1 - along;
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < 6; k++) {
    const g = (j: number) => points[closed ? (j + n) % n : Math.max(0, Math.min(n - 1, j))], [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)], t = k / 6;
    line.push([0, 1].map(m => b[m] + .5 * t * (c[m] - a[m] + t * (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m] + t * (3 * (b[m] - c[m]) + d[m] - a[m])))));
  }
  if (!closed) line.push([...points[n - 1]]);
  const lo = Math.min(...line.map(p => p[along])), hi = Math.max(...line.map(p => p[along])), out: number[][] = [];
  for (let i = 0; i <= rows; i++) {
    const at = lo + (hi - lo) * Math.min(.998, Math.max(.002, i / rows)); let a = Infinity, b = -Infinity;
    for (let j = 0; j < line.length - (closed ? 0 : 1); j++) {
      const p = line[j], q = line[(j + 1) % line.length];
      if ((p[along] - at) * (q[along] - at) > 0 || p[along] === q[along]) continue;
      const v = p[other] + (q[other] - p[other]) * (at - p[along]) / (q[along] - p[along]);
      a = Math.min(a, v); b = Math.max(b, v);
    }
    if (a <= b) out.push([i / rows, a, b]);
  }
  out[0][0] = 0; out[out.length - 1][0] = 1;
  return Object.assign(out, { from: lo, to: hi });
}

export interface Eye { at: V3; r: number; look: V3 }

export interface Form {
  /** The box round the flesh: x from, x to, y from, y to, z to. */
  box: [number, number, number, number, number];
  field: Field;
  blades: Blade[];
  eye?: Eye;
  /** Triangles per body length at full detail. */
  fine: number;
  /** The fewest cells a body length may be cut into, far away. 26 unless told: a stone needs less than an animal. */
  least?: number;
  /** It stands upright: only what is truly level is painted from above, or its head would show again on its flanks. */
  tall?: boolean;
  /** GLSL: void paint(Spot s, inout Coat c). */
  skin: string;
  /** Extra geometry in body lengths, painted as the given part. Part 0 wears the paint of the skin it grows from. `detail`: how close it is looked at. */
  more?: (tube: (points: V3[], radius: (t: number) => number, part: number, sides?: number) => void, detail: number) => void;
  iris?: V3;
  /** Carries the eight loose squares that become bubbles, sand or a meal. */
  props?: boolean;
  /** The trunk's own rows. A far-off copy is drawn straight from them, with very few triangles. */
  rows?: number[][];
  /** Numbers the painter needs, by name. */
  inks?: Record<string, number[]>;
  /** Not modelled in clay at all: corals and rocks are grown (grow.ts). */
  build?: (detail: number) => Cast;
}

export interface Cast {
  pos: Float32Array; nrm: Float32Array; uv: Float32Array; skin: Float32Array; idx: Uint32Array;
  /** Only for the painter: across and along the fin, and how open the skin is to the water. */
  fin: Float32Array; ao: Float32Array;
  /** Width over height of the painted sheet, and how many body lengths it is wide. */
  sheet: { w: number; h: number };
  /** From the middle to the furthest tip. */
  reach: number;
}

const EDGE = .012;

/** The ride sees its animals from behind and above, on a small glass, so it may ask for less than the sea does. */
export interface Fit {
  /** At most so many corners. The flesh gives way, the fins stay as they are. */
  most?: number;
  /** How much of the painted sheet a length along the body gets, and how much its belly and the undersides of its fins. 1: all of it. */
  along?: number; below?: number;
  /** How much longer than wide the pieces of skin are. An animal is straight along its back and narrow at its tail: long pieces keep even a thin stem whole, whatever `most` says. */
  slim?: number;
}

/** Lays tiles on a sheet that is about square, the tallest first. */
function shelves(tiles: { x: number; y: number; w: number; h: number }[], G = EDGE): { w: number; h: number } {
  const wide = Math.max(Math.sqrt(tiles.reduce((s, t) => s + (t.w + G) * (t.h + G), 0)) * 1.06, ...tiles.map((t) => t.w)) + G;
  let x = G, y = G, row = 0, w = 0;
  for (const t of [...tiles].sort((a, b) => b.h - a.h)) {
    if (x > G && x + t.w > wide) { x = G; y += row + G; row = 0; }
    t.x = x; t.y = y; x += t.w + G; row = Math.max(row, t.h); w = Math.max(w, x);
  }
  return { w, h: y + row + G };
}

/** Wraps the flesh in triangles: one half, then its mirror. */
function wrap(form: Form, cells: number, slim = 1) {
  const { field, box } = form, h = 1 / cells, H = h * slim, [x0, x1, y0, y1, z1] = box;
  const nx = Math.ceil((x1 - x0) / H) + 3, ny = Math.ceil((y1 - y0) / h) + 3, nz = Math.ceil(z1 / h) + 3, B = 4;
  const X = (i: number) => x0 + (i - 1) * H, Y = (j: number) => y0 + (j - 1) * h, Z = (k: number) => (k - .5) * h;
  const at = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
  const v = new Float32Array(nx * ny * nz).fill(1), reach = h * B * 1.35 * Math.sqrt((slim * slim + 2) / 3);
  // Only the water close to the skin is looked at in full.
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const near = field(X(i + B / 2), Y(j + B / 2), Math.abs(Z(k + B / 2)));
    const ke = Math.min(nz, k + B), je = Math.min(ny, j + B), ie = Math.min(nx, i + B);
    for (let c = k; c < ke; c++) for (let b = j; b < je; b++) for (let a = i; a < ie; a++)
      v[at(a, b, c)] = Math.abs(near) > reach ? near : field(X(a), Y(b), Math.abs(Z(c)));
  }
  const id = new Int32Array(nx * ny * nz).fill(-1), pos: number[] = [], quads: number[] = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0, n = 0, sx = 0, sy = 0, sz = 0;
    const o = at(i, j, k);
    for (let c = 0; c < 8; c++) if (v[o + (c & 1) + (c >> 1 & 1) * nx + (c >> 2) * nx * ny] < 0) mask |= 1 << c;
    if (mask === 0 || mask === 255) continue;
    for (let c = 0; c < 8; c++) for (const bit of [1, 2, 4]) {
      if (c & bit) continue;
      const e = c | bit;
      if (!(mask >> c & 1) === !(mask >> e & 1)) continue;
      const a = v[o + (c & 1) + (c >> 1 & 1) * nx + (c >> 2) * nx * ny], b = v[o + (e & 1) + (e >> 1 & 1) * nx + (e >> 2) * nx * ny], t = a / (a - b);
      sx += (c & 1) + (bit === 1 ? t : 0); sy += (c >> 1 & 1) + (bit === 2 ? t : 0); sz += (c >> 2) + (bit === 4 ? t : 0); n++;
    }
    id[o] = pos.length / 3;
    pos.push(X(i) + sx / n * H, Y(j) + sy / n * h, k === 0 ? 0 : Z(k) + sz / n * h);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) quads.push(a, c, b, a, d, c); else quads.push(a, b, c, a, c, d); };
  for (let k = 0; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = at(i, j, k), s = v[o] < 0;
    if (k > 0 && s !== v[o + 1] < 0) quad(id[o - nx - nx * ny], id[o - nx * ny], id[o], id[o - nx], !s);
    if (k > 0 && s !== v[o + nx] < 0) quad(id[o - 1 - nx * ny], id[o - 1], id[o], id[o - nx * ny], !s);
    if (s !== v[o + nx * ny] < 0) quad(id[o - 1 - nx], id[o - nx], id[o], id[o - 1], !s);
  }
  return { pos, quads, h };
}

/** A plain tube along the trunk, for a fish a finger's width long. */
function loft(rows: number[][], rings: number, half: number) {
  const c = curve(rows), from = rows[0][0], to = rows[rows.length - 1][0], pos: number[] = [], quads: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings, u = from + (to - from) * t ** 1.35, end = i === 0 ? .25 : 1;
    for (let j = 0; j <= half; j++) {
      const a = -Math.PI / 2 + Math.PI * j / half, s = Math.sin(a);
      pos.push(.5 - u, c(u, 3) + (s > 0 ? c(u, 1) : c(u, 2)) * s * end, j === 0 || j === half ? 0 : c(u, 0) * Math.cos(a) * end);
      if (i && j) { const k = i * (half + 1) + j; quads.push(k - half - 2, k - half - 1, k, k - half - 2, k, k - 1); }
    }
  }
  return { pos, quads, h: .03 };
}

export function slope(field: Field, x: number, y: number, z: number, e: number): V3 {
  const f = (a: number, b: number, c: number) => field(a, b, Math.abs(c));
  return [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)];
}

/** How open a point of skin is to the water around it: folds and armpits are dark. */
function open(field: Field, p: V3, n: V3): number {
  let shut = 0, sum = 0;
  for (const [s, w] of [[.008, 1], [.02, .9], [.045, .7], [.09, .5]]) { const d = field(p[0] + n[0] * s, p[1] + n[1] * s, Math.abs(p[2] + n[2] * s)); shut += w * clamp(1 - d / s); sum += w; }
  return 1 - .85 * shut / sum;
}

/** How many cells a body length may have so that the skin stays under `most` corners: felt out on a rough copy. */
function within(form: Form, cells: number, most: number, slim = 1): number {
  const rough = 34, quads = wrap(form, Math.min(rough, cells), slim).quads.length * 2;
  return quads ? Math.min(cells, Math.max(slim > 1 ? 60 : form.least ?? 26, Math.min(rough, cells) * Math.sqrt(Math.max(1200, most) / quads) * .97)) : cells;
}

/** Builds the whole animal. `detail` 1 is the closest look, .12 a far one; the painted sheet fits them all. */
export function sculpt(form: Form, detail: number, fit?: Fit): Cast {
  if (form.build) return form.build(detail);
  const { field, box: [x0, x1, y0, y1, z1] } = form;
  const P: number[] = [], N: number[] = [], U: number[] = [], S: number[] = [], F: number[] = [], A: number[] = [], I: number[] = [];
  // The sheet: the flank, the back and the belly under each other, then every fin.
  const W = x1 - x0, G = EDGE, side = y1 - y0, plan = 2 * z1;
  const tiles: { x: number; y: number; w: number; h: number }[] = [];
  let shelf = 2 * side + 2 * plan + 5 * G, row = 0, x = G;
  for (const b of form.blades) for (let f = 0; f < (b.part === 2 || b.pair ? 2 : 1); f++) {
    const lo = Math.min(...b.edge.map(e => e[1])), hi = Math.max(...b.edge.map(e => e[2])), w = b.long, h = hi - lo;
    if (x + w + G > W + 2 * G) { shelf += row + G; row = 0; x = G; }
    tiles.push({ x, y: shelf, w, h }); x += w + G; row = Math.max(row, h);
  }
  let sheet = { w: Math.max(W + 2 * G, ...tiles.map(t => t.x + t.w + G)), h: shelf + row + G };
  // Flank, back, belly and the other flank: where each lies, and how large it is painted.
  const kx = fit?.along ?? 1, under = fit?.below ?? 1, charts = [[side, 1], [plan, 1], [plan, under], [side, 1]].map(([h, k]) => ({ x: G, y: 0, w: W * kx * (.5 + .5 * k), h: h * k, k }));
  charts[0].y = G; charts[1].y = side + 2 * G; charts[2].y = side + 3 * G + plan; charts[3].y = side + 2 * plan + 4 * G;
  if (fit) { let i = 0; for (const b of form.blades) for (let f = 0; f < (b.part === 2 || b.pair ? 2 : 1); f++, i++) if (f) { tiles[i].w *= under; tiles[i].h *= under; } sheet = shelves([...charts, ...tiles]); }
  const put = (p: V3, n: V3, u: number, part: number, s: number, t: number, flip: number, c: number, along: number, ao: number) => {
    P.push(...p); N.push(...n); U.push(u, part); S.push(s / sheet.w, t / sheet.h, flip); F.push(c, along); A.push(ao); return P.length / 3 - 1;
  };

  const far = detail < .4 && form.rows;
  // How many corners a fin takes, so that the flesh knows what is left for it.
  const finOf = (b: Blade) => { const both = b.part === 2 || !!b.pair, tiny = far && detail < .2, ribs = tiny ? b.part === 2 ? 3 : 5 : Math.max(5, Math.round((b.ribs ?? 26) * Math.min(1, .3 + detail))), n = tiny ? 2 : b.fan ? Math.max(3, Math.round(6 * Math.min(1, .3 + detail))) : Math.max(4, Math.round(12 * Math.min(1, .3 + detail))); return { both, ribs, n }; };
  let cells = fit?.slim ? form.fine : Math.max(form.least ?? 26, form.fine * Math.min(1, .2 + .8 * detail));
  if (fit?.most && !far) cells = within(form, cells, fit.most - form.blades.reduce((k, b) => { const { both, ribs, n } = finOf(b); return k + ribs * n * 12 * (both ? 2 : 1); }, form.eye ? (detail > .4 ? 2352 : 600) : 0), fit.slim);
  const { pos, quads, h } = far ? loft(far, Math.round(7 + 38 * detail), detail < .2 ? 4 : 6) : wrap(form, cells, fit?.slim);
  const count = pos.length / 3, nrm: V3[] = [], ao: number[] = [];
  for (let i = 0; i < count; i++) {
    let p: V3 = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    const mid = p[2] === 0;
    // Settle every corner onto the skin itself.
    if (!far) for (let k = 0; k < 2; k++) {
      const e = h * .3, g = slope(field, ...p, e), q = (g[0] ** 2 + g[1] ** 2 + g[2] ** 2) / (4 * e * e), d = field(p[0], p[1], Math.abs(p[2]));
      const s = clamp(d / Math.max(.05, q), -h, h) / (2 * e);
      // A tip finer than one cell could be thrown off the paint.
      p = [clamp(p[0] - g[0] * s, x0, x1), clamp(p[1] - g[1] * s, y0, y1), mid ? 0 : clamp(p[2] - g[2] * s, 0, z1)];
    }
    pos[i * 3] = p[0]; pos[i * 3 + 1] = p[1]; pos[i * 3 + 2] = p[2];
    const g = slope(field, ...p, far ? .012 : h * .55); if (mid) g[2] = 0;
    const n = norm(g); nrm.push(n); ao.push(open(field, p, n));
  }
  const known = new Map<number, number>();
  const corner = (i: number, chart: number, mirror: number) => {
    if (chart === 0 && mirror < 0) chart = 3;
    const key = (i * 4 + chart) * 2 + (mirror < 0 ? 1 : 0), had = known.get(key);
    if (had !== undefined) return had;
    const p: V3 = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2] * mirror], n: V3 = [nrm[i][0], nrm[i][1], nrm[i][2] * mirror];
    const o = charts[chart], s = o.x + (p[0] - x0) / W * o.w, t = o.y + (chart === 0 || chart === 3 ? p[1] - y0 : z1 + p[2]) * o.k;
    const v = put(p, n, clamp(.5 - p[0]), 0, s, t, 1, 0, 0, ao[i]);
    known.set(key, v); return v;
  };
  for (let q = 0; q < quads.length; q += 3) {
    const a = quads[q], b = quads[q + 1], c = quads[q + 2];
    const up = nrm[a][1] + nrm[b][1] + nrm[c][1], out = nrm[a][2] + nrm[b][2] + nrm[c][2];
    const chart = Math.abs(up) > out * 1.15 + (form.tall ? 1.2 : 0) ? up > 0 ? 1 : 2 : 0;
    I.push(corner(a, chart, 1), corner(b, chart, 1), corner(c, chart, 1), corner(a, chart, -1), corner(c, chart, -1), corner(b, chart, -1));
  }

  const flesh = P.length / 3; let tile = 0;
  for (const b of form.blades) {
    const { both, ribs, n } = finOf(b);
    if (b.small && detail < .2) { tile += both ? 2 : 1; continue; }
    const span = norm(b.span), back0 = b.chord ?? [-1, 0, 0], k = back0[0] * span[0] + back0[1] * span[1] + back0[2] * span[2];
    const chord = norm(add(back0, scale(span, -k))), face = both ? norm(cross(span, chord)) : [0, 0, 1] as V3;
    if (both && face[1] < 0) for (let i = 0; i < 3; i++) face[i] *= -1;
    const edge = curve(b.edge), lo = Math.min(...b.edge.map(e => e[1])), rootWide = edge(0, 1) - edge(0, 0);
    for (const mirror of both ? [1, -1] : [1]) for (const top of [1, -1]) {
      const spot = tiles[both && top < 0 ? tile + 1 : tile], big = both && top < 0 ? under : 1, base = P.length / 3;
      for (let i = 0; i <= ribs; i++) {
        const t = i / ribs, s = b.fan ? t : 1 - (1 - t) ** 1.25;
        let fore = edge(s, 0), aft = edge(s, 1);
        if (b.knobs) fore -= b.knobs * Math.max(0, Math.sin(s * 47 + 1)) ** 2 * Math.sin(Math.PI * Math.min(1, s * 1.05));
        if (b.notch) aft -= b.notch * (.5 + .5 * Math.cos(s * 40)) * smooth(0, .3, s);
        const wide = Math.max(.0004, aft - fore);
        for (let j = 0; j <= n; j++) {
          const c = .5 - .5 * Math.cos(j / n * Math.PI), body = 2.9 * (.2969 * Math.sqrt(c) - .126 * c - .3516 * c * c + .2843 * c ** 3 - .1036 * c ** 4);
          const slim = (1 - .45 * s) * Math.sqrt(Math.max(0, 1 - s ** 6)), root = (b.root2 ?? .5) * rootWide * Math.max(0, 1 - s / .22) ** 2.4 * Math.sin(Math.PI * clamp(c, .04, .96)) ** .6;
          const lift = b.fan ? (b.thick ?? .005) * (1 - .8 * c) * Math.sqrt(Math.min(1, wide * 40)) : (b.thick ?? .1) * wide * body * slim + root * .34, curl = (b.curl ?? 0) * b.long * s * s;
          const off = top * lift + curl;
          let p = add(b.root, add(scale(span, s * b.long), add(scale(chord, fore + wide * c), scale(face, off))));
          // Roundness across the foil.
          const lean = top * (j === 0 ? 0 : 1);
          let q = b.fan ? scale(face, top) : norm(add(scale(face, lean * (.35 + .65 * Math.min(1, 3.2 * c)) + (j === n ? top * .3 : 0)), scale(chord, (c < .5 ? -1 : .35) * (1 - Math.min(1, 3.4 * Math.min(c, 1 - c + .12))) * .9)));
          const d = field(p[0], p[1], Math.abs(p[2])), near = 1 - smooth(-.004, b.fan ? .016 : .055, d);
          if (near > 0) q = norm(add(scale(q, 1 - .85 * near), scale(norm(slope(field, ...p, .006)), .85 * near)));
          const shade = 1 - .4 * near * (1 - near) * 4 * .5;
          if (mirror < 0) { p = [p[0], p[1], -p[2]]; q = [q[0], q[1], -q[2]]; }
          put(p, q, clamp(b.part === 2 && !b.flow ? .5 - b.root[0] : b.part === 1 ? 1 : .5 - p[0]), b.part + .02 + .95 * (b.fan ? c : s), spot.x + s * b.long * big, spot.y + (fore - lo + wide * c) * big, both ? mirror : top, b.fan ? s : c, b.fan ? c : s, shade);
        }
      }
      for (let i = 0; i < ribs; i++) for (let j = 0; j < n; j++) {
        const a = base + i * (n + 1) + j, q = [a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1];
        if (top * mirror < 0) q.reverse();
        I.push(...q);
      }
    }
    tile += both ? 2 : 1;
  }

  if (form.eye) for (const mirror of [1, -1]) {
    const { at, r } = form.eye, n = detail > .4 ? 14 : detail < .2 ? 4 : 7, base = P.length / 3;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const a = i / n * Math.PI, b = j / n * Math.PI * 2, q: V3 = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)];
      put([at[0] + q[0] * r, at[1] + q[1] * r, (at[2] + q[2] * r) * mirror], [q[0], q[1], q[2] * mirror], .5 - at[0], 24, 0, 0, 1, 0, 0, 1);
      if (i && j) { const k = base + i * (n + 1) + j; I.push(k - n - 2, k - n - 1, k, k - n - 2, k, k - 1); }
    }
  }
  form.more?.((points, radius, part, sides = 5) => {
    const base = P.length / 3; let s = 0, t = 0, best = 9;
    // It wears the paint of the nearest piece of skin.
    if (!part) for (let i = 0; i < flesh * 3; i += 3) { const d = Math.hypot(P[i] - points[0][0], P[i + 1] - points[0][1], P[i + 2] - points[0][2]); if (d < best) { best = d; s = S[i] * sheet.w; t = S[i + 1] * sheet.h; } }
    points.forEach((p, i) => {
      const d = norm(add(points[Math.min(points.length - 1, i + 1)], scale(points[Math.max(0, i - 1)], -1))), a = norm(cross(d, Math.abs(d[2]) > .9 ? [0, 1, 0] : [0, 0, 1])), b = cross(d, a), r = radius(i / (points.length - 1));
      for (let j = 0; j < sides; j++) {
        const w = j / sides * Math.PI * 2, n = add(scale(a, Math.cos(w)), scale(b, Math.sin(w)));
        put(add(p, scale(n, r)), n, clamp(.5 - p[0]), part, s, t, 1, 0, i / (points.length - 1), 1);
        if (i) { const k = base + i * sides + j, l = base + i * sides + (j + 1) % sides; I.push(k - sides, k, l - sides, l - sides, k, l); }
      }
    });
  }, detail);
  if (form.props) for (let i = 0; i < 8; i++) {
    const base = P.length / 3;
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put([a * .01, b * .01, i * .01], [0, 0, 1], .5, 35, 0, 0, 1, 0, 0, 1);
    I.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
  }
  let reach = 0; for (let i = 0; i < P.length; i += 3) reach = Math.max(reach, Math.hypot(P[i], P[i + 1], P[i + 2]));
  return { reach, pos: new Float32Array(P), nrm: new Float32Array(N), uv: new Float32Array(U), skin: new Float32Array(S), idx: new Uint32Array(I), fin: new Float32Array(F), ao: new Float32Array(A), sheet };
}

/** One piece of somebody dressed: its own flesh or cloth, seen from all six sides, so nothing it wears is smeared or mirrored. */
export interface Piece {
  box: [number, number, number, number, number, number]; field: Field;
  /** Cells to one length. */
  fine: number;
  /** Read as `s.c` by the paint. */
  id: number;
  /** Without its small folds, when the paint folds the light on them. Then a far coarser skin looks the same. */
  plain?: Field;
}
/** A line of hair, a stick, a wire. `like`: it wears the paint of this piece, taken where it leaves it. */
interface Tube { points: V3[]; radius: (t: number) => number; part: number; sides: number; like?: number }
/** Somebody sits with their back to you: how much of the sheet the back, the front, below, above and both sides get. */
const SIDES = [1, .5, .35, .9, 1, 1];

export function pieces(list: Piece[], detail: number): { tube(points: V3[], radius: (t: number) => number, part: number, sides?: number, like?: number): void; done(): Cast } {
  const P: number[] = [], N: number[] = [], U: number[] = [], S: number[] = [], F: number[] = [], A: number[] = [], I: number[] = [], tubes: Tube[] = [];
  const size = list.map((l) => 1 / Math.max(12, l.fine * Math.min(1, .25 + .75 * detail)));
  const inBox = (l: Piece, p: V3, m: number) => p[0] > l.box[0] - m && p[0] < l.box[1] + m && p[1] > l.box[2] - m && p[1] < l.box[3] + m && p[2] > l.box[4] - m && p[2] < l.box[5] + m;
  const near = (p: V3) => { let d = 9; for (const l of list) if (inBox(l, p, .1)) d = Math.min(d, l.field(...p)); return d; };
  const made = list.map((l, me) => {
    const [x0, x1, y0, y1, z0, z1] = l.box, h = size[me], nx = Math.ceil((x1 - x0) / h) + 3, ny = Math.ceil((y1 - y0) / h) + 3, nz = Math.ceil((z1 - z0) / h) + 3, B = 4, reach = h * B * 1.6;
    const X = (i: number) => x0 + (i - 1) * h, Y = (j: number) => y0 + (j - 1) * h, Z = (k: number) => z0 + (k - 1) * h, at = (i: number, j: number, k: number) => (k * ny + j) * nx + i, v = new Float32Array(nx * ny * nz).fill(1);
    for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
      const d = l.field(X(i + B / 2), Y(j + B / 2), Z(k + B / 2)), ke = Math.min(nz, k + B), je = Math.min(ny, j + B), ie = Math.min(nx, i + B);
      for (let c = k; c < ke; c++) for (let b = j; b < je; b++) for (let a = i; a < ie; a++) v[at(a, b, c)] = Math.abs(d) > reach ? d : l.field(X(a), Y(b), Z(c));
    }
    const id = new Int32Array(nx * ny * nz).fill(-1), pos: V3[] = [], nrm: V3[] = [], ao: number[] = [], hid: boolean[] = [], e = Math.min(.009, h * .5), light = l.plain ?? l.field;
    const up = (f: Field, p: V3, e: number): V3 => [f(p[0] + e, p[1], p[2]) - f(p[0] - e, p[1], p[2]), f(p[0], p[1] + e, p[2]) - f(p[0], p[1] - e, p[2]), f(p[0], p[1], p[2] + e) - f(p[0], p[1], p[2] - e)];
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let mask = 0, n = 0, sx = 0, sy = 0, sz = 0; const o = at(i, j, k);
      for (let c = 0; c < 8; c++) if (v[o + (c & 1) + (c >> 1 & 1) * nx + (c >> 2) * nx * ny] < 0) mask |= 1 << c;
      if (mask === 0 || mask === 255) continue;
      for (let c = 0; c < 8; c++) for (const bit of [1, 2, 4]) {
        if (c & bit) continue; const f = c | bit; if (!(mask >> c & 1) === !(mask >> f & 1)) continue;
        const a = v[o + (c & 1) + (c >> 1 & 1) * nx + (c >> 2) * nx * ny], b = v[o + (f & 1) + (f >> 1 & 1) * nx + (f >> 2) * nx * ny], t = a / (a - b);
        sx += (c & 1) + (bit === 1 ? t : 0); sy += (c >> 1 & 1) + (bit === 2 ? t : 0); sz += (c >> 2) + (bit === 4 ? t : 0); n++;
      }
      // Settle every corner onto the cloth itself.
      const q: V3 = [X(i) + sx / n * h, Y(j) + sy / n * h, Z(k) + sz / n * h], g = up(l.field, q, h * .3), steep = (g[0] ** 2 + g[1] ** 2 + g[2] ** 2) / (.36 * h * h), s = clamp(l.field(...q) / Math.max(.05, steep), -h * .5, h * .5) / (.6 * h);
      const p: V3 = [clamp(q[0] - g[0] * s, x0, x1), clamp(q[1] - g[1] * s, y0, y1), clamp(q[2] - g[2] * s, z0, z1)], m = norm(up(light, p, e));
      id[o] = pos.length; pos.push(p); nrm.push(m);
      // Deep inside another piece: nobody will ever see it.
      hid.push(list.some((w, i) => i !== me && inBox(w, p, 0) && w.field(...p) < -.4 * Math.max(h, size[i])));
      let shut = 0, sum = 0; if (!hid[hid.length - 1]) for (const [s, w] of [[.010, 1], [.025, .9], [.055, .7], [.10, .5]]) { shut += w * clamp(1 - near([p[0] + m[0] * s, p[1] + m[1] * s, p[2] + m[2] * s]) / s); sum += w; }
      ao.push(1 - .85 * shut / Math.max(1, sum));
    }
    const tris: number[] = [], tri = (a: number, b: number, c: number) => {
      if (hid[a] && hid[b] && hid[c]) return;
      const n = [0, 1, 2].map((k) => nrm[a][k] + nrm[b][k] + nrm[c][k]), m = n.map(Math.abs), k = m[0] >= m[1] && m[0] >= m[2] ? 0 : m[1] >= m[2] ? 1 : 2;
      tris.push(a, b, c, k * 2 + (n[k] > 0 ? 1 : 0));
    };
    const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) { tri(a, c, b); tri(a, d, c); } else { tri(a, b, c); tri(a, c, d); } };
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const o = at(i, j, k), s = v[o] < 0;
      if (s !== v[o + 1] < 0) quad(id[o - nx - nx * ny], id[o - nx * ny], id[o], id[o - nx], !s);
      if (s !== v[o + nx] < 0) quad(id[o - 1 - nx * ny], id[o - 1], id[o], id[o - nx * ny], !s);
      if (s !== v[o + nx * ny] < 0) quad(id[o - 1 - nx], id[o - nx], id[o], id[o - 1], !s);
    }
    // The sheet has room for what is there and no more.
    const span = SIDES.map(() => [9, -9, 9, -9]), flat = (p: V3, c: number) => [c < 2 ? p[2] : p[0], c === 2 || c === 3 ? p[2] : p[1]];
    for (let i = 0; i < tris.length; i += 4) for (let k = 0; k < 3; k++) { const s = span[tris[i + 3]], [a, b] = flat(pos[tris[i + k]], tris[i + 3]); s[0] = Math.min(s[0], a); s[1] = Math.max(s[1], a); s[2] = Math.min(s[2], b); s[3] = Math.max(s[3], b); }
    return { l, pos, nrm, ao, tris, flat, span, tiles: span.map((s, c) => ({ x: 0, y: 0, w: Math.max(0, s[1] - s[0]) * SIDES[c], h: Math.max(0, s[3] - s[2]) * SIDES[c] })) };
  });
  const done = (): Cast => {
    const sheet = shelves(made.flatMap((m) => m.tiles.filter((t) => t.w)));
    const put = (p: V3, n: V3, part: number, s: number, t: number, id: number, ao: number) => { P.push(...p); N.push(...n); U.push(clamp(.5 - p[0]), part); S.push(s, t, 1); F.push(id, 0); A.push(ao); return P.length / 3 - 1; };
    for (const { l, pos, nrm, ao, tris, flat, span, tiles } of made) {
      const known = new Map<number, number>();
      for (let i = 0; i < tris.length; i += 4) for (let k = 0; k < 3; k++) {
        const j = tris[i + k], c = tris[i + 3], key = j * 6 + c; let at = known.get(key);
        if (at === undefined) { const [a, b] = flat(pos[j], c); known.set(key, at = put(pos[j], nrm[j], 0, (tiles[c].x + (a - span[c][0]) * SIDES[c]) / sheet.w, (tiles[c].y + (b - span[c][2]) * SIDES[c]) / sheet.h, l.id, ao[j])); }
        I.push(at);
      }
    }
    const skins = P.length / 3;
    for (const { points, radius, part, sides, like } of tubes) {
      const base = P.length / 3, [x, y, z] = points[1];
      let s = 0, t = 0, best = 9;
      if (like !== undefined) for (let k = 0; k < skins; k++) if (F[k * 2] === like) { const o = Math.abs(P[k * 3] - x) + Math.abs(P[k * 3 + 1] - y) + Math.abs(P[k * 3 + 2] - z); if (o < best) { best = o; s = S[k * 3]; t = S[k * 3 + 1]; } }
      points.forEach((p, i) => {
        const d = norm(add(points[Math.min(points.length - 1, i + 1)], scale(points[Math.max(0, i - 1)], -1))), a = norm(cross(d, Math.abs(d[2]) > .9 ? [0, 1, 0] : [0, 0, 1])), b = cross(d, a), r = radius(i / (points.length - 1));
        for (let j = 0; j < sides; j++) { const w = j / sides * Math.PI * 2, n = add(scale(a, Math.cos(w)), scale(b, Math.sin(w))); put(add(p, scale(n, r)), n, like === undefined ? part : 0, s, t, like ?? 0, 1); if (i) { const k = base + i * sides + j, l = base + i * sides + (j + 1) % sides; I.push(k - sides, k, l - sides, l - sides, k, l); } }
      });
    }
    let reach = 0; for (let i = 0; i < P.length; i += 3) reach = Math.max(reach, Math.hypot(P[i], P[i + 1], P[i + 2]));
    return { reach, pos: new Float32Array(P), nrm: new Float32Array(N), uv: new Float32Array(U), skin: new Float32Array(S), idx: new Uint32Array(I), fin: new Float32Array(F), ao: new Float32Array(A), sheet };
  };
  return { tube: (points, radius, part, sides = 6, like) => { tubes.push({ points, radius, part, sides, like }); }, done };
}

export { mix };
