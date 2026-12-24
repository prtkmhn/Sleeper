// The ocean map: pinch out of the water you're in and it shrinks into one bubble among the others,
// each world hanging at its own depth in its own water. Pinch into a bubble, or tap it, to dive there.
// Drawn on a 2D canvas over the 3D water, so it costs nothing while hidden.

import { ANIMALS } from '../ui/water/animals';
import type { TideLook } from './tide';

export interface MapIsland {
  id: string; name: string; feel: string; sounds?: string[]; songs?: string[];
  /** Where it floats on the map, 0..1 across and 0 (surface) .. 1 (deepest) down. */
  x: number; y: number;
  deep: string; mid: string; top: string; accent: string;
}

/** The four worlds on the map, from the bright surface down to the dark. */
export const MAP_LAYOUT: Record<string, { x: number; y: number }> = {
  coral: { x: .77, y: .195 },
  lagoon: { x: .23, y: .425 },
  kelp: { x: .77, y: .655 },
  abyss: { x: .23, y: .885 },
};

type RGB = [number, number, number];
const rgb = (h: string): RGB => { const n = parseInt(h.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const lift = (c: RGB, k: number): RGB => [c[0] + (255 - c[0]) * k, c[1] + (255 - c[1]) * k, c[2] + (255 - c[2]) * k];
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (t: number) => t * t * (3 - 2 * t);
const HAND = 'Optima, Candara, "Segoe UI", sans-serif';

interface Mote { x: number; y: number; s: number; v: number; ph: number }

export class OceanMap {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private islands: MapIsland[] = [];
  /** 0..1 for each world: how much it swells under a finger. */
  private grown = new Map<string, number>();
  /** Where the controls' own water begins. The map ends there. */
  private floor = 0;
  private motes: Mote[] = [];
  /** 0: the map is hidden and you're in the water; 1: the whole ocean is in view. */
  zoom = 0;
  /** The island the zoom grows out of and back into. */
  focus = '';
  current = '';
  private hover = '';
  private t = 0;

  constructor(host: HTMLElement | null) {
    this.canvas = document.createElement('canvas');
    Object.assign(this.canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', opacity: '0' });
    this.canvas.setAttribute('aria-hidden', 'true');
    host?.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
    for (let i = 0; i < 140; i++) this.motes.push({ x: Math.random(), y: Math.random(), s: 0.5 + Math.random() * 1.8, v: 0.004 + Math.random() * 0.012, ph: Math.random() * 6.28 });
  }

  setIslands(list: MapIsland[]): void {
    this.islands = list;
  }

  /** The island under a screen point (-1..1, y up), or '' for open water. */
  hit(nx: number, ny: number): string {
    const W = this.canvas.clientWidth || 1, H = this.canvas.clientHeight || 1;
    const px = (nx + 1) / 2 * W, py = (1 - ny) / 2 * H;
    let best = '', bd = 1e9;
    for (const isl of this.islands) {
      const p = this.place(isl, W, H);
      const d = Math.hypot(px - p.x, py - p.y) / p.r;
      // In portrait the words beside a bubble belong to it, so its whole row dives.
      const label = W > H ? Math.abs(px - p.x) < 100 && py > p.y && py < p.y + p.r + 90 : Math.abs(py - p.y) < p.r * 1.05;
      if ((d < 1.35 || label) && d < bd) { bd = d; best = isl.id; }
    }
    return best;
  }

  highlight(id: string): void { this.hover = id; }

  /** Where an island sits, and how big, at full zoom-out. */
  private place(isl: MapIsland, W: number, H: number): { x: number; y: number; r: number } {
    if (W > H) {
      // Down a slope from the bright shallows on the left to the dark on the right, each with its words beneath it.
      const i = this.islands.indexOf(isl), r = Math.min(W * .085, H * .15), from = Math.max(96, H * .13) + r, to = Math.max(from, (this.floor || H - 190) - r - 112);
      return { x: W * (.125 + .25 * i), y: from + (to - from) * i / 3, r };
    }
    // Four rows between the heading and the water of the controls, a bubble at one side and its words at the other.
    const top = Math.min(112, H * .15), row = ((this.floor || H - 190) - top - 14) / 4, r = Math.max(1, Math.min(W * .155, row * .42, 84));
    return { x: isl.x < .5 ? r + 22 : W - r - 22, y: top + row * (this.islands.indexOf(isl) + .5), r };
  }

  draw(dt: number, beat: number, tide: TideLook | null): void {
    this.t += dt;
    const z = this.zoom;
    this.canvas.style.opacity = String(Math.min(1, ease(Math.min(1, z * 1.6))));
    if (z <= 0.001) return;
    const c = this.canvas, ctx = this.ctx;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = c.clientWidth || 1, H = c.clientHeight || 1;
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const line = tide ? tide.heights[tide.heights.length >> 1] : H - 190;
    this.floor = this.floor ? this.floor + (line - this.floor) * (1 - Math.exp(-dt * 3)) : line;
    for (const { id } of this.islands) {
      const g = this.grown.get(id) ?? 0;
      this.grown.set(id, g + ((id === this.hover ? 1 : 0) - g) * (1 - Math.exp(-dt * 12)));
    }

    // the open ocean: light from above fading to the dark far below
    const sea = ctx.createLinearGradient(0, 0, 0, H);
    sea.addColorStop(0, '#1d6f9c'); sea.addColorStop(0.25, '#0c3f69'); sea.addColorStop(0.6, '#071b3a'); sea.addColorStop(1, '#03020c');
    ctx.fillStyle = sea; ctx.fillRect(0, 0, W, H);
    // slow light shafts from the surface
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      const x = W * (0.1 + i * 0.17) + Math.sin(this.t * 0.07 + i * 1.7) * W * 0.05;
      ctx.save();
      ctx.translate(x, 0);
      ctx.transform(1, 0, (i - 2.5) * 0.08, 1, 0, 0);
      ctx.scale(W * (0.06 + 0.02 * Math.sin(i * 32)), H * 0.65);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, 'rgba(170,225,255,0.14)'); g.addColorStop(1, 'rgba(170,225,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-1, 0, 2, 1);
      ctx.restore();
    }
    ctx.restore();

    // the zoom: at z near 0 the current island fills the view, at 1 the whole ocean shows
    const f = this.islands.find((i) => i.id === (this.focus || this.current));
    const k = ease(Math.min(1, z));
    let sc = 1, ox = 0, oy = 0;
    if (f) {
      const p = this.place(f, W, H);
      const big = Math.max(W, H) / (p.r * 1.3);
      // shrink evenly (in log scale) while the island slides from the centre to its place
      sc = Math.exp(Math.log(big) * (1 - k));
      ox = (W / 2 + (p.x - W / 2) * k) - p.x * sc;
      oy = (H / 2 + (p.y - H / 2) * k) - p.y * sc;
    }
    ctx.save();
    ctx.translate(ox, oy); ctx.scale(sc, sc);

    // drifting motes, rising slowly
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const m of this.motes) {
      m.y -= m.v * dt * 0.3; if (m.y < -0.02) m.y = 1.02;
      const x = (m.x + Math.sin(this.t * 0.2 + m.ph) * 0.01) * W, y = m.y * H;
      const a = 0.25 + 0.25 * Math.sin(this.t * 0.8 + m.ph);
      ctx.fillStyle = m.y > 0.55 ? `rgba(120,240,255,${a})` : `rgba(220,245,255,${a * 0.7})`;
      ctx.beginPath(); ctx.arc(x, y, m.s, 0, 6.283); ctx.fill();
    }
    ctx.restore();

    this.land(ctx, W, H);
    this.life(ctx, W, H);

    // One thread of light joins the worlds from the bright water down to the dark.
    const at = this.islands.map((isl) => this.place(isl, W, H)), thread = new Path2D();
    at.forEach((p, i) => {
      if (!i) return thread.moveTo(p.x, p.y);
      const q = at[i - 1], m = (q.y + p.y) / 2;
      if (W > H) thread.bezierCurveTo((q.x + p.x) / 2, q.y + 46, (q.x + p.x) / 2, p.y - 46, p.x, p.y); else thread.bezierCurveTo(q.x, m, p.x, m, p.x, p.y);
    });
    ctx.save();
    ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(150,215,235,.07)'; ctx.lineWidth = 9; ctx.stroke(thread);
    ctx.strokeStyle = 'rgba(220,242,246,.34)'; ctx.lineWidth = 1.2; ctx.stroke(thread);
    // a glint running down it
    ctx.setLineDash([26, 2400]); ctx.lineDashOffset = -(this.t * 62 % 1700);
    ctx.strokeStyle = 'rgba(255,236,190,.9)'; ctx.lineWidth = 1.8; ctx.stroke(thread);
    ctx.restore();

    for (const isl of this.islands) this.drawWorld(ctx, isl, W, H, beat, k);
    ctx.restore();

    // Below the line the real water of the controls shows through.
    if (tide) {
      const n = tide.heights.length;
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath(); ctx.moveTo(-40, H + 40);
      for (let i = 0; i < n; i++) ctx.lineTo(i / (n - 1) * W, tide.heights[i]);
      ctx.lineTo(W + 40, H + 40); ctx.closePath();
      ctx.fill();
      // and its light spills a little way up
      for (let i = 0; i < 6; i++) { ctx.strokeStyle = `rgba(0,0,0,${.13 + i * .03})`; ctx.lineWidth = 40 - i * 7; ctx.stroke(); }
      ctx.restore();
    }
  }

  /** The bottom of the sea: a slope on a wide screen, a ledge under every world on a tall one, each with what grows there. */
  private land(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    const at = this.islands.map((isl) => this.place(isl, W, H)), t = this.t, wide = W > H;
    ctx.save();
    // The top of the water, seen from below.
    ctx.lineCap = 'round';
    for (let j = 0; j < 3; j++) {
      ctx.strokeStyle = `rgba(214,244,255,${.34 - j * .1})`; ctx.lineWidth = 2.4 - j * .7;
      ctx.beginPath();
      for (let x = -20; x <= W + 20; x += 13) ctx.lineTo(x, 7 + j * 8 + (3 + j) * Math.sin(x * (.021 - j * .003) + t * (.5 + j * .13) + j * 2));
      ctx.stroke();
    }
    if (wide) {
      const ground = ctx.createLinearGradient(0, at[0].y, 0, H);
      ground.addColorStop(0, 'rgba(22,74,96,.95)'); ground.addColorStop(.45, 'rgba(7,30,52,.97)'); ground.addColorStop(1, 'rgba(2,5,16,1)');
      ctx.fillStyle = ground;
      ctx.beginPath(); ctx.moveTo(-40, H + 40);
      for (let x = -40; x <= W + 40; x += 16) ctx.lineTo(x, this.slope(x, W, at));
      ctx.lineTo(W + 40, H + 40); ctx.fill();
    }
    this.islands.forEach((isl, i) => {
      const p = at[i], side = p.x < W / 2 ? -1 : 1, edge = side < 0 ? -30 : W + 30, acc = rgb(isl.accent), mid = rgb(isl.mid), deep = rgb(isl.deep);
      const top = (x: number) => wide ? this.slope(x, W, at) : p.y + p.r * (1.2 - .42 * clamp01((x - (p.x - side * p.r * 1.7)) / (edge - (p.x - side * p.r * 1.7)))) + 4 * Math.sin(x * .07 + i * 2);
      const tip = p.x - side * p.r * 1.7, reach = wide ? p.r * 1.3 : Math.abs(edge - tip);
      if (!wide) {
        const rock = ctx.createLinearGradient(0, p.y + p.r * .7, 0, p.y + p.r * 2.1);
        rock.addColorStop(0, css(mix(mid, deep, .45), .95)); rock.addColorStop(1, css(deep, 0));
        ctx.fillStyle = rock; ctx.beginPath();
        for (let k = 0; k <= 14; k++) { const x = tip + (edge - tip) * k / 14; ctx.lineTo(x, top(x)); }
        ctx.lineTo(edge, p.y + p.r * 2.1); ctx.quadraticCurveTo(p.x, p.y + p.r * 2, tip, top(tip)); ctx.fill();
        ctx.strokeStyle = css(lift(acc, .3), .3); ctx.lineWidth = 1.2; ctx.beginPath();
        for (let k = 0; k <= 14; k++) { const x = tip + (edge - tip) * k / 14; ctx.lineTo(x, top(x)); }
        ctx.stroke();
      }
      // What grows there: sea grass under the surface, coral in the light, tall kelp below it, small lamps in the dark.
      for (let n = 0; n < 9; n++) {
        const u = (n + .5 + .3 * Math.sin(n * 7 + i)) / 9, x = wide ? p.x + (u - .5) * 2 * reach : tip + (edge - tip) * u, y = top(x) + 2;
        const h = p.r * (.18 + .2 * Math.abs(Math.sin(n * 2.3 + i))), sway = Math.sin(t * .7 + n) * 3;
        ctx.strokeStyle = css(n % 2 ? acc : mix(mid, acc, .5), .6); ctx.lineWidth = Math.max(1.6, p.r * .035);
        ctx.beginPath(); ctx.moveTo(x, y);
        if (isl.id === 'abyss') {
          ctx.lineWidth = 1; ctx.quadraticCurveTo(x + 4, y - h * .6, x + sway, y - h); ctx.stroke();
          const a = .5 + .4 * Math.sin(t * .9 + n * 1.7);
          ctx.fillStyle = css(acc, a * .3); ctx.beginPath(); ctx.arc(x + sway, y - h, 7, 0, 6.283); ctx.fill();
          ctx.fillStyle = css(lift(acc, .7), a); ctx.beginPath(); ctx.arc(x + sway, y - h, 2.1, 0, 6.283); ctx.fill();
        } else if (isl.id === 'kelp') {
          const tall = h * 2.6;
          ctx.bezierCurveTo(x - 7, y - tall * .35, x + 7, y - tall * .7, x + sway * 2, y - tall); ctx.stroke();
        } else if (isl.id === 'coral') {
          for (const lean of [-.5, 0, .55]) { ctx.moveTo(x, y); ctx.quadraticCurveTo(x + lean * h * .3, y - h * .5, x + lean * h + sway, y - h * (.8 - Math.abs(lean) * .4)); }
          ctx.stroke();
        } else {
          ctx.lineTo(x, y - h); ctx.moveTo(x, y - h * .4); ctx.quadraticCurveTo(x - h * .3, y - h * .5, x - h * .34, y - h * .85);
          ctx.moveTo(x, y - h * .55); ctx.quadraticCurveTo(x + h * .3, y - h * .6, x + h * .34, y - h); ctx.stroke();
        }
      }
    });
    ctx.restore();
  }

  /** The sea floor of the wide map: it falls away from world to world. */
  private slope(x: number, W: number, at: { x: number; y: number; r: number }[]): number {
    const u = Math.max(0, Math.min(at.length - 1.001, (x / W - .125) * 4)), i = Math.floor(u), k = ease(u - i);
    return at[i].y + (at[i + 1].y - at[i].y) * k + at[0].r * 1.12 + 5 * Math.sin(x * .02) + 3 * Math.sin(x * .053);
  }

  /** Each world's own animals pass through the open water at its depth. */
  private life(ctx: CanvasRenderingContext2D, W: number, H: number): void {
    const t = this.t;
    this.islands.forEach((isl, i) => {
      const p = this.place(isl, W, H), acc = lift(rgb(isl.accent), .35);
      isl.songs?.forEach((id, n) => {
        const swim = swimmer(id);
        if (!swim) return;
        const way = (i + n) % 2 ? -1 : 1, size = p.r * (.62 - n * .07), wide = W > H;
        const f = (t * (.011 + n * .002) + n * .27 + i * .17) % 1, span = wide ? W * .3 : W + 2 * size, middle = wide ? p.x : W / 2;
        const x = middle + (f - .5) * span * way, y = p.y + p.r * (wide ? -1.5 + n * .22 : -1.12 + n * .1) + 6 * Math.sin(t * .6 + n * 2);
        ctx.save();
        ctx.globalAlpha = .42 * Math.min(1, 6 * f, 6 * (1 - f));
        ctx.translate(x, y); ctx.scale(way * size / 1000, size / 1000); ctx.rotate(Math.sin(t * .8 + n * 2) * .07); ctx.translate(-500, -500);
        ctx.fillStyle = css(acc); ctx.fill(swim.body);
        ctx.restore();
      });
    });
  }

  /** A drop of the world itself: its water, its floor and its four animals, held in one bubble. */
  private drawWorld(ctx: CanvasRenderingContext2D, isl: MapIsland, W: number, H: number, beat: number, k: number): void {
    const p = this.place(isl, W, H), t = this.t, on = isl.id === this.current, hover = isl.id === this.hover;
    const seed = isl.y * 9, grow = this.grown.get(isl.id) ?? 0;
    const r = p.r * (1 + grow * .09 + (on ? .012 * beat : 0)), cx = p.x, cy = p.y + Math.sin(t * .5 + seed) * p.r * .05;
    const acc = rgb(isl.accent), mid = rgb(isl.mid), top = rgb(isl.top), deep = rgb(isl.deep);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient(cx, cy, r * .7, cx, cy, r * 2.2);
    halo.addColorStop(0, css(mid, on ? .55 : .34)); halo.addColorStop(1, css(mid, 0));
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, r * 2.2, 0, 6.283); ctx.fill();
    // you are here: the bubble keeps sending rings through the water
    if (on) for (let i = 0; i < 2; i++) {
      const f = (t * .22 + i * .5) % 1;
      ctx.strokeStyle = `rgba(255,230,176,${.5 * (1 - f) ** 1.6})`; ctx.lineWidth = 1.6 - f;
      ctx.beginPath(); ctx.arc(cx, cy, r * (1.05 + f * .62), 0, 6.283); ctx.stroke();
    }
    ctx.restore();

    const skin = new Path2D();
    for (let i = 0; i <= 60; i++) {
      const a = i / 60 * Math.PI * 2, q = r * (1 + .014 * Math.sin(a * 3 + t * .9 + seed) + .011 * Math.sin(a * 2 - t * .7));
      if (i) skin.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); else skin.moveTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q);
    }
    ctx.save();
    ctx.clip(skin);
    ctx.translate(cx, cy); ctx.scale(r, r);
    const water = ctx.createLinearGradient(0, -1, 0, 1);
    water.addColorStop(0, css(lift(top, .12))); water.addColorStop(.45, css(mid)); water.addColorStop(1, css(deep));
    ctx.fillStyle = water; ctx.fillRect(-1.1, -1.1, 2.2, 2.2);
    this.scene(ctx, isl.id, acc, deep, t);
    isl.songs?.forEach((id, i) => {
      const swim = swimmer(id);
      if (!swim) return;
      const way = i % 2 ? -1 : 1, f = (t * (.035 + i * .006) + i * .29 + seed) % 1, size = .74 - i * .05;
      ctx.save();
      ctx.translate((f * 3 - 1.5) * way, -.5 + i * .27 + Math.sin(t * .8 + i * 2) * .035);
      ctx.scale(way * size, size); ctx.rotate(Math.sin(t * .8 + i * 2 + .8) * .07); ctx.translate(-.5, -.5); ctx.scale(.001, .001);
      ctx.fillStyle = css(lift(acc, .3), .8 + .2 * (1 - i / 4)); ctx.fill(swim.body);
      ctx.fillStyle = css(lift(acc, .85), .72); ctx.fill(swim.top);
      ctx.restore();
    });
    // glass: darker toward the rim, a window of light above, light gathered below
    const glass = ctx.createRadialGradient(0, 0, .62, 0, 0, 1.02);
    glass.addColorStop(0, css(deep, 0)); glass.addColorStop(1, css(deep, .72));
    ctx.fillStyle = glass; ctx.fillRect(-1.1, -1.1, 2.2, 2.2);
    ctx.globalCompositeOperation = 'lighter';
    const pool = ctx.createRadialGradient(.34, .74, 0, .34, .74, .6);
    pool.addColorStop(0, css(lift(acc, .3), .42)); pool.addColorStop(1, css(acc, 0));
    ctx.fillStyle = pool; ctx.fillRect(-1.1, -1.1, 2.2, 2.2);
    ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = .055;
    ctx.beginPath(); ctx.arc(0, 0, .84, 3.55, 4.35); ctx.stroke();
    ctx.lineWidth = .05; ctx.beginPath(); ctx.arc(0, 0, .84, 4.56, 4.6); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = on ? 'rgba(255,230,176,.95)' : `rgba(234,246,242,${.42 + .4 * grow})`; ctx.lineWidth = on ? 1.7 : 1.1;
    ctx.stroke(skin);

    // its name, and the songs that live there
    const wide = W > H, room = wide ? ((this.floor || H - 190) - p.y - r - 60) / 30 : (p.r - 16) / 7;
    // With a menu drawn up over the map there is no room to read them, so they fade.
    ctx.globalAlpha = Math.max(0, Math.min((k - .75) / .25, room));
    const side = p.x < W / 2 ? 1 : -1;
    const x = wide ? cx : cx + side * (r + 18), size = Math.max(17, Math.min(24, p.r * .42));
    const songs = isl.sounds ?? [], rows = [songs.slice(0, 2).join(', '), songs.slice(2, 4).join(', ')];
    const line = size * .92, y = wide ? cy + r + 34 : p.y - line * .55;
    ctx.textAlign = wide ? 'center' : side > 0 ? 'left' : 'right';
    ctx.shadowColor = 'rgba(2,12,28,.8)'; ctx.shadowBlur = 8;
    ctx.fillStyle = on ? '#ffe6b0' : hover ? '#ffffff' : '#eaf6f2';
    ctx.font = `400 ${size}px ${HAND}`; ctx.fillText(isl.name, x, y);
    ctx.fillStyle = 'rgba(214,234,238,.92)'; ctx.font = `400 ${Math.max(14, size * .64)}px ${HAND}`;
    const width = wide ? W * .23 : W - r * 2 - 22 - 18 - 18;
    rows.forEach((words, i) => ctx.fillText(words, x, y + line * (1.12 + i * .98), width));
    ctx.shadowBlur = 0; ctx.globalAlpha = 1;
  }

  /** What stands on the floor of each world, in bubble radii. */
  private scene(ctx: CanvasRenderingContext2D, id: string, acc: RGB, deep: RGB, t: number): void {
    ctx.lineCap = 'round';
    if (id === 'coral') {
      // the sun on the water, seen from just above it
      const glow = ctx.createRadialGradient(.1, -.12, .04, .1, -.12, .95);
      glow.addColorStop(0, 'rgba(255,226,150,.95)'); glow.addColorStop(.3, 'rgba(255,190,110,.42)'); glow.addColorStop(1, 'rgba(255,173,71,0)');
      ctx.fillStyle = glow; ctx.fillRect(-1.1, -1.1, 2.2, 2.2);
      ctx.fillStyle = '#ffeebf'; ctx.beginPath(); ctx.arc(.1, -.12, .2, 0, 6.283); ctx.fill();
      for (let j = 0; j < 4; j++) {
        ctx.fillStyle = css(j ? deep : lift(acc, .1), .3 + j * .13);
        ctx.beginPath(); ctx.moveTo(-1.1, 1.1);
        for (let i = 0; i <= 24; i++) { const x = -1.1 + i * .092; ctx.lineTo(x, -.02 + j * .2 + .035 * Math.sin(x * (7 - j) + t * (1.1 - j * .15) + j * 2)); }
        ctx.lineTo(1.1, 1.1); ctx.fill();
      }
      return;
    }
    ctx.fillStyle = css(deep, .92);
    ctx.beginPath(); ctx.moveTo(-1.1, 1.1);
    for (let i = 0; i <= 24; i++) { const x = -1.1 + i * .092; ctx.lineTo(x, .6 + .07 * Math.sin(x * 3.1 + acc[0]) + .03 * Math.sin(x * 8)); }
    ctx.lineTo(1.1, 1.1); ctx.fill();
    for (let j = id === 'kelp' ? -3 : -4; j <= (id === 'kelp' ? 3 : 4); j++) {
      const x = j * (id === 'kelp' ? .29 : .2) + .05 * Math.sin(j * 5), h = .22 + .34 * Math.sin(j * 2.1 + 1) ** 2, foot = .64, near = j % 2 === 0;
      ctx.strokeStyle = near ? css(id === 'kelp' ? acc : lift(acc, .2), id === 'kelp' ? .55 : .7) : css(deep, .8); ctx.fillStyle = ctx.strokeStyle; ctx.lineWidth = near ? .045 : .06;
      ctx.beginPath(); ctx.moveTo(x, foot);
      if (id === 'kelp') {
        const sway = Math.sin(t * .8 + j) * .09, tall = h * 2.1;
        ctx.bezierCurveTo(x - .16, foot - tall * .35, x + .16, foot - tall * .7, x + sway, foot - tall);
        for (let n = 0; n < 5; n++) {
          const y = foot - tall * (.16 + n * .18), turn = n % 2 ? -1 : 1;
          ctx.moveTo(x, y); ctx.quadraticCurveTo(x + .09 * turn, y - .01, x + .12 * turn + sway * .3, y - .11);
        }
        ctx.stroke();
      } else if (id === 'abyss') {
        const y = foot - h * 1.15 + Math.sin(t * .7 + j) * .03;
        ctx.lineWidth = .025; ctx.quadraticCurveTo(x + .09, (foot + y) / 2, x, y); ctx.stroke();
        const glow = ctx.createRadialGradient(x, y, 0, x, y, .2);
        glow.addColorStop(0, css(lift(acc, .75), .95)); glow.addColorStop(.25, css(acc, .5)); glow.addColorStop(1, css(acc, 0));
        ctx.fillStyle = glow; ctx.fillRect(x - .2, y - .2, .4, .4);
      } else {
        ctx.lineTo(x, foot - h); ctx.moveTo(x, foot - h * .4); ctx.quadraticCurveTo(x - .1, foot - h * .5, x - .11, foot - h * .85);
        ctx.moveTo(x, foot - h * .55); ctx.quadraticCurveTo(x + .1, foot - h * .62, x + .11, foot - h);
        ctx.stroke();
      }
    }
  }

  destroy(): void { this.canvas.remove(); }
}

const trace = (loops: string) => loops.split('|').filter(Boolean).map((l) => 'M' + l + 'Z').join('');
const paths = new Map<string, { body: Path2D; top: Path2D }>();
/** A song's own animal, the same shape as in the Sounds list. */
function swimmer(id: string): { body: Path2D; top: Path2D } | undefined {
  const a = ANIMALS[id];
  if (a && !paths.has(id)) paths.set(id, { body: new Path2D(trace(a.body)), top: new Path2D(trace(a.top)) });
  return paths.get(id);
}
