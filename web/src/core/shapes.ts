// A drawing made of lines, turned into something with a body. Plain numbers, nothing to look at yet.

/** One line of a finger, "x, y, x, y": -1..1 across the glass, up is plus. */
export type Stroke = number[];

const lengthOf = (s: Stroke) => { let l = 0; for (let i = 2; i < s.length; i += 2) l += Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]); return l; };

/** Points at even steps along the lines: x, y and the way the line runs there. */
export function along(strokes: readonly Stroke[], count: number): number[][] {
  const total = strokes.reduce((n, s) => n + lengthOf(s), 0), step = Math.max(1e-4, total / Math.max(1, count));
  const out: number[][] = [];
  for (const s of strokes) {
    if (s.length < 4) { if (s.length === 2) out.push([s[0], s[1], 0, 0]); continue; }
    let left = 0;
    for (let i = 2; i < s.length; i += 2) {
      const dx = s[i] - s[i - 2], dy = s[i + 1] - s[i - 1], l = Math.hypot(dx, dy);
      if (!l) continue;
      for (; left <= l; left += step) out.push([s[i - 2] + dx * left / l, s[i - 1] + dy * left / l, dx / l, dy / l]);
      left -= l;
    }
  }
  return out;
}

/** Fewer points for the same line, small enough to keep for years. */
export function thin(strokes: readonly Stroke[], most = 140): Stroke[] {
  const all = strokes.reduce((n, s) => n + lengthOf(s), 0) || 1;
  return strokes.filter((s) => s.length >= 2).slice(0, 24).map((s) => {
    const n = Math.max(2, Math.round(most * lengthOf(s) / all));
    const p = s.length < 6 ? [] : along([s], n);
    const flat = p.length ? [...p.flatMap((q) => [q[0], q[1]]), s[s.length - 2], s[s.length - 1]] : s;
    return flat.map((v) => Math.round(v * 500) / 500);
  });
}

export interface Body {
  /** For each point: along (head at +), up, thickness, the way its line runs (along, up), and 0 on a line or 1 inside. */
  points: Float32Array;
  count: number;
  /** Where it was drawn: the middle, and the length of its longest side. */
  at: [number, number]; size: number;
  /** The way it faced on the glass. */
  head: 1 | -1;
  /** Taller than long: it drifts and pulses, it does not swim like a fish. */
  upright: boolean;
}

const GRID = 64;
/** A flat drawing blown up like a paper lantern: every closed part of it gets a round belly. */
export function inflate(strokes: readonly Stroke[], lines: number, fill: number, random: () => number): Body | null {
  const all = strokes.flat();
  if (all.length < 6) return null;
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  for (let i = 0; i < all.length; i += 2) { x0 = Math.min(x0, all[i]); x1 = Math.max(x1, all[i]); y0 = Math.min(y0, all[i + 1]); y1 = Math.max(y1, all[i + 1]); }
  const w = x1 - x0, h = y1 - y0, size = Math.max(w, h);
  if (size < .02) return null;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, upright = h > w * 1.15;

  // The eye is on the side of the head. Without one, the head is where the first line began.
  const small = strokes.filter((s) => s.length >= 2 && lengthOf(s) < size * .7).map((s) => {
    let x = 0; for (let i = 0; i < s.length; i += 2) x += s[i]; return { x: x / (s.length / 2) - cx, l: lengthOf(s) };
  }).filter((s) => Math.abs(s.x) > w * .08).sort((a, b) => a.l - b.l)[0];
  const side = small && strokes.length > 1 ? small.x : strokes[0][0] - cx, head: 1 | -1 = side >= 0 ? 1 : -1;

  const N = GRID + 6, grid = new Uint8Array(N * N), cell = size / GRID;
  const gx = (x: number) => Math.round((x - cx) / cell + N / 2), gy = (y: number) => Math.round((y - cy) / cell + N / 2);
  const line = (ax: number, ay: number, bx: number, by: number) => {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / cell * 1.6));
    for (let i = 0; i <= n; i++) {
      const x = gx(ax + (bx - ax) * i / n), y = gy(ay + (by - ay) * i / n);
      for (const [ox, oy] of [[0, 0], [1, 0], [0, 1]]) if (x + ox >= 0 && x + ox < N && y + oy >= 0 && y + oy < N) grid[(y + oy) * N + x + ox] = 1;
    }
  };
  for (const s of strokes) {
    for (let i = 2; i < s.length; i += 2) line(s[i - 2], s[i - 1], s[i], s[i + 1]);
    // Nobody closes a line exactly.
    const n = s.length;
    if (n > 6 && Math.hypot(s[0] - s[n - 2], s[1] - s[n - 1]) < lengthOf(s) * .25) line(s[n - 2], s[n - 1], s[0], s[1]);
  }
  // The water comes in from the edge. Where it cannot reach is the inside.
  const queue = [0]; grid[0] = 2;
  for (let q = 0; q < queue.length; q++) {
    const c = queue[q], x = c % N, y = (c - x) / N;
    if (x && !grid[c - 1]) { grid[c - 1] = 2; queue.push(c - 1); }
    if (x < N - 1 && !grid[c + 1]) { grid[c + 1] = 2; queue.push(c + 1); }
    if (y && !grid[c - N]) { grid[c - N] = 2; queue.push(c - N); }
    if (y < N - 1 && !grid[c + N]) { grid[c + N] = 2; queue.push(c + N); }
  }
  const deep = new Float32Array(N * N).fill(99), inside: number[] = [];
  for (let c = 0; c < N * N; c++) if (grid[c] === 2 || grid[c] === 1) deep[c] = 0; else inside.push(c);
  for (const down of [true, false]) for (let i = 0; i < inside.length; i++) {
    const c = inside[down ? i : inside.length - 1 - i], k = down ? -1 : 1;
    deep[c] = Math.min(deep[c], deep[c + k] + 1, deep[c + k * N] + 1, deep[c + k * (N + 1)] + 1.41, deep[c + k * (N - 1)] + 1.41);
  }
  let most = 0; for (const c of inside) most = Math.max(most, deep[c]);

  const out: number[] = [];
  for (const [x, y, tx, ty] of along(strokes, lines)) out.push((x - cx) / size * head, (y - cy) / size, (random() - .5) * .012, tx * head, ty, 0);
  if (most > 1.5) for (let i = 0; i < fill; i++) {
    const c = inside[Math.floor(random() * inside.length)], x = c % N, y = (c - x) / N, k = deep[c] / most;
    const belly = Math.sqrt(k * (2 - k)) * most / GRID * .85;
    out.push((x + random() - .5 - N / 2) / GRID * head, (y + random() - .5 - N / 2) / GRID, belly * (i % 2 ? 1 : -1), 0, 0, 1);
  }
  return { points: new Float32Array(out), count: out.length / 6, at: [cx, cy], size, head, upright };
}
