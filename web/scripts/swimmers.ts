// Draws the outlines of the sixteen animals on the buttons from the sea's own animals, so a button always shows
// the animal that really swims in that song. Run: npx vite-node scripts/swimmers.ts
import { writeFileSync } from 'node:fs';
import { buildCreature } from '../src/world/parts/creatures';
import { SCHOOLS, SPECIES } from '../src/world/parts/species';

type Way = 'wave' | 'flap' | 'pulse';
/** Which way each one is seen: turned about its long axis (roll), then about the upright one (yaw), in degrees. */
const HEROES: Record<string, { sp: string; roll?: number; yaw?: number; way?: Way; lit?: number }> = {
  sleep: { sp: 'spermWhale', roll: 22, yaw: 16 }, lullaby: { sp: 'jelly', way: 'pulse' }, hibernation: { sp: 'siphonophore' }, odyssey: { sp: 'blueWhale', roll: 26, yaw: 22 },
  study: { sp: 'seal', roll: 12, yaw: 10 }, relax: { sp: 'seaOtter' }, rain: { sp: 'seal', roll: -24, yaw: 28 }, nature: { sp: 'seaLion', roll: 18, yaw: 14 },
  focus: { sp: 'manta', roll: 46, yaw: 24, way: 'flap', lit: .44 }, deeperfocus: { sp: 'whaleShark', roll: 20, yaw: 12 }, uplift: { sp: 'turtle', roll: 42, yaw: 14, way: 'flap', lit: .5 }, recovery: { sp: 'eagleRay', roll: 42, yaw: -20, way: 'flap', lit: .44 },
  move: { sp: 'dolphin', roll: 18, yaw: 16 }, wake: { sp: 'turtle', roll: -20, way: 'flap' }, ocean: { sp: 'humpback', roll: 22, yaw: 16 }, skipping: { sp: 'flyingFish', roll: 40, yaw: 18 },
};
// The other players of the sixteen songs, under their own names, for the mixing station.
const CAST: typeof HEROES = {
  angler: { sp: 'angler' }, lantern: { sp: 'lantern' }, babyHumpback: { sp: 'babyHumpback', roll: 22, yaw: 16 }, combJelly: { sp: 'combJelly', way: 'pulse' },
  fireflySquid: { sp: 'fireflySquid' }, garibaldi: { sp: 'garibaldi' }, sardine: { sp: 'sardine' }, batRay: { sp: 'batRay', roll: 46, yaw: 22, way: 'flap', lit: .44 },
  rockfish: { sp: 'rockfish' }, silverside: { sp: 'silverside' }, parrotfish: { sp: 'parrotfish' }, clownfish: { sp: 'clownfish' }, tang: { sp: 'tang' },
  anemone: { sp: 'anemone', way: 'pulse' }, butterflyfish: { sp: 'butterflyfish' }, wrasse: { sp: 'wrasse' }, sailfish: { sp: 'sailfish', roll: 8, yaw: 8 },
};
Object.assign(HEROES, CAST);
const S = 480;
const got: { pos?: Float32Array; idx?: Uint32Array } = {};
const gl = new Proxy({}, { get: (_t, k) => k === 'bufferData'
  ? (_target: unknown, data: Float32Array | Uint32Array) => { if (data instanceof Uint32Array) got.idx = data; else if (!got.pos) got.pos = data; }
  : typeof k === 'string' && k === k.toUpperCase() ? 1 : () => ({}) }) as never;

type P = [number, number];
function shape(id: string) {
  const h = HEROES[id], sp = SPECIES[h.sp] ?? SCHOOLS[h.sp];
  got.pos = got.idx = undefined;
  buildCreature(gl, sp, 1);
  const pos = got.pos!, idx = got.idx!, roll = (h.roll ?? 0) * Math.PI / 180, yaw = (h.yaw ?? 0) * Math.PI / 180;
  const pts: [number, number, number][] = [];
  for (let i = 0; i < pos.length; i += 3) {
    const y = pos[i + 1] * Math.cos(roll) + pos[i + 2] * Math.sin(roll), z = -pos[i + 1] * Math.sin(roll) + pos[i + 2] * Math.cos(roll);
    pts.push([pos[i] * Math.cos(yaw) + z * Math.sin(yaw), y, -pos[i] * Math.sin(yaw) + z * Math.cos(yaw)]);
  }
  const lo = [1e9, 1e9], hi = [-1e9, -1e9];
  for (const k of idx) for (const a of [0, 1]) { lo[a] = Math.min(lo[a], pts[k][a]); hi[a] = Math.max(hi[a], pts[k][a]); }
  const span = Math.max(hi[0] - lo[0], hi[1] - lo[1]), k = (S - 24) / span;
  const X = (x: number) => S / 2 + (x - (lo[0] + hi[0]) / 2) * k, Y = (y: number) => S / 2 - (y - (lo[1] + hi[1]) / 2) * k;
  const deep = new Float32Array(S * S).fill(-1e9), lit = new Float32Array(S * S);
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [pts[idx[t]], pts[idx[t + 1]], pts[idx[t + 2]]];
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], len = Math.hypot(...n) || 1;
    // Lit from above and a little in front, whichever side of a fin we look at.
    const side = n[2] < 0 ? -1 : 1, shade = side * (n[1] * .82 + n[0] * .2 + n[2] * .5) / len;
    const [ax, ay, bx, by, cx, cy] = [X(a[0]), Y(a[1]), X(b[0]), Y(b[1]), X(c[0]), Y(c[1])];
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-6) continue;
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy))); y <= Math.min(S - 1, Math.ceil(Math.max(ay, by, cy))); y++)
      for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx))); x <= Math.min(S - 1, Math.ceil(Math.max(ax, bx, cx))); x++) {
        const w0 = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / area, w1 = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / area, w2 = 1 - w0 - w1;
        if (w0 < -.02 || w1 < -.02 || w2 < -.02) continue;
        const z = w0 * a[2] + w1 * b[2] + w2 * c[2], i = y * S + x;
        if (z > deep[i]) { deep[i] = z; lit[i] = shade; }
      }
  }
  const body = Float32Array.from(deep, (z) => (z > -1e8 ? 1 : 0));
  const top = Float32Array.from(lit, (l, i) => (body[i] && l > (h.lit ?? .56) ? 1 : 0));
  return { way: h.way ?? 'wave', body: trace(blur(body, 2), 40, .85), top: trace(blur(top, 6), 260, 1.2) };
}

function blur(a: Float32Array, r: number): Float32Array {
  let from = a;
  for (let pass = 0; pass < 2; pass++) for (const step of [1, S]) {
    const to = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let sum = 0;
      for (let d = -r; d <= r; d++) { const q = step === 1 ? x + d : y + d; if (q >= 0 && q < S) sum += from[step === 1 ? y * S + q : q * S + x]; }
      to[y * S + x] = sum / (2 * r + 1);
    }
    from = to;
  }
  return from;
}

/** Follows the edge where the picture crosses one half, and keeps only the points that matter. */
function trace(a: Float32Array, least: number, loose: number): P[][] {
  const next = new Map<string, P>(), key = (p: P) => p[0].toFixed(3) + ',' + p[1].toFixed(3), at = (x: number, y: number) => a[y * S + x];
  const seg = (p: P, q: P) => next.set(key(p), q);
  for (let y = 0; y < S - 1; y++) for (let x = 0; x < S - 1; x++) {
    const v = [at(x, y), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1)], c = v.reduce((s, q, i) => s | (q > .5 ? 1 << i : 0), 0);
    if (!c || c === 15) continue;
    const f = (i: number, j: number) => (.5 - v[i]) / (v[j] - v[i]);
    const e: P[] = [[x + f(0, 1), y], [x + 1, y + f(1, 2)], [x + f(3, 2), y + 1], [x, y + f(0, 3)]];
    const cases: Record<number, [number, number][]> = { 1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 5: [[3, 0], [1, 2]], 6: [[0, 2]], 7: [[3, 2]], 8: [[2, 3]], 9: [[2, 0]], 10: [[0, 1], [2, 3]], 11: [[2, 1]], 12: [[1, 3]], 13: [[1, 0]], 14: [[0, 3]] };
    for (const [p, q] of cases[c]) seg(e[p], e[q]);
  }
  const loops: P[][] = [];
  while (next.size) {
    const loop: P[] = []; let [k, p] = next.entries().next().value as [string, P];
    next.delete(k); loop.push(p);
    for (let q = next.get(key(p)); q; q = next.get(key(p))) { next.delete(key(p)); loop.push(q); p = q; }
    let area = 0;
    loop.forEach(([x, y], i) => { const [u, w] = loop[(i + 1) % loop.length]; area += x * w - u * y; });
    if (Math.abs(area) / 2 > least) loops.push(thin(loop, loose));
  }
  return loops.sort((p, q) => q.length - p.length);
}
function thin(p: P[], e: number): P[] {
  if (p.length < 4) return p;
  const cut = (a: number, b: number): number[] => {
    let far = 0, best = -1; const [x0, y0] = p[a], [x1, y1] = p[b], len = Math.hypot(x1 - x0, y1 - y0);
    for (let i = a + 1; i < b; i++) { const d = len ? Math.abs((x1 - x0) * (y0 - p[i][1]) - (x0 - p[i][0]) * (y1 - y0)) / len : Math.hypot(p[i][0] - x0, p[i][1] - y0); if (d > far) { far = d; best = i; } }
    return far > e ? [...cut(a, best), ...cut(best, b).slice(1)] : [a, b];
  };
  const half = p.length >> 1;
  return [...cut(0, half), ...cut(half, p.length - 1).slice(1)].map((i) => p[i]);
}

const out: Record<string, ReturnType<typeof shape>> = {};
for (const id of Object.keys(HEROES)) {
  const h = HEROES[id];
  if (!SPECIES[h.sp] && !SCHOOLS[h.sp]) { console.log('no body for', h.sp); continue; }
  out[id] = shape(id); console.log(id, HEROES[id].sp, out[id].body.map((l) => l.length).join('+'), '|', out[id].top.map((l) => l.length).join('+')); }
const pack = (loops: P[][]) => loops.map((l) => l.map(([x, y]) => `${Math.round(x / S * 1000)} ${Math.round(y / S * 1000)}`).join(' ')).join('|');
writeFileSync('src/ui/water/animals.ts', `// Made by scripts/swimmers.ts from the sea's own animals. Do not edit by hand.
/** Outline and lit back of each song's animal, head to the right, in thousandths of a square: "x y x y|next loop". */
export const ANIMALS: Record<string, { way: 'wave' | 'flap' | 'pulse'; body: string; top: string }> = {
${Object.entries(out).map(([id, s]) => `  ${id}: { way: '${s.way}', body: '${pack(s.body)}', top: '${pack(s.top)}' },`).join('\n')}
};
/** Which outline shows a kind of animal. */
export const OUTLINE: Record<string, string> = {
${[...new Map(Object.keys(out).reverse().map((id) => [HEROES[id].sp, id]))].map(([sp, id]) => `  ${sp}: '${id}',`).join('\n')}
};
`);
