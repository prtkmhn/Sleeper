// The line. One thin thread of light, made of the place you are in: a rainbow with a few clouds in the sky, tiny flowers on the
// reef, a stem with a few leaves in the kelp, beads of light in the deep. All of it is drawn here, on a flat canvas over the ride.
import type { RealmId } from '../../world/ride/realm';

export type Pt = readonly [number, number];
export interface Ring { x: number; y: number; r: number; on?: boolean; /** Where on the ring its small piece of the place sits, in radians. */ at?: number; /** No piece of the place on it: for small rings close together. */ bare?: boolean }
/** Its colours: the light inside, the light around it, the glow, and the glass of a ring. */
const COLOR: Record<RealmId, { in: string; out: string; glow: string; tint: string }> = {
  clouds: { in: '255,246,236', out: '255,214,190', glow: '255,220,180', tint: '92,58,110' },
  reef: { in: '255,240,226', out: '255,190,162', glow: '255,176,140', tint: '6,62,86' },
  kelp: { in: '238,240,190', out: '176,204,110', glow: '226,226,120', tint: '30,54,30' },
  deep: { in: '224,236,255', out: '130,170,255', glow: '110,150,255', tint: '18,24,84' },
};
/** The same colours for the page around it, as CSS variables. */
export const colorsOf = (kind: RealmId) => { const c = COLOR[kind]; return { '--in': c.in, '--out': c.out, '--glow': c.glow, '--tint': c.tint }; };

const TAU = Math.PI * 2, { sin, cos } = Math;
const chance = (i: number, k = 0) => { const s = sin(i * 127.1 + k * 311.7 + 3.3) * 43758.5453; return s - Math.floor(s); };
const BOW = ['255,92,92', '255,158,78', '255,226,102', '126,226,140', '98,196,255', '150,142,255', '214,128,240'];
type G = CanvasRenderingContext2D;

// ---- small pieces, each painted once and then only placed ----
const made = new Map<string, HTMLCanvasElement>();
function piece(key: string, w: number, h: number, paint: (g: G) => void): HTMLCanvasElement {
  let c = made.get(key);
  if (!c) { c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d')!); made.set(key, c); }
  return c;
}
const soft = (g: G, x: number, y: number, r: number, c: string, o: number) => {
  const f = g.createRadialGradient(x, y, 0, x, y, r);
  f.addColorStop(0, `rgba(${c},${o})`); f.addColorStop(.45, `rgba(${c},${o * .42})`); f.addColorStop(1, `rgba(${c},0)`);
  g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2);
};
const shine = (g: G, x: number, y: number, r: number, c: string, o: number) => {
  if (o <= .01) return;
  g.globalAlpha = Math.min(1, o); g.drawImage(piece('g' + c, 64, 64, (p) => soft(p, 32, 32, 32, c, 1)), x - r, y - r, r * 2, r * 2); g.globalAlpha = 1;
};
/** A small cloud: white where the light meets it, a little violet below. */
const cloudlet = (g: G, x: number, y: number, r: number, k: number) => {
  const c = piece('c' + k % 4, 192, 132, (p) => {
    for (const [dx, dy, m, j] of [[-.95, .22, .62, 1], [.98, .24, .58, 2], [-.42, -.10, .86, 3], [.45, -.04, .80, 4], [0, .14, 1, 5]]) {
      const X = 96 + dx * 42, Y = 64 + dy * 42, q = 42 * m;
      for (let i = 0; i < 26; i++) {
        const a = chance(i, k + j) * TAU, d = q * .62 * Math.sqrt(chance(i, k + j + 20)), s = q * (.30 + .30 * chance(i, k + j + 40)), up = sin(a) * d * .8;
        const v = Math.round(255 - Math.max(0, up / q + .1) * 46);
        soft(p, X + cos(a) * d, Y + up, s, `${v},${Math.round(v * .965)},255`, .50);
      }
    }
  });
  g.globalAlpha = .95; g.drawImage(c, x - r * 2.28, y - r * 1.52, r * 4.56, r * 3.14); g.globalAlpha = 1;
};
const FLOWER = [['255,132,120', '255,226,210'], ['255,170,110', '255,238,206'], ['120,214,206', '226,255,248']];
/** A small open flower of the reef. */
const bloom = (g: G, x: number, y: number, r: number, t: number, k: number) => {
  const [c, light] = FLOWER[k % 3], n = 12;
  const s = piece('f' + k % 3, 96, 96, (p) => {
    p.translate(48, 48); p.lineCap = 'round';
    for (const [m, w, o] of [[1, .15, .70], [.68, .17, 1]]) for (let i = 0; i < n; i++) {
      const a = i / n * TAU + (m < 1 ? .26 : 0), b = a + .16 * sin(i * 2.1), l = 44 * m;
      p.strokeStyle = `rgba(${m < 1 ? light : c},${o})`; p.lineWidth = 44 * w; p.beginPath(); p.moveTo(cos(a) * 7, sin(a) * 7);
      p.quadraticCurveTo(cos(a) * l * .6, sin(a) * l * .6, cos(b) * l, sin(b) * l); p.stroke();
    }
    p.fillStyle = `rgb(${light})`; p.beginPath(); p.arc(0, 0, 7.5, 0, TAU); p.fill();
  });
  const q = r * (.90 + .10 * sin(t * 1.1 + k * 2)) * 48 / 44;
  shine(g, x, y, r * 2.3, c, .34);
  g.save(); g.translate(x, y); g.rotate(k * 1.3 + .10 * sin(t * .7 + k)); g.drawImage(s, -q, -q, q * 2, q * 2); g.restore();
};
/** One slim leaf, lit through, that lies along the stem. `a`: which way the stem goes there. */
const blade = (g: G, x: number, y: number, a: number, side: number, l: number, t: number, k: number) => {
  const s = piece('l', 132, 40, (p) => {
    const f = p.createLinearGradient(0, 0, 130, 0); f.addColorStop(0, 'rgba(120,150,66,.95)'); f.addColorStop(1, 'rgba(222,228,146,.90)');
    p.fillStyle = f; p.beginPath(); p.moveTo(1, 14); p.bezierCurveTo(32, -8, 92, -2, 131, 34); p.bezierCurveTo(90, 36, 34, 38, 1, 14); p.fill();
    p.strokeStyle = 'rgba(246,246,200,.55)'; p.lineWidth = 1.6; p.beginPath(); p.moveTo(3, 15); p.quadraticCurveTo(62, 16, 128, 33); p.stroke();
  });
  g.save(); g.translate(x, y); g.rotate(a + side * (.42 + .10 * sin(t * .9 + k))); g.scale(1, side < 0 ? 1 : -1);
  g.drawImage(s, 0, -l * .11, l, l * .30); g.restore();
};

// ---- the thread ----
interface Run { n: number; x: Float32Array; y: Float32Array; /** Which way it goes. */ a: Float32Array; gap: number }
const runs: Run[] = [];
/** The same line in even steps. Its arrays are used again with the next picture. */
function along(p: readonly Pt[], gap: number, slot: number): Run {
  let L = 0;
  for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  const n = Math.max(2, Math.round(L / gap) + 1), step = L / (n - 1);
  let r = runs[slot];
  if (!r || r.x.length < n) r = runs[slot] = { n, x: new Float32Array(n + 64), y: new Float32Array(n + 64), a: new Float32Array(n + 64), gap };
  r.n = n; r.gap = step || gap;
  for (let i = 0, j = 1, from = 0; i < n; i++) {
    const s = Math.min(L, i * step);
    let d = Math.hypot(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1]);
    while (j < p.length - 1 && from + d < s) { from += d; j++; d = Math.hypot(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1]); }
    const k = d ? Math.min(1, (s - from) / d) : 0;
    r.x[i] = p[j - 1][0] + (p[j][0] - p[j - 1][0]) * k; r.y[i] = p[j - 1][1] + (p[j][1] - p[j - 1][1]) * k;
    r.a[i] = Math.atan2(p[j][1] - p[j - 1][1], p[j][0] - p[j - 1][0]);
  }
  return r;
}
const trace = (g: G, r: Run, off = 0) => {
  g.beginPath();
  for (let i = 0; i < r.n; i++) {
    // Beside the line, always towards the sky, also where it comes back the other way.
    const s = cos(r.a[i]) < 0 ? -off : off, x = r.x[i] + sin(r.a[i]) * s, y = r.y[i] - cos(r.a[i]) * s;
    if (i) g.lineTo(x, y); else g.moveTo(x, y);
  }
};
/** Light around a line without asking the phone to blur anything. */
const thread = (g: G, r: Run, kind: RealmId, w: number) => {
  const c = COLOR[kind];
  trace(g, r);
  for (const [k, o] of [[7.5, .07], [4.2, .13], [2.3, .24]]) { g.strokeStyle = `rgba(${c.glow},${o})`; g.lineWidth = w * k; g.stroke(); }
  g.strokeStyle = `rgba(${c.out},.95)`; g.lineWidth = w; g.stroke();
  g.strokeStyle = `rgb(${c.in})`; g.lineWidth = w * .52; g.stroke();
};
/** Where something may grow: few places, never even, never near the end. */
const spots = (r: Run, gap: number, off: number, grow: (x: number, y: number, a: number, k: number) => void) => {
  const L = r.n * r.gap;
  for (let s = gap * (.55 + off), k = 0; s < L - gap * .3; k++) { const i = Math.min(r.n - 1, Math.round(s / r.gap)); grow(r.x[i], r.y[i], r.a[i], k); s += gap * (.78 + .5 * chance(k, 41)); }
};

export interface Look { /** 1: as on the ride. */ size?: number; /** Fewer things grow on it. */ few?: boolean; /** Nothing grows on it: only the thread and the light that runs. */ plain?: boolean; /** How strongly the music sounds, 0..1: the running light. */ beat?: number }
/** Draws one line. `t`: seconds. */
export function line(g: G, kind: RealmId, p: readonly Pt[], t: number, { size: z = 1, few, plain, beat = .6 }: Look = {}): void {
  if (p.length < 2) return;
  const r = along(p, 4, 0), c = COLOR[kind];
  g.save(); g.lineCap = g.lineJoin = 'round';
  if (plain) thread(g, r, kind, 1.9 * z);
  else if (kind === 'clouds') {
    const w = 1.7 * z;
    trace(g, r); for (const [k, o] of [[15, .05], [10, .08], [7, .13]]) { g.strokeStyle = `rgba(255,255,255,${o})`; g.lineWidth = w * k; g.stroke(); }
    BOW.forEach((b, k) => { trace(g, r, (3 - k) * w); g.strokeStyle = `rgba(${b},.82)`; g.lineWidth = w * 1.12; g.stroke(); });
    spots(r, (few ? 170 : 128) * z, .05, (x, y, _a, k) => cloudlet(g, x + 1.5 * sin(t * .35 + k * 2), y + 2 * z, z * (13 + 5 * chance(k, 50)), k));
  } else if (kind === 'reef') {
    thread(g, r, kind, 2.6 * z);
    spots(r, (few ? 170 : 112) * z, .1, (x, y, _a, k) => bloom(g, x, y, (k % 2 ? 6 : 9) * z, t, k));
  } else if (kind === 'kelp') {
    spots(r, (few ? 150 : 74) * z, .1, (x, y, a, k) => { const s = k % 2 ? 1 : -1; blade(g, x, y, a, s, 23 * z, t, k); if (k % 3 === 0) blade(g, x, y, a, -s, 16 * z, t, k + 5); });
    thread(g, r, kind, 2.3 * z);
    g.globalCompositeOperation = 'lighter';
    spots(r, (few ? 150 : 74) * z, .1, (x, y, _a, k) => { if (k % 2) return; shine(g, x, y, 10 * z, c.glow, .5 + .3 * sin(t * 1.3 + k)); g.fillStyle = 'rgb(250,248,206)'; g.beginPath(); g.arc(x, y, 2.4 * z, 0, TAU); g.fill(); });
  } else {
    thread(g, r, kind, 1.4 * z);
    const q = along(p, 11 * z, 1);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < q.n; i++) {
      const s = i * q.gap, f = .5 + .5 * sin(s * .024 - t * 1.9), h = sin(s * .011 + t * .2) > 0 ? '200,150,255' : '120,180,255', x = q.x[i], y = q.y[i];
      if (!few) { const l = z * (9 + 13 * chance(i, 31)); g.strokeStyle = 'rgba(140,176,255,.20)'; g.lineWidth = .9 * z; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 2 * sin(t + i), y + l * .5, x + 3 * sin(t * 1.2 + i * .6), y + l); g.stroke(); }
      shine(g, x, y, z * (4.5 + 4 * f), h, .5 + .5 * f);
      g.fillStyle = `rgba(222,234,255,${.5 + .5 * f})`; g.beginPath(); g.arc(x, y, z * (1.2 + .9 * f), 0, TAU); g.fill();
    }
  }
  // Light runs along it: the music.
  if (kind !== 'deep' || plain) {
    g.globalCompositeOperation = 'lighter';
    const every = (kind === 'clouds' ? 170 : 130) * z;
    for (let s = (t * 34 * z) % every; s < r.n * r.gap; s += every) { const i = Math.min(r.n - 1, Math.round(s / r.gap)); shine(g, r.x[i], r.y[i], (kind === 'clouds' ? 8 : 11) * z, c.glow, .30 + .65 * beat); }
  }
  g.restore();
}
/** What you take hold of. */
export function grip(g: G, kind: RealmId, x: number, y: number, r: number, t: number): void {
  const c = COLOR[kind], reef = kind === 'reef';
  g.save(); shine(g, x, y, r * 3, c.glow, .85);
  if (reef) bloom(g, x, y, r * 1.75, t, 0);
  g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(x, y, r * (reef ? .70 : .86), 0, TAU); g.fill();
  if (!reef) { g.strokeStyle = `rgba(${c.out},.9)`; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, r * 1.22, 0, TAU); g.stroke(); }
  g.restore();
}
/** A ring: a clean thin circle with glass in it. One small piece of the place sits on its edge. */
export function hoop(g: G, kind: RealmId, q: Ring, t: number): void {
  const { x, y, r, on } = q, c = COLOR[kind], at = q.at ?? 2.45, z = Math.min(1.2, r / 58);
  if (r < 2) return;
  const X = (a: number) => x + cos(a) * r, Y = (a: number) => y + sin(a) * r;
  g.save(); g.lineCap = 'round';
  g.fillStyle = `rgba(${c.tint},${on ? .30 : .44})`; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  if (on) shine(g, x, y, r * 1.5, '255,224,150', .42);
  g.beginPath(); g.arc(x, y, r, 0, TAU);
  for (const [w, o] of on ? [[11, .08], [6.5, .18]] : [[7, .08], [4, .12]]) { g.strokeStyle = `rgba(${c.glow},${o})`; g.lineWidth = w; g.stroke(); }
  g.strokeStyle = `rgba(${on ? '255,236,190' : c.out},${on ? 1 : .85})`; g.lineWidth = on ? 2.6 : 1.7; g.stroke();
  if (!q.bare) {
    if (kind === 'clouds') {
      BOW.forEach((b, i) => { g.strokeStyle = `rgba(${b},.85)`; g.lineWidth = 1.25; g.beginPath(); g.arc(x, y, r + (3 - i) * 1.15, at - .62, at + .62); g.stroke(); });
      cloudlet(g, X(at - .62), Y(at - .62), 8 * z, 1); cloudlet(g, X(at + .62), Y(at + .62), 10 * z, 2);
    } else if (kind === 'reef') { bloom(g, X(at + .26), Y(at + .26), 4.6 * z, t, 1); bloom(g, X(at), Y(at), 9 * z, t, Math.round(x + y) % 3); }
    else if (kind === 'kelp') {
      for (const [d, s, l, k] of [[-.22, -1, 18, 1], [0, 1, 14, 3], [.16, -1, 15, 2]]) blade(g, X(at + d), Y(at + d), at + d + Math.PI / 2, s, l * z, t, k);
      shine(g, X(at), Y(at), 9 * z, c.glow, .8); g.fillStyle = 'rgb(250,248,206)'; g.beginPath(); g.arc(X(at), Y(at), 2.4 * z, 0, TAU); g.fill();
    } else {
      g.globalCompositeOperation = 'lighter';
      for (let i = -5; i <= 5; i++) { const a = at + i * .125 + .04 * sin(t), f = 1 - Math.abs(i) / 6; shine(g, X(a), Y(a), 9 * f * z, c.glow, .7); g.fillStyle = `rgba(200,220,255,${.4 + .6 * f})`; g.beginPath(); g.arc(X(a), Y(a), (1.1 + 1.6 * f) * z, 0, TAU); g.fill(); }
    }
  }
  g.restore();
}

// ---- shapes a line can take ----
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** A soft curve through these points. */
export function curve(k: readonly Pt[], n = 16): Pt[] {
  const o: Pt[] = [];
  for (let i = 0; i < k.length - 1; i++) {
    const a = k[i - 1] ?? k[i], b = k[i], c = k[i + 1], d = k[i + 2] ?? c;
    for (let j = 0; j < n; j++) { const t = j / n, u = t * t, v = u * t, at = (q: 0 | 1) => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * v); o.push([at(0), at(1)]); }
  }
  o.push(k[k.length - 1]);
  return o;
}
/** Straight across, from edge to edge; `f` lifts or lowers it (0..1 across, pixels down). */
export const flat = (w: number, y: number, f: (u: number) => number = () => 0, n = 120): Pt[] => Array.from({ length: n + 1 }, (_, i) => [mix(-16, w + 16, i / n), y + f(i / n)] as const);
/** To and fro down the page, one row after the other, each with a shape of its own (0..1 along the row as you read it, pixels down). */
export function rows(w: number, x0: number, x1: number, list: readonly { y: number; f?: (u: number) => number }[]): Pt[] {
  const p: Pt[] = [[-16, list[0].y]];
  list.forEach((r, i) => {
    const back = i % 2 === 1, m = 72, next = list[i + 1];
    for (let k = 0; k <= m; k++) { const u = back ? 1 - k / m : k / m; p.push([mix(x0, x1, u), r.y + (r.f?.(u) ?? 0) * Math.min(1, sin(Math.PI * u) * 3.2)]); }
    if (!next) return;
    const h = (next.y - r.y) / 2, x = back ? x0 : x1, s = back ? -1 : 1, out = Math.min(38, h, back ? x0 - 6 : w - x1 - 6);
    for (let k = 1; k < 16; k++) { const a = Math.PI * k / 16; p.push([x + s * sin(a) * out, r.y + h - cos(a) * h]); }
  });
  p.push([list.length % 2 ? w + 16 : -16, list[list.length - 1].y]);
  return p;
}
/** A slow wave for a row: `a` pixels high, `k` how close together. */
export const wave = (a: number, k: number, t: number) => (u: number) => a * sin(u * k + t);
