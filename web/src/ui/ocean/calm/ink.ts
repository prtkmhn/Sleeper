// The words you typed, as points of light: exactly where the letters stand on the screen, so that they break where they are.
export interface Letter { ch: string; /** Its left edge, and the line it stands on, in pixels of the screen. */ x: number; y: number }
/** Whose turn it is: the wind takes the words from their end, a little of every line at once. 0 is the first to go. */
export function turnOf(x: number, from: number, to: number, groups: number): number {
  return Math.min(groups - 1, Math.max(0, Math.floor((1 - (x - from) / Math.max(1, to - from)) * groups)));
}
/** Even steps over the ink, a little out of line so it looks sown and not printed. */
export function sow(ink: Uint8ClampedArray, w: number, h: number, most: number): [number, number][] {
  let full = 0; for (let i = 3; i < ink.length; i += 4) if (ink[i] > 120) full++;
  const step = Math.max(1.6, Math.sqrt(full / Math.max(1, most))), out: [number, number][] = [];
  for (let j = 0, y = step / 2; y < h; y += step * .87, j++) for (let x = (j % 2 + .5) * step / 2; x < w; x += step) if (ink[(Math.floor(y) * w + Math.floor(x)) * 4 + 3] > 120) out.push([x, y]);
  return out.slice(0, Math.round(most * 1.3));
}
/** Draws the letters once, unseen, and gives back where their ink is, in pixels of the screen. */
export function pointsOf(letters: readonly Letter[], font: string, size: number, most: number): [number, number][] {
  if (!letters.length) return [];
  const x0 = Math.min(...letters.map((l) => l.x)) - size, y0 = Math.min(...letters.map((l) => l.y)) - size * 1.2, w = Math.ceil(Math.max(...letters.map((l) => l.x)) + size * 1.4 - x0), h = Math.ceil(Math.max(...letters.map((l) => l.y)) + size * .5 - y0);
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); if (!g) return [];
  c.width = w; c.height = h; g.font = font; g.fillStyle = '#fff'; for (const l of letters) g.fillText(l.ch, l.x - x0, l.y - y0);
  return sow(g.getImageData(0, 0, w, h).data, w, h, most).map(([x, y]) => [x + x0, y + y0]);
}
