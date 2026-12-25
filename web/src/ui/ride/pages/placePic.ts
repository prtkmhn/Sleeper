// The four places as you see them through their rings on the Places page. Nothing is loaded: each is painted here once, on a small canvas,
// the way a painter would: the light first, then what is far and soft, then what is near.
import type { RealmId } from '../../../world/ride/realm';

type G = CanvasRenderingContext2D;
type RGB = readonly [number, number, number];
/** All painting is in units of the picture, 0..1. */
const SIZE = 440, TAU = Math.PI * 2, { sin, cos, PI, hypot, min, max } = Math;
const luck = (seed: number) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const css = (c: RGB, o = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${o})`;
const blend = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** A breath of colour, strongest in the middle. */
const puff = (g: G, x: number, y: number, r: number, c: RGB, o: number, flat = 1) => {
  g.save(); g.translate(x, y); if (flat !== 1) g.scale(1, flat);
  const f = g.createRadialGradient(0, 0, 0, 0, 0, r);
  f.addColorStop(0, css(c, o)); f.addColorStop(.35, css(c, o * .78)); f.addColorStop(.7, css(c, o * .26)); f.addColorStop(1, css(c, 0));
  g.fillStyle = f; g.fillRect(-r, -r, r * 2, r * 2); g.restore();
};
const wash = (g: G, stops: [number, RGB, number?][], from = 0, to = 1) => { const f = g.createLinearGradient(0, from, 0, to); stops.forEach(([at, c, o]) => f.addColorStop(at, css(c, o ?? 1))); g.fillStyle = f; g.fillRect(0, 0, 1, 1); };
const bowl = (g: G, x: number, y: number, r: number, stops: [number, RGB, number?][]) => { const f = g.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([at, c, o]) => f.addColorStop(at, css(c, o ?? 1))); g.fillStyle = f; g.fillRect(0, 0, 1, 1); };
/** Painted small and laid on large: that is how far things get soft, without a filter a phone may not have. */
const far = (g: G, size: number, paint: (g: G) => void, how: GlobalCompositeOperation = 'source-over', o = 1) => {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const s = c.getContext('2d')!; s.scale(size, size); paint(s);
  g.save(); g.imageSmoothingQuality = 'high'; g.globalCompositeOperation = how; g.globalAlpha = o; g.drawImage(c, 0, 0, 1, 1); g.restore();
  c.width = 0;
};
/** Light that falls in shafts from one point. */
const shafts = (g: G, x: number, y: number, list: [number, number, number][], c: RGB, long = 1) => far(g, 72, (s) => {
  for (const [a, w, o] of list) {
    const f = s.createRadialGradient(x, y, .05, x, y, long); f.addColorStop(0, css(c, o)); f.addColorStop(1, css(c, 0));
    s.fillStyle = f; s.beginPath(); s.moveTo(x, y); s.lineTo(x + cos(a - w) * long * 1.4, y + sin(a - w) * long * 1.4); s.lineTo(x + cos(a + w) * long * 1.4, y + sin(a + w) * long * 1.4); s.fill();
  }
}, 'lighter');

// ---- the sky: a sea of clouds under a low sun ----
/** Soft noise, 0..1, a few sizes on top of each other. */
const noise = (seed: number) => {
  const chance = luck(seed), T = Float32Array.from({ length: 1024 }, chance), at = (i: number, j: number) => T[(i * 57 + j * 131) & 1023], ease = (v: number) => v * v * (3 - 2 * v);
  const one = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j), a = at(i, j) + (at(i + 1, j) - at(i, j)) * u, b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * u; return a + (b - a) * v; };
  return (x: number, y: number) => one(x, y) * .52 + one(x * 2.1 + 7, y * 2.1) * .27 + one(x * 4.3, y * 4.3 + 3) * .14 + one(x * 8.9 + 1, y * 8.9) * .07;
};
/** Banks of cloud, one behind the other. Each is made of round heads that melt into each other, and is lit by the sun behind it. */
function clouds(g: G, sun: readonly [number, number], banks: { y: number; r: number; k: number; towers: readonly [number, number, number][] }[]): void {
  const N = 176, chance = luck(47), n = noise(9), px = N * N, wx = new Float32Array(px), wy = new Float32Array(px), sum = new Float32Array(px), nx = new Float32Array(px), ny = new Float32Array(px), nz = new Float32Array(px), thick = new Float32Array(px);
  for (let j = 0, q = 0; j < N; j++) for (let i = 0; i < N; i++, q++) { wx[q] = n(i * .055, j * .055) - .5; wy[q] = n(i * .055 + 40, j * .055 + 9) - .5; }
  const c = document.createElement('canvas'); c.width = c.height = N;
  const s = c.getContext('2d')!, out = s.createImageData(N, N), D = out.data;
  g.save(); g.imageSmoothingQuality = 'high';
  for (const { y, r, k, towers } of banks) {
    for (const f of [sum, nx, ny, nz, thick]) f.fill(0);
    const heads: [number, number, number][] = [];
    for (let x = -.12; x < 1.12; x += r * .75) {
      let up = 0; for (const [tx, w, h] of towers) up += h * Math.exp(-((x - tx) ** 2) / (w * w));
      for (let v = 0; v <= up + .001; v += r * .7) { const R = r * (.75 + .55 * chance()) * (1 - .35 * (up ? v / (up + r) : 0)), X = x + (chance() - .5) * r * .8, Y = y - v + (chance() - .5) * r * .45; heads.push([X, Y, R]); for (let m = 0; m < 3; m++) { const a = -PI * (.12 + .76 * chance()); heads.push([X + cos(a) * R * .72, Y + sin(a) * R * .72, R * (.34 + .2 * chance())]); } }
    }
    for (const [X, Y, R] of heads) {
      const i0 = max(0, Math.floor((X - R * 1.5) * N)), i1 = min(N - 1, Math.ceil((X + R * 1.5) * N)), j0 = max(0, Math.floor((Y - R * 1.5) * N)), j1 = min(N - 1, Math.ceil((Y + R * 1.5) * N));
      for (let j = j0; j <= j1; j++) for (let i = i0, q = j * N + i0; i <= i1; i++, q++) {
        const u = ((i + .5) / N - X) / R + wx[q] * 1.15, v = ((j + .5) / N - Y) / R + wy[q] * 1.15, d = u * u + v * v;
        if (d >= 1) continue;
        const z = Math.sqrt(1 - d), w = Math.exp(z * 5 + (Y - y) * 9) * z;
        sum[q] += w; nx[q] += w * u; ny[q] += w * v; nz[q] += w * z; thick[q] = max(thick[q], min(1, z * 1.9));
      }
    }
    // Far banks take the colour of the air, near ones the violet of the evening.
    const lit = blend([255, 232, 190], [255, 214, 194], k), body = blend([252, 186, 156], [186, 132, 176], k), shade = blend([226, 150, 160], [96, 72, 142], k);
    for (let j = 0, q = 0; j < N; j++) for (let i = 0; i < N; i++, q++) {
      const X = (i + .5) / N, Y = (j + .5) / N, below = max(0, (Y - y) / (r * 2.2)), a = max(thick[q], below > .3 ? min(1, (below - .3) * 2) : 0), o = q * 4;
      if (a <= 0) { D[o + 3] = 0; continue; }
      const w = sum[q] || 1, sx = sun[0] - X, sy = sun[1] - Y, l = hypot(sx, sy) || 1, near = Math.exp(-l * 1.8), face = (nx[q] * sx + ny[q] * sy) / w / l, up = -ny[q] / w, rim = 1 - (sum[q] ? nz[q] / w : 1);
      const L = max(0, min(1, .34 + .62 * face + .30 * up + rim * face * .5 + (n(X * 9, Y * 9) - .5) * .30 - below * .22)), t = L < .5 ? blend(shade, body, L * 2) : blend(body, lit, (L - .5) * 2), glow = near * max(0, face) * rim * 1.5;
      D[o] = min(255, t[0] + glow * 60); D[o + 1] = min(255, t[1] + glow * 70); D[o + 2] = min(255, t[2] + glow * 40); D[o + 3] = a * 255;
    }
    s.putImageData(out, 0, 0); g.drawImage(c, 0, 0, 1, 1);
    // the air between this bank and the next
    puff(g, sun[0], y + r * .6, .62, blend([255, 206, 160], [232, 164, 176], k), .34 * (1 - k * .5), .13);
  }
  g.restore(); c.width = 0;
}
function sky(g: G): void {
  const chance = luck(11), sun = [.62, .35] as const;
  wash(g, [[0, [104, 98, 162]], [.16, [168, 128, 174]], [.33, [238, 164, 152]], [.46, [255, 202, 146]], [.62, [250, 184, 160]], [1, [128, 96, 158]]]);
  puff(g, sun[0], sun[1], .62, [255, 214, 150], .70); puff(g, sun[0], sun[1], .24, [255, 238, 200], .85);
  // thin high cloud, drawn out by the wind
  far(g, 110, (s) => { for (let i = 0; i < 26; i++) { const x = chance() * 1.1 - .05, y = .05 + chance() * .22; puff(s, x, y, .10 + .22 * chance(), blend([255, 200, 200], [255, 236, 214], chance()), .10 + .16 * chance(), .07 + .08 * chance()); } });
  const disc = g.createRadialGradient(...sun, 0, ...sun, .060); disc.addColorStop(0, '#fffdf2'); disc.addColorStop(.80, '#fff3d2'); disc.addColorStop(1, 'rgba(255,232,186,0)');
  g.fillStyle = disc; g.beginPath(); g.arc(...sun, .060, 0, TAU); g.fill();
  clouds(g, sun, [
    { y: .475, r: .030, k: 0, towers: [[.10, .14, .12], [.32, .05, .04], [.95, .12, .10]] },
    { y: .565, r: .055, k: .30, towers: [[-.02, .17, .24], [1.0, .10, .12]] },
    { y: .69, r: .085, k: .58, towers: [[.88, .16, .11], [.34, .10, .03]] },
    { y: .87, r: .13, k: .86, towers: [[.06, .20, .13]] },
    { y: 1.06, r: .18, k: 1.05, towers: [] },
  ]);
  puff(g, sun[0], sun[1], .8, [255, 206, 150], .18);
}

// ---- the reef: a window of rock, and the light behind it ----
/** Coral that branches like a small tree. */
const branch = (g: G, x: number, y: number, a: number, l: number, w: number, n: number, dark: RGB, light: RGB, chance: () => number) => {
  const X = x + cos(a) * l, Y = y + sin(a) * l, bend = (chance() - .5) * l * .5;
  for (const [c, m, off] of [[dark, 1, 0], [light, .46, -.22]] as const) { g.strokeStyle = css(c, m < 1 ? .85 : 1); g.lineWidth = w * m; g.beginPath(); g.moveTo(x + w * off, y); g.quadraticCurveTo((x + X) / 2 + bend + w * off, (y + Y) / 2, X + w * off, Y); g.stroke(); }
  if (n > 0) for (const s of [-1, 1]) if (n > 1 || chance() > .15) branch(g, X, Y, a + s * (.30 + .30 * chance()), l * (.66 + .2 * chance()), w * .72, n - 1, dark, light, chance);
};
/** Coral that grows as a round cushion. */
const dome = (g: G, x: number, y: number, r: number, dark: RGB, light: RGB, chance: () => number) => {
  g.save(); g.beginPath(); g.ellipse(x, y, r, r * .78, 0, 0, TAU); g.clip();
  g.fillStyle = css(dark); g.fillRect(x - r, y - r, r * 2, r * 2); puff(g, x + r * .15, y - r * .5, r * 1.15, light, .95);
  for (let i = 0; i < 34; i++) { const a = chance() * TAU, d = Math.sqrt(chance()) * r, X = x + cos(a) * d, Y = y + sin(a) * d * .78; puff(g, X, Y, r * .13, blend(dark, light, .1 + .5 * chance()), .55); puff(g, X, Y - r * .05, r * .07, light, .5); }
  g.restore();
};
function reef(g: G): void {
  const chance = luck(23);
  bowl(g, .53, .20, .95, [[0, [240, 255, 248]], [.16, [178, 238, 238]], [.36, [92, 196, 214]], [.62, [34, 128, 170]], [1, [10, 66, 108]]]);
  // the skin of the water, seen from below
  far(g, 120, (s) => { for (let i = 0; i < 34; i++) { const y = .10 + chance() * .22; puff(s, .2 + chance() * .66, y, .05 + .16 * chance(), [250, 255, 252], .16 + .22 * chance(), .05 + .05 * chance()); } }, 'screen');
  shafts(g, .53, -.06, [[1.05, .05, .30], [1.28, .035, .34], [1.47, .06, .30], [1.70, .035, .36], [1.92, .055, .28], [2.16, .03, .24]], [170, 240, 236], 1.05);
  // rocks far away, almost water themselves
  far(g, 90, (s) => { for (const [x, y, w, h, o] of [[.36, .66, .070, .20, .6], [.42, .68, .045, .12, .6], [.70, .67, .050, .15, .5], [.62, .69, .10, .06, .45]]) { s.fillStyle = css([54, 150, 178], o); s.beginPath(); s.ellipse(x, y, w, h, 0, 0, TAU); s.fill(); } });
  // the sand, bright where the light falls
  const sand = g.createLinearGradient(0, .64, 0, 1); sand.addColorStop(0, 'rgba(96,190,204,0)'); sand.addColorStop(.22, 'rgba(120,204,206,.92)'); sand.addColorStop(1, 'rgb(40,118,144)'); g.fillStyle = sand; g.fillRect(0, .6, 1, .4);
  puff(g, .54, .76, .42, [226, 246, 220], .70, .26);
  far(g, 90, (s) => { for (let i = 0; i < 40; i++) puff(s, .15 + .7 * chance(), .74 + .26 * chance(), .03 + .07 * chance(), chance() > .5 ? [240, 255, 236] : [40, 130, 156], .16, .16); });
  // the arch: rock all around, its inner edge in the light
  const mouth = (s: G, d = 0) => { s.moveTo(.11 - d, 1.02); s.bezierCurveTo(.17 - d, .84, .10 - d, .70, .175 - d, .56); s.bezierCurveTo(.20 - d, .47, .185 - d, .40, .265 - d, .31 - d * .4); s.bezierCurveTo(.33 - d * .5, .21 - d, .43, .20 - d, .51, .165 - d); s.bezierCurveTo(.60, .13 - d, .70 + d * .5, .20 - d, .755 + d, .27 - d * .5); s.bezierCurveTo(.84 + d, .36, .815 + d, .46, .865 + d, .57); s.bezierCurveTo(.92 + d, .70, .86 + d, .86, .91 + d, 1.02); };
  const rock = (s: G) => { s.beginPath(); s.rect(-.02, -.02, 1.04, 1.06); mouth(s); s.closePath(); };
  g.save(); rock(g); g.clip('evenodd');
  bowl(g, .53, .42, .72, [[0, [44, 124, 142]], [.52, [30, 96, 118]], [.78, [14, 58, 84]], [1, [7, 34, 60]]]);
  for (let i = 0; i < 300; i++) { const x = chance(), y = chance(), r = .012 + .05 * chance(); puff(g, x, y, r, chance() > .5 ? [84, 160, 166] : [6, 36, 60], .10 + .20 * chance(), .7); }
  g.restore();
  far(g, 130, (s) => { s.lineJoin = 'round'; s.beginPath(); mouth(s, .006); s.strokeStyle = 'rgba(176,240,232,.55)'; s.lineWidth = .016; s.stroke(); }, 'screen', .85);
  puff(g, .53, .24, .42, [220, 255, 250], .34);
  // a few fish, far enough to be only light
  for (let i = 0; i < 7; i++) { const x = .63 + .13 * chance() - i * .010, y = .42 + .08 * chance(), l = .010 + .006 * chance(); g.fillStyle = css(blend([255, 212, 128], [246, 250, 222], chance()), .80); g.beginPath(); g.ellipse(x, y, l, l * .36, -.12, 0, TAU); g.fill(); g.beginPath(); g.moveTo(x + l * .8, y); g.lineTo(x + l * 1.6, y - l * .4); g.lineTo(x + l * 1.5, y + l * .4); g.fill(); }
  // what grows near you, in the shade of the rock
  far(g, 170, (s) => { s.lineCap = 'round'; for (const a of [-1.98, -1.66, -1.30]) branch(s, .80, .80, a, .072, .018, 3, [92, 74, 124], [206, 140, 162], chance); dome(s, .23, .79, .085, [84, 82, 104], [214, 170, 138], chance); dome(s, .92, .80, .08, [40, 92, 116], [120, 190, 184], chance); });
  g.lineCap = 'round';
  for (const a of [-2.15, -1.78, -1.46, -1.10]) branch(g, .15, .95, a, .086, .024, 4, [122, 52, 88], [240, 138, 138], chance);
  dome(g, .35, .97, .10, [92, 62, 108], [220, 150, 172], chance); dome(g, .90, .95, .14, [104, 74, 84], [240, 178, 128], chance);
  far(g, 90, (s) => wash(s, [[0, [10, 60, 92], 0], [.72, [10, 60, 92], 0], [1, [8, 44, 78], .55]]));
  wash(g, [[0, [6, 40, 70], .30], [.18, [6, 40, 70], 0], [.8, [8, 50, 84], 0], [1, [8, 44, 78], .35]]);
}

// ---- the kelp: long stems, and the sun through their leaves ----
function kelp(g: G): void {
  const chance = luck(5), light = [.56, .03] as const;
  bowl(g, light[0], light[1], 1.12, [[0, [255, 250, 206]], [.13, [226, 230, 150]], [.32, [146, 182, 106]], [.58, [70, 122, 84]], [.82, [30, 74, 60]], [1, [14, 44, 42]]]);
  far(g, 120, (s) => { for (let i = 0; i < 30; i++) puff(s, chance(), .01 + chance() * .17, .05 + .13 * chance(), [255, 252, 214], .16 + .24 * chance(), .10 + .08 * chance()); }, 'screen');
  shafts(g, light[0] + .03, -.12, [[1.12, .040, .34], [1.36, .05, .32], [1.58, .035, .38], [1.80, .055, .30], [2.06, .04, .30]], [236, 240, 160], 1.2);
  const leaf = (s: G, x: number, y: number, a: number, l: number, dark: RGB, bright: RGB, o: number) => {
    s.save(); s.translate(x, y); s.rotate(a);
    const f = s.createLinearGradient(0, 0, l, 0); f.addColorStop(0, css(dark, o)); f.addColorStop(1, css(bright, o));
    s.fillStyle = f; s.beginPath(); s.moveTo(0, 0); s.bezierCurveTo(l * .20, -l * .13, l * .62, -l * .13, l, l * .16); s.bezierCurveTo(l * .66, l * .035, l * .30, l * .075, 0, 0); s.fill();
    s.strokeStyle = css(bright, o * .5); s.lineWidth = l * .014; s.beginPath(); s.moveTo(l * .04, -l * .005); s.quadraticCurveTo(l * .52, -l * .075, l * .96, l * .135); s.stroke(); s.restore();
  };
  /** One plant from the ground to the light. Its leaves glow where the sun comes through. */
  const stem = (s: G, x0: number, sway: number, l: number, gap: number, dark: RGB, bright: RGB, o: number, top = -.05) => {
    const p = chance() * TAU, at = (y: number) => x0 + sway * sin(y * 3.6 + p) + .3 * sway * sin(y * 8 + p);
    s.strokeStyle = css(blend(dark, bright, .3), o); s.lineWidth = l * .045; s.lineCap = 'round'; s.beginPath(); for (let y = 1.05; y > top; y -= .02) s.lineTo(at(y), y); s.stroke();
    // Some hang, some float; near the light they are thin and gold.
    for (let y = 1.04, side = chance() > .5 ? 1 : -1; y > top; y -= gap * (.35 + 1.1 * chance())) {
      const x = at(y), k = max(0, 1 - hypot(x - light[0], (y - light[1]) * .8) * 1.25), a = -.35 + 1.5 * chance() ** .8, m = l * (.55 + .75 * chance()), d = blend(dark, [150, 150, 66], k * .8), b = blend(blend(bright, dark, .45 * chance()), [255, 240, 150], k);
      s.save(); s.translate(x, y); s.scale(side, 1); leaf(s, 0, 0, a, m, d, b, o);
      s.fillStyle = css(b, o); s.beginPath(); s.ellipse(m * .03, 0, m * .042, m * .028, a, 0, TAU); s.fill(); s.restore();
      if (chance() > .22) side = -side;
    }
  };
  far(g, 62, (s) => { for (const x of [.18, .33, .44, .60, .71, .84]) stem(s, x, .018, .085, .030, [98, 144, 92], [164, 196, 116], .6); });
  puff(g, .55, .50, .5, [186, 208, 126], .24);
  far(g, 230, (s) => { stem(s, .30, .026, .115, .040, [62, 106, 58], [166, 182, 84], .92); stem(s, .74, .028, .12, .042, [58, 102, 58], [170, 182, 80], .92); stem(s, .47, .014, .08, .045, [70, 116, 66], [168, 188, 96], .7); });
  shafts(g, light[0] + .03, -.12, [[1.25, .03, .20], [1.68, .04, .22]], [250, 246, 180], 1.1);
  stem(g, .10, .040, .20, .046, [58, 72, 30], [212, 162, 58], 1); stem(g, .92, .034, .19, .048, [48, 68, 34], [200, 164, 62], 1); stem(g, -.01, .03, .20, .05, [40, 58, 28], [170, 128, 48], 1);
  // the ground, and dust that catches the light
  far(g, 110, (s) => { for (let i = 0; i < 16; i++) puff(s, i / 15, 1.0 + .03 * sin(i * 2), .10 + .05 * chance(), [18, 46, 34], .85, .55); });
  for (let i = 0; i < 46; i++) { const x = .15 + .75 * chance(), y = chance() * .85; puff(g, x, y, .003 + .008 * chance(), [255, 252, 206], .35 + .5 * chance()); }
  puff(g, ...light, .5, [255, 250, 196], .40);
}

// ---- the deep: almost no light but the light of who lives there ----
function deep(g: G): void {
  const chance = luck(31);
  bowl(g, .5, -.05, 1.2, [[0, [44, 96, 158]], [.25, [22, 56, 116]], [.55, [10, 28, 76]], [1, [4, 9, 34]]]);
  shafts(g, .46, -.25, [[1.28, .05, .20], [1.50, .035, .24], [1.72, .06, .18]], [84, 150, 214], 1.05);
  puff(g, .56, .42, .50, [70, 96, 220], .42);
  // rocks below, only their edge is seen, and a warm light behind them: your lantern
  puff(g, .30, .86, .34, [255, 176, 110], .38, .7); puff(g, .30, .84, .10, [255, 224, 170], .5);
  far(g, 130, (s) => { for (const [x, y, r] of [[.02, .98, .20], [.20, 1.04, .15], [.44, 1.06, .16], [.70, 1.02, .17], [.95, .93, .22]]) { puff(s, x, y - .015, r * 1.12, [52, 84, 150], .55, .8); puff(s, x, y + r * .1, r * 1.5, [4, 10, 34], 1, .74); puff(s, x, y + r * .2, r * 1.3, [4, 10, 34], 1, .74); } });
  /** A jelly: a bell you can see through, with frills and long threads. */
  const jelly = (s: G, x: number, y: number, r: number, lean: number, o: number) => {
    s.save(); s.translate(x, y); s.rotate(lean); s.scale(r, r); s.globalCompositeOperation = 'lighter';
    puff(s, 0, .1, 2.9, [84, 120, 255], .30 * o); puff(s, 0, -.1, 1.5, [140, 140, 255], .16 * o);
    s.lineCap = 'round';
    for (let i = 0; i < 17; i++) { // threads
      const u = i / 16 * 2 - 1, X = u * .92, l = 2.3 + 1.5 * chance(), p = chance() * TAU, f = s.createLinearGradient(0, .3, 0, l); f.addColorStop(0, css([176, 206, 255], .55 * o)); f.addColorStop(1, css([120, 140, 255], 0));
      s.strokeStyle = f; s.lineWidth = .016; s.beginPath(); for (let k = 0; k <= 26; k++) { const v = k / 26; s.lineTo(X * (1 - .25 * v) + .16 * v * sin(v * 6.5 + p) + .12 * v, .26 + v * (l - .26)); } s.stroke();
    }
    for (let i = 0; i < 5; i++) { // arms
      const u = (i - 2) * .20, l = 1.7 + .5 * chance(), p = i * 1.7, f = s.createLinearGradient(0, .1, 0, l); f.addColorStop(0, css([244, 190, 255], .04 * o)); f.addColorStop(.16, css([236, 184, 255], .22 * o)); f.addColorStop(.5, css([190, 150, 255], .15 * o)); f.addColorStop(1, css([150, 140, 255], 0));
      s.fillStyle = f; s.beginPath(); const n = 40, mid = (v: number) => u * (1 - .3 * v) + .12 * v * sin(v * 5 + p) + .10 * v, w = (v: number) => (.11 - .08 * v) * min(1, .25 + v * 4) * (1 + .30 * sin(v * 26 + p));
      for (let k = 0; k <= n; k++) { const v = k / n; s.lineTo(mid(v) - w(v), .08 + v * l); } for (let k = n; k >= 0; k--) { const v = k / n; s.lineTo(mid(v) + w(v + .06), .08 + v * l); } s.fill();
    }
    const bell = () => { s.beginPath(); s.moveTo(-1, .22); s.bezierCurveTo(-1.08, -.62, -.52, -.94, 0, -.94); s.bezierCurveTo(.52, -.94, 1.08, -.62, 1, .22); for (let i = 0; i < 9; i++) { const a = 1 - i * 2 / 9, b = a - 2 / 9; s.quadraticCurveTo((a + b) / 2, .40 - .05 * Math.abs((a + b) / 2), b, .22); } };
    bell(); const f = s.createRadialGradient(0, .25, .1, 0, -.05, 1.12); f.addColorStop(0, css([120, 120, 255], .08 * o)); f.addColorStop(.62, css([130, 146, 255], .16 * o)); f.addColorStop(.90, css([170, 196, 255], .40 * o)); f.addColorStop(1, css([220, 232, 255], .62 * o)); s.fillStyle = f; s.fill();
    s.save(); bell(); s.clip();
    for (let i = 0; i < 11; i++) { const u = i / 10 * 2 - 1; s.strokeStyle = css([210, 224, 255], .17 * o); s.lineWidth = .022; s.beginPath(); s.moveTo(0, -.94); s.quadraticCurveTo(u * 1.15, -.62, u * .98, .32); s.stroke(); }
    for (const [X, Y] of [[-.30, -.24], [.30, -.24], [-.15, -.02], [.16, -.03]]) { puff(s, X, Y, .30, [255, 150, 224], .40 * o, .72); puff(s, X, Y, .12, [255, 214, 246], .20 * o, .72); }
    puff(s, -.34, -.60, .46, [230, 240, 255], .30 * o, .6); s.restore();
    s.strokeStyle = css([220, 232, 255], .30 * o); s.lineWidth = .020; bell(); s.stroke();
    s.restore();
  };
  far(g, 150, (s) => { jelly(s, .20, .30, .055, -.25, .60); jelly(s, .86, .22, .036, .3, .42); });
  jelly(g, .575, .345, .165, .16, 1);
  // sparks of small life
  g.save(); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 64; i++) { const x = chance(), y = chance() * .92, r = .002 + .007 * chance() ** 4, c = ([[150, 200, 255], [190, 160, 255], [140, 240, 236]] as const)[i % 3]; puff(g, x, y, r * 2.6, c, .35 + .4 * chance()); puff(g, x, y, r * .8, [240, 248, 255], .8); }
  g.restore();
}

const PAINT: Record<RealmId, (g: G) => void> = { clouds: sky, reef, kelp, deep }, made = new Map<RealmId, HTMLCanvasElement>();
export const painted = (id: RealmId): boolean => made.has(id);
/** The picture of a place, painted the first time it is asked for. */
export function placePic(id: RealmId): HTMLCanvasElement {
  let c = made.get(id);
  if (!c) {
    c = document.createElement('canvas'); c.width = c.height = SIZE;
    const g = c.getContext('2d')!; g.scale(SIZE, SIZE); PAINT[id](g); made.set(id, c);
  }
  return c;
}
