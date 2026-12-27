// Words never lie over the sun. They stand on top; when the sun is there, they stand below it and below its time.
export interface Sun { /** Points of the glass. */ x: number; y: number; /** With its glow. */ r: number; /** The room its time takes below it. */ time: number }
/** The upper edge for words `wide` and `high` in the middle of a glass `w` wide. `top`: where they like to be, `low`: the last place they may start. `is`: where they are now; they go back up only when there is clearly room, so they never hop. */
export function aside(top: number, wide: number, high: number, w: number, sun: Sun, is: number, low = 1e9): number {
  const spare = is > top + 1 ? 22 : 4, side = Math.abs(sun.x - w / 2) < wide / 2 + sun.r + spare, over = sun.y + sun.r + sun.time + spare > top && sun.y - sun.r - spare < top + high;
  return side && over ? Math.min(low, Math.max(top, sun.y + sun.r + sun.time + 6)) : top;
}
