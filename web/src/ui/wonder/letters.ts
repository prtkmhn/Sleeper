/** Lines of at most `most` letters, broken between words. */
export function rows(text: string, most: number): string[] {
  const out: string[] = [];
  for (const word of text.trim().split(/\s+/)) {
    const last = out[out.length - 1];
    if (last !== undefined && last.length + word.length + 1 <= most) out[out.length - 1] = last + ' ' + word;
    else out.push(word);
  }
  return out;
}

/** The words as points on the glass: u, v, which letter, and when it comes. Written from left to right, line under line. */
export function letters(text: string, tall: number, most = 460): [number, number, number, number][] {
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  if (!g) return [];
  const wide = tall < 1, lines = rows(text, wide ? 22 : text.length > 34 ? 14 : 11).slice(0, 6), size = 64;
  const face = `500 ${size}px ${getComputedStyle(document.documentElement).getPropertyValue('--hand') || 'sans-serif'}`;
  g.font = face;
  const long = Math.max(1, ...lines.map((l) => g.measureText(l).width)), scale = Math.min((wide ? 1.1 : 1.66) / long, (wide ? .15 : .42) / size), high = size * 1.24;
  c.width = Math.ceil(long) + 8; c.height = Math.ceil(high * lines.length) + 8;
  g.font = face; g.textBaseline = 'middle'; g.fillStyle = '#fff';
  const found: { x: number; y: number; n: number }[] = [];
  let n = 0;
  const starts = lines.map((l, row) => {
    const x0 = (c.width - g.measureText(l).width) / 2; g.fillText(l, x0, high * (row + .5) + 4);
    return [...l].map((ch, i, all) => ({ x: x0 + g.measureText(all.slice(0, i).join('')).width, n: ch.trim() ? n++ : n }));
  });
  const px = g.getImageData(0, 0, c.width, c.height).data;
  let ink = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 120) ink++;
  // Even steps over the ink, a little out of line so it looks sown and not printed.
  const step = Math.max(2, Math.sqrt(ink / most));
  for (let j = 0, y = step / 2; y < c.height; y += step * .87, j++) for (let x = (j % 2 + .5) * step / 2; x < c.width; x += step) {
    if (px[(Math.floor(y) * c.width + Math.floor(x)) * 4 + 3] <= 120) continue;
    const row = Math.min(lines.length - 1, Math.floor((y - 4) / high)), at = starts[Math.max(0, row)];
    let k = 0; while (k + 1 < at.length && at[k + 1].x <= x + 1) k++;
    found.push({ x, y, n: at[k].n });
  }
  return found.slice(0, most * 1.4).map(({ x, y, n: k }) => [(x - c.width / 2) * scale, (c.height / 2 - y) * scale + (wide ? .06 : .12), k, .15 + k * Math.min(.09, 2 / Math.max(1, n))]);
}
