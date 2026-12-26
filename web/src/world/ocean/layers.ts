// Where everything lies in the one ocean. Metres: x to the east, z to the south, y up; 0 is a good depth to swim at over the reef.
//
//        y  30   the clouds            ocean, wake, move, skipping
//        y   7   UP, the skin of the sea: you leap through it
//        y  -3   the shelf             the forest in the west, the reef in the east, the ice where the two meet again far out
//        y -13   the edge
//        y -48   the deep              under the long canyon between forest and reef; far out, under the ice, the fire
//
// The same sea comes again every EAST metres east and every SOUTH metres south, so nobody ever swims off its edge.

/** How high the surface lies. The sand is around -3, the blue hollows around -10. */
export const UP = 7;
/** Above this you are in the sky, below that in the deep. Whoever is there stays there a little longer than the line. */
export const SKY_FROM = UP + 5, DEEP_FROM = -14, STAYS = 3;
/** How high you glide over the clouds, and how deep the floor of the canyon lies. */
export const CLOUDS = 30, BED = -48;
export const EAST = 500, SOUTH = 250;

export type Home = 'reef' | 'kelp' | 'sky' | 'deep' | 'ice' | 'fire';
export type Layer = 'sky' | 'shelf' | 'deep';
export interface Place { x: number; y: number; z: number; home: Home }
const at = (home: Home, x: number, z: number, y = -.4): Place => ({ x, y, z, home });
/** Where each song lives. `ice` and `fire` are places with songs of their own (core/garden). */
export const PLACES: Record<string, Place> = {
  study: at('kelp', -36, 10), relax: at('kelp', -56, -80), rain: at('kelp', -104, -30), nature: at('kelp', -96, 40),
  focus: at('reef', 38, -26), uplift: at('reef', 70, 58), recovery: at('reef', 112, 28), deeperfocus: at('reef', 110, -40),
  ocean: at('sky', 0, -62, CLOUDS), skipping: at('sky', 0, 62, CLOUDS), wake: at('sky', 125, 0, CLOUDS), move: at('sky', -125, 0, CLOUDS),
  sleep: at('deep', 0, -94, BED + 4), lullaby: at('deep', 0, -31, BED + 4), hibernation: at('deep', 0, 31, BED + 4), odyssey: at('deep', 0, 94, BED + 4),
  ice: at('ice', 250, -30, 1.5), fire: at('fire', 250, 60, BED + 5),
};
export const layerOf = (song: string): Layer => { const h = PLACES[song]?.home; return h === 'sky' ? 'sky' : h === 'deep' || h === 'fire' ? 'deep' : 'shelf'; };
/** The shortest way from a to b where the world comes again after `round`. */
const near = (a: number, b: number, round: number) => { const d = b - a; return d - round * Math.round(d / round); };
/** From here to the place of a song, east and south. */
export const wayTo = (song: string, x: number, z: number): [number, number] => { const p = PLACES[song] ?? PLACES.focus; return [near(x, p.x, EAST), near(z, p.z, SOUTH)]; };
/** In the sky, over the shelf, or in the deep. `now`: where you were a moment ago. */
export function layerAt(y: number, now?: Layer): Layer {
  if (y > SKY_FROM - (now === 'sky' ? STAYS : 0)) return 'sky';
  return y < DEEP_FROM + (now === 'deep' ? STAYS : 0) ? 'deep' : 'shelf';
}
/** Whose place this is. The song that plays keeps its place a little longer, so nothing flickers at the border. */
export function songAt(x: number, z: number, now?: string, y = 0): string {
  const layer = layerAt(y, now ? layerOf(now) : undefined);
  let best = now && layerOf(now) === layer ? now : '', least = 1e9;
  for (const id in PLACES) if (layerOf(id) === layer) { const d = Math.hypot(...wayTo(id, x, z)) - (id === now ? 9 : 0); if (d < least) { least = d; best = id; } }
  return best;
}
/** How much each place is here, 1 in all, the nearest first and never more than two: what you hear while you cross from one into the next. */
export function sharesAt(x: number, y: number, z: number): { song: string; share: number }[] {
  // Up and down counts as much as far and near, so a dive is a crossing too.
  const all = Object.keys(PLACES).map((song) => { const layer = layerOf(song), edge = layer === 'sky' ? Math.max(0, SKY_FROM - y) * 3.4 : layer === 'deep' ? Math.max(0, y - DEEP_FROM) * 3.4 : Math.max(0, y - SKY_FROM, DEEP_FROM - y) * 3.4; return { song, d: Math.hypot(...wayTo(song, x, z)) + edge }; }).sort((a, b) => a.d - b.d);
  const [a, b] = all, t = Math.min(1, Math.max(0, .5 + (b.d - a.d) / 28)), k = t * t * (3 - 2 * t);
  return k > .985 ? [{ song: a.song, share: 1 }] : [{ song: a.song, share: k }, { song: b.song, share: 1 - k }];
}
