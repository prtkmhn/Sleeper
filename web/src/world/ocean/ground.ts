// The one ocean. Its floor, where the forest ends and the reef begins, and what stands where. Everything has a place in metres,
// x to the east and z to the south, and is worked out from it: nothing is stored, and coming back you find it as it was.
// The shaders know the same floor (GROUND), written with the same numbers, so that every foot stands on it.
import { clamp, mix } from '../ride/sky';

/** How high the surface lies. The sand is around -3, the blue hollows around -10. */
export const UP = 7;
/** Everything repeats after so many metres. */
export const ROUND = 1000;
export type Home = 'reef' | 'kelp';

/** Where each song lives. The forest lies west, the reef east; after half a round it all comes again. */
export const PLACES: Record<string, { x: number; z: number; home: Home }> = {
  study: { x: -36, z: 10, home: 'kelp' }, relax: { x: -56, z: -80, home: 'kelp' }, rain: { x: -104, z: -30, home: 'kelp' }, nature: { x: -96, z: 40, home: 'kelp' },
  focus: { x: 38, z: -26, home: 'reef' }, uplift: { x: 70, z: 58, home: 'reef' }, recovery: { x: 112, z: 28, home: 'reef' }, deeperfocus: { x: 110, z: -40, home: 'reef' },
};
const EAST = 500, SOUTH = 250;
/** The shortest way from a to b where the world comes again after `round`. */
const near = (a: number, b: number, round: number) => { const d = b - a; return d - round * Math.round(d / round); };
/** From here to the place of a song, east and south. */
export const wayTo = (song: string, x: number, z: number): [number, number] => { const p = PLACES[song]; return [near(x, p.x, EAST), near(z, p.z, SOUTH)]; };
/** Whose place this is. The song that plays keeps its place a little longer, so nothing flickers at the border. */
export function songAt(x: number, z: number, now?: string): string {
  let best = now ?? 'focus', least = 1e9;
  for (const id in PLACES) { const d = Math.hypot(...wayTo(id, x, z)) - (id === now ? 9 : 0); if (d < least) { least = d; best = id; } }
  return best;
}

/** `q`: metres east and south. wood: 0 reef .. 1 forest. lane: 0 on the sand .. 1 where things grow. */
export const GROUND = `const float UP=${UP.toFixed(2)};
#define L0(u) textureLod(N,u,0.)
float wood(vec2 q){return smoothstep(-.42,.42,-1.5*sin(q.x*.012566371)+2.2*(L0(q*.006+.1).r-.5));}
float lane(vec2 q){vec2 o=.07*(L0(q*.015).rg-.5);return smoothstep(.026,.110,abs(L0(q*.008+vec2(.37,.11)).r-.5)+.06*(L0(q*.031+.55).g-.5))*(1.-smoothstep(.62,.76,L0(q*.005+vec2(.71,.23)+o).g));}
float low(vec2 q){float a=L0(q*.004+vec2(.13,.62)+.05*(L0(q*.015).gr-.5)).r;return -3.1+2.1*smoothstep(.55,.78,a)-6.5*smoothstep(.40,.22,a)+.5*(L0(q*.011+.21).r-.5);}
float land(vec2 q){float k=wood(q),s=lane(q),r=.34*L0(q*.022).r+.05*L0(q*.120+.4).g+s*(.20+.95*L0(q*.031+.2).b+.5*L0(q*.071+.6).b),f=.40*L0(q*.021).r+s*(1.4*smoothstep(.42,.78,L0(q*.043+.2).b)+.32*L0(q*.127).b);return low(q)+mix(r,f,k);}
`;

const step = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** The same grain the shaders read, and the same floor. */
export class Ground {
  constructor(private a: Float32Array, private n = 256) {}
  /** As a texture that repeats: `c` 0 and 1 soft clouds, 2 round puffs. */
  grain(u: number, v: number, c: number): number {
    const { a, n } = this, x = u * n - .5, y = v * n - .5, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, m = n - 1, X = i & m, Y = (j & m) * n, X1 = (i + 1) & m, Y1 = ((j + 1) & m) * n;
    return (a[(Y + X) * 4 + c] * (1 - f) + a[(Y + X1) * 4 + c] * f) * (1 - g) + (a[(Y1 + X) * 4 + c] * (1 - f) + a[(Y1 + X1) * 4 + c] * f) * g;
  }
  wood(x: number, z: number): number { return step(-.42, .42, -1.5 * Math.sin(x * .012566371) + 2.2 * (this.grain(x * .006 + .1, z * .006 + .1, 0) - .5)); }
  lane(x: number, z: number): number {
    const o = .07 * (this.grain(x * .015, z * .015, 0) - .5), p = .07 * (this.grain(x * .015, z * .015, 1) - .5);
    return step(.026, .110, Math.abs(this.grain(x * .008 + .37, z * .008 + .11, 0) - .5) + .06 * (this.grain(x * .031 + .55, z * .031 + .55, 1) - .5)) * (1 - step(.62, .76, this.grain(x * .005 + .71 + o, z * .005 + .23 + p, 1)));
  }
  low(x: number, z: number): number { const a = this.grain(x * .004 + .13 + .05 * (this.grain(x * .015, z * .015, 1) - .5), z * .004 + .62 + .05 * (this.grain(x * .015, z * .015, 0) - .5), 0); return -3.1 + 2.1 * step(.55, .78, a) - 6.5 * step(.40, .22, a) + .5 * (this.grain(x * .011 + .21, z * .011 + .21, 0) - .5); }
  land(x: number, z: number): number {
    const k = this.wood(x, z), s = this.lane(x, z), at = (f: number, o: number, c: number) => this.grain(x * f + o, z * f + o, c);
    const r = .34 * at(.022, 0, 0) + .05 * at(.120, .4, 1) + s * (.20 + .95 * at(.031, .2, 2) + .5 * at(.071, .6, 2)), f = .40 * at(.021, 0, 0) + s * (1.4 * step(.42, .78, at(.043, .2, 2)) + .32 * at(.127, 0, 2));
    return this.low(x, z) + mix(r, f, k);
  }
}

/** Something that stands on the floor, planted many times. */
export interface Kind {
  id: string; home: Home;
  /** One in every square of so many metres at the most. 1000 / cell must be whole. */
  cell: number;
  size: readonly [number, number];
  /** Only where `lane` lies between these. */
  on: readonly [number, number];
  /** It grows in patches: how much of the sea has it, 0..1, and how wide a patch is, in metres. */
  much: number; wide: number;
  tip?: number; sink?: number; sway?: number; face?: number; paint?: number;
  /** How thick it is, of its size, if you swim around it. */
  thick?: number;
  /** It stands taller than this in the deep hollows only, or only above them: lowest and highest floor. */
  floor?: readonly [number, number];
}
/** How many of a kind differ from stretch to stretch: a garden of fans, then tables like stairs, then open sand with one great tower. */
export const KINDS: Kind[] = [
  { id: 'arch', home: 'reef', cell: 50, size: [14, 18], on: [0, 1], much: .55, wide: 120, face: .5, tip: 0, sink: .03, paint: 620 },
  { id: 'pinnacle', home: 'reef', cell: 12.5, size: [4.2, 9.5], on: [.35, 1], much: .42, wide: 70, tip: .1, sink: .05, paint: 560, thick: .26 },
  { id: 'garden', home: 'reef', cell: 2.5, size: [1.6, 3.4], on: [.35, 1], much: .72, wide: 26, tip: .12, sink: .02 },
  { id: 'boulder', home: 'reef', cell: 6.25, size: [1.8, 4.6], on: [.3, 1], much: .55, wide: 40, tip: .15, sink: .03, paint: 480, thick: .34 },
  { id: 'table', home: 'reef', cell: 3.125, size: [1.4, 3.6], on: [.3, 1], much: .34, wide: 34, tip: .12, sink: .04, paint: 400 },
  { id: 'mound', home: 'reef', cell: 4, size: [1, 2.8], on: [.2, 1], much: .4, wide: 30, tip: .15, sink: .05, paint: 400 },
  { id: 'staghorn', home: 'reef', cell: 2, size: [1, 2.2], on: [.25, 1], much: .36, wide: 24, tip: .15, sink: .03, paint: 340 },
  { id: 'brain', home: 'reef', cell: 4, size: [.7, 2.1], on: [.1, .9], much: .4, wide: 36, tip: .2, sink: .06 },
  { id: 'fan', home: 'reef', cell: 2.5, size: [1.1, 2.6], on: [.3, 1], much: .3, wide: 28, tip: .15, sink: .02, sway: .16, paint: 300 },
  { id: 'leather', home: 'reef', cell: 3.125, size: [.8, 1.6], on: [.2, 1], much: .3, wide: 25, tip: .15, sink: .03, sway: .1, paint: 340 },
  { id: 'sponge', home: 'reef', cell: 3.125, size: [.9, 1.8], on: [.3, 1], much: .28, wide: 27, tip: .12, sink: .02, sway: .035, paint: 320 },
  { id: 'anemone', home: 'reef', cell: 2.5, size: [.6, 1.2], on: [.05, .7], much: .26, wide: 20, tip: .1, sink: .06, sway: .2, paint: 260 },
  { id: 'rubble', home: 'reef', cell: 4, size: [.8, 1.8], on: [0, .6], much: .5, wide: 30, tip: .1, sink: .01, paint: 300 },
  { id: 'kelp-boulder', home: 'kelp', cell: 6.25, size: [.9, 4], on: [.1, 1], much: .6, wide: 40, tip: .22, sink: .16, paint: 460, thick: .34 },
  { id: 'kelp-ledge', home: 'kelp', cell: 8, size: [1, 4.6], on: [.2, 1], much: .5, wide: 50, tip: .16, sink: .12, paint: 460 },
  { id: 'kelp-stones', home: 'kelp', cell: 4, size: [.8, 2.1], on: [0, 1], much: .6, wide: 24, tip: .06, sink: .05, paint: 360 },
  { id: 'kelp-urchins', home: 'kelp', cell: 4, size: [.5, 1], on: [0, .8], much: .34, wide: 22, tip: .1, sink: .02, paint: 300 },
  { id: 'kelp-anemones', home: 'kelp', cell: 4, size: [.45, 1], on: [.1, 1], much: .32, wide: 26, tip: .12, sink: .06 },
];
/** The great plants, and the foot each of them stands on. */
export const PLANT: Kind = { id: 'kelp-holdfast', home: 'kelp', cell: 2.5, size: [.75, 1.3], on: [.22, 1], much: .8, wide: 34, tip: .06, sink: .08, floor: [-6.5, 0] };

/** One thing, where it stands: east, south, its foot, its size; how it is turned and tipped, and its own number 0..1. */
export interface Stand { x: number; z: number; y: number; s: number; a: number; t: number; id: number }
/** Dice that always fall the same: for a square, and for what is asked. */
export function dice(i: number, j: number, k: number): number {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 15), 1911520717);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const saltOf = (id: string) => { let n = 7; for (let i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) % 9973; return n; };
/** How much of a patch there is here, 0..1: soft at its edge. */
const patch = (g: Ground, k: Kind, salt: number, x: number, z: number) => {
  // A whole number of patches goes into the round, so the pattern closes.
  const f = Math.max(1, Math.round(ROUND / (k.wide * 4))) / ROUND, v = g.grain(x * f + salt * .137, z * f + salt * .291, 0), edge = .5 + (k.much - .5) * .62;
  return step(edge + .05, edge - .05, v);
};
/** What stands in one square, if anything does. */
export function standIn(g: Ground, k: Kind, i: number, j: number): Stand | undefined {
  const n = Math.round(ROUND / k.cell), a = ((i % n) + n) % n, b = ((j % n) + n) % n, salt = saltOf(k.id), x = (i + .08 + .84 * dice(a, b, salt)) * k.cell, z = (j + .08 + .84 * dice(a, b, salt + 1)) * k.cell;
  const w = g.wood(x, z), mine = k.home === 'kelp' ? w : 1 - w;
  // Towards the border fewer and fewer of them, until the others take over.
  if (mine < .25 + .6 * dice(a, b, salt + 2)) return undefined;
  const l = g.lane(x, z);
  if (l < k.on[0] || l > k.on[1] || patch(g, k, salt, x, z) < .15 + .8 * dice(a, b, salt + 3)) return undefined;
  if (k.floor) { const h = g.low(x, z); if (h < k.floor[0] || h > k.floor[1]) return undefined; }
  const big = dice(a, b, salt + 4) * dice(a, b, salt + 5), s = mix(k.size[0], k.size[1], big), y = g.land(x, z) - (k.sink ?? .05) * s;
  return { x, z, y, s, a: (dice(a, b, salt + 6) - .5) * (k.face ?? 6.2832), t: (dice(a, b, salt + 7) - .5) * 2 * (k.tip ?? .1), id: dice(a, b, salt + 8) };
}
/** Everything of one kind around a point. */
export function around(g: Ground, k: Kind, x: number, z: number, r: number, out: Stand[] = []): Stand[] {
  out.length = 0;
  for (let i = Math.floor((x - r) / k.cell); i <= (x + r) / k.cell; i++) for (let j = Math.floor((z - r) / k.cell); j <= (z + r) / k.cell; j++) { const s = standIn(g, k, i, j); if (s && Math.hypot(s.x - x, s.z - z) < r) out.push(s); }
  return out;
}
