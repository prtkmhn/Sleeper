// Lines as plain numbers.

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
