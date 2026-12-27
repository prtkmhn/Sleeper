// Words never lie over the sun. They stand on top; when the sun is there, they stand below it and below its time.
export interface Sun { /** Points of the glass. */ x: number; y: number; /** With its glow. */ r: number; /** The room its time takes below it. */ time: number }
/** The upper edge for words `wide` and `high` in the middle of a glass `w` wide. `top`: where they like to be, `low`: the last place they may start. `is`: where they are now; they go back up only when there is clearly room, so they never hop. */
export function aside(top: number, wide: number, high: number, w: number, sun: Sun, is: number, low = 1e9): number {
  const spare = is > top + 1 ? 22 : 4, side = Math.abs(sun.x - w / 2) < wide / 2 + sun.r + spare, over = sun.y + sun.r + sun.time + spare > top && sun.y - sun.r - spare < top + high;
  return side && over ? Math.min(low, Math.max(top, sun.y + sun.r + sun.time + 6)) : top;
}

/** Keep the demonstration of steering in open water. Reserve the whole
 * sweep of the fingertip. Inputs are in the same coordinates as the sun. */
export function swimLane(w: number, h: number, animals: readonly { x: number; y: number; r: number }[], sun: Sun) {
  let best = -Infinity, x = w/2, y = h*.4;
  const gap = (dx: number, dy: number, radius: number) =>
    Math.hypot(Math.max(0, Math.abs(dx)-68), dy) - radius;
  for (const row of [.39,.32,.46,.51]) for (const column of [.5,.33,.67]) {
    const u = w*column, v = h*row;
    let room = Math.min(64, gap(u-sun.x, v-sun.y, sun.r+sun.time));
    for (const a of animals) {
      const clearance = gap(u-(1+a.x)*w/2, v-(1-a.y)*h/2, a.r*h/2);
      room = Math.min(room, clearance);
    }
    if (room > best) { best=room; x=u; y=v; }
  }
  return { x, y };
}

/** Shared by the thread and the names that make room for it. A little
 * hysteresis keeps the thread on one side through a gentle turn. */
export function tidePosition(w: number, h: number, right: number, lamp: { x: number; y: number }, wasLeft: boolean) {
  const left = lamp.x > (wasLeft ? -.35 : .35);
  const x = (1 + lamp.x) * w / 2 + (left ? -1 : 1) * Math.min(112, right * .29);
  const y = (1 - lamp.y) * h / 2;
  return {
    left,
    x: Math.max(49, Math.min(right - 49, x)),
    y: Math.max(h <= 510 ? 86 : 140, Math.min(h - Math.min(240, h * .37), y)),
    half: h <= 510 ? 76 : 116,
  };
}
