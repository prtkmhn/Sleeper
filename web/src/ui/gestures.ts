// Reading a finger's path on the water: tap, hold, swipe, loops round the glow, or a slow stir.

/** Signed angle swept by a path around a centre, in turns. */
export function turnsAround(pts: { x: number; y: number }[], cx: number, cy: number): number {
  let sum = 0;
  for (let i = 1; i < pts.length; i++) {
    const a0 = Math.atan2(pts[i - 1].y - cy, pts[i - 1].x - cx), a1 = Math.atan2(pts[i].y - cy, pts[i].x - cx);
    let d = a1 - a0;
    if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
    sum += d;
  }
  return sum / (2 * Math.PI);
}

export type Gesture =
  | { kind: 'tap' } | { kind: 'hold' } | { kind: 'swipe'; dir: 'up' | 'down' | 'left' | 'right' }
  | { kind: 'circle'; loops: number } | { kind: 'stir' };

/** Reads one finger's path: a tap, a quick swipe, loops round the glow, or a slow stir. */
export function readGesture(pts: { x: number; y: number; t: number }[], cx: number, cy: number, r: number): Gesture {
  const a = pts[0], b = pts[pts.length - 1], dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy), dt = b.t - a.t;
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  if (len < 12 && dt < 450) return { kind: 'tap' };
  if (len < 12) return { kind: 'hold' };
  const turns = turnsAround(pts, cx, cy);
  const near = pts.every((p) => Math.hypot(p.x - cx, p.y - cy) < r * 3.2);
  if (near && Math.abs(turns) >= 0.8) return { kind: 'circle', loops: Math.max(1, Math.round(Math.abs(turns))) };
  // a quick flick, or a long, straight, unhurried stroke
  if (dist > 60 && len < dist * 1.6 && dt < 520) {
    if (Math.abs(dy) > Math.abs(dx) * 1.2) return { kind: 'swipe', dir: dy > 0 ? 'down' : 'up' };
    if (Math.abs(dx) > Math.abs(dy) * 1.2) return { kind: 'swipe', dir: dx > 0 ? 'right' : 'left' };
  }
  return { kind: 'stir' };
}

export interface Sample { x: number; y: number; t: number }
export function classify(path: Sample[], cx: number, cy: number, previous?: Sample) {
  const g = readGesture(path, cx, cy, 64);
  const p = path[path.length - 1];
  if (g.kind === 'tap' && previous && p.t - previous.t < 340 &&
      Math.hypot(p.x - previous.x, p.y - previous.y) < 36) return { kind: 'double' } as const;
  return g.kind === 'stir' ? { kind: 'draw' } as const : g;
}

export function pairGesture(angle: number, ratio: number, travel: number) {
  if (Math.abs(angle) > 0.19 && Math.abs(angle) > Math.abs(Math.log(ratio))) return 'twist';
  if (Math.abs(Math.log(ratio)) > 0.13) return 'zoom';
  if (travel > 14) return 'orbit';
  return undefined;
}
