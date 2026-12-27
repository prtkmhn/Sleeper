// Where the names of the songs stand when you see the whole ocean. The picture says where each song lives; two names never lie on each other,
// and one whose place is out of sight stands where everybody would look for it: the sky on top, forest left, reef right, the deep below.
export interface Room { x0: number; x1: number; y0: number; y1: number }
export interface NameAt { id: string; /** Its middle, and half its width and height. */ x: number; y: number; w: number; h: number }
type Spot = { x: number; y: number };

/** Upright, and on its side: parts of the room, 0..1. */
const TALL: Record<string, readonly [number, number]> = {
  wake: [.34, .04], ocean: [.74, .02], skipping: [.32, .14], move: [.85, .12], ice: [.10, .245], study: [.15, .31], focus: [.74, .29], relax: [.27, .39], uplift: [.86, .38], rain: [.21, .47], deeperfocus: [.71, .46],
  nature: [.31, .555], recovery: [.83, .545], sleep: [.16, .72], lullaby: [.72, .70], hibernation: [.40, .84], odyssey: [.78, .96], fire: [.12, .97],
};
const WIDE: Record<string, readonly [number, number]> = {
  wake: [.17, .02], ocean: [.40, 0], skipping: [.64, .04], move: [.90, .02], ice: [.03, .30], study: [.12, .32], relax: [.33, .30], rain: [.15, .58], nature: [.36, .56], focus: [.64, .30], uplift: [.90, .32], deeperfocus: [.66, .56], recovery: [.90, .58],
  sleep: [.12, .92], lullaby: [.37, .95], hibernation: [.62, .93], odyssey: [.89, .96], fire: [.02, .94],
};
/** Half the height of a name: a thumb where there is room, a little less on a very small phone. */
export const halfHigh = ({ y0, y1 }: Room): number => Math.min(22, Math.max(17, (y1 - y0) / 19.4));
/** The place kept for a song, in points of the room. */
export function homeAt(id: string, { x0, x1, y0, y1 }: Room): Spot { const [u, v] = ((x1 - x0) > (y1 - y0) * 1.2 ? WIDE : TALL)[id] ?? [.5, .5]; return { x: x0 + u * (x1 - x0), y: y0 + v * (y1 - y0) }; }

/** Moves names apart that lie on each other, up and down before to the side, and keeps all of them in the room. `walls`: what is already there; `push`: where those push, for a column that is full; else the shorter way up or down. True: it worked. */
export function settle(names: NameAt[], { x0, x1, y0, y1 }: Room, walls: readonly NameAt[] = [], push?: 'side' | 'down'): boolean {
  const hold = (a: NameAt) => { a.x = Math.max(x0 + a.w, Math.min(x1 - a.w, a.x)); a.y = Math.max(y0 + a.h, Math.min(y1 - a.h, a.y)); };
  names.forEach(hold); let still = false;
  for (let k = 0; k < 260 && !still; k++) {
    still = true;
    for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length + walls.length; j++) {
      const a = names[i], wall = j >= names.length, b = wall ? walls[j - names.length] : names[j], ox = a.w + b.w - Math.abs(a.x - b.x), oy = a.h + b.h - Math.abs(a.y - b.y);
      if (ox <= .5 || oy <= .5) continue;
      still = false; const share = wall ? 1 : .5;
      // To the side only when that is a much shorter way: names in one column are easier to read.
      if (oy < ox * 1.6 && !(wall && push === 'side')) { const s = !(wall && push) && (a.y < b.y || a.y === b.y && i < j) ? -1 : 1, by = s < 0 || a.y >= b.y ? oy : a.h + b.h + b.y - a.y; a.y += s * by * share; if (!wall) b.y -= s * by * share; } else { const s = a.x < b.x ? -1 : 1; a.x += s * ox * share; if (!wall) b.x -= s * ox * share; }
      hold(a); if (!wall) hold(b);
    }
  }
  return still;
}
/** Every name with its place. `spots`: where the songs lie in the picture, in points. A name goes to its spot when that is on the glass, and never far from it; when the picture shows too few of them well apart, all stand where they are kept.
 *  `there`: what it said the last time. It changes its mind only when that is clear, so the names never go to and fro while the picture sways. */
export function layNames(names: NameAt[], spots: ReadonlyMap<string, Spot>, room: Room, walls: readonly NameAt[] = [], there = false): boolean {
  const seen = (p?: Spot) => !!p && p.x > room.x0 - 20 && p.x < room.x1 + 20 && p.y > room.y0 - 30 && p.y < room.y1 + 30, put = (a: NameAt, p: Spot) => { a.x = p.x; a.y = p.y; };
  if (names.filter((a) => seen(spots.get(a.id))).length >= names.length * (there ? .7 : .9)) {
    for (const a of names) { const p = spots.get(a.id); put(a, seen(p) ? p! : homeAt(a.id, room)); }
    if (settle(names, room, walls) && names.every((a) => { const p = spots.get(a.id); return !seen(p) || Math.hypot(a.x - p!.x, a.y - p!.y) < (there ? 120 : 80); })) return true;
  }
  // On the smallest phone the lines stand a little closer rather than under the sun.
  const high = names.map((a) => a.h);
  for (const less of [1, .88]) for (const push of [undefined, 'down', 'side'] as const) { names.forEach((a, i) => { put(a, homeAt(a.id, room)); a.h = high[i] * less; }); if (settle(names, room, walls, push)) return false; }
  return false;
}
