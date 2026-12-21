// The ocean map: pinch out of the water you're in and it shrinks into one glowing island among the others,
// each world floating at its own depth in its own colour. Pinch into an island, or tap it, to dive there.
// Drawn on a 2D canvas over the 3D water, so it costs nothing while hidden.

export interface MapIsland {
  id: string; name: string; feel: string; sounds?: string[];
  /** Where it floats on the map, 0..1 across and 0 (surface) .. 1 (deepest) down. */
  x: number; y: number;
  deep: string; mid: string; top: string; accent: string;
}

/** The four worlds on the map, from the bright surface down to the dark. */
export const MAP_LAYOUT: Record<string, { x: number; y: number }> = {
  coral: { x: .64, y: .195 },
  lagoon: { x: .36, y: .425 },
  kelp: { x: .64, y: .655 },
  abyss: { x: .36, y: .885 },
};

type RGB = [number, number, number];
const rgb = (h: string): RGB => { const n = parseInt(h.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const lift = (c: RGB, k: number): RGB => [c[0] + (255 - c[0]) * k, c[1] + (255 - c[1]) * k, c[2] + (255 - c[2]) * k];
const ease = (t: number) => t * t * (3 - 2 * t);

interface Mote { x: number; y: number; s: number; v: number; ph: number }

export class OceanMap {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private islands: MapIsland[] = [];
  private shapes = new Map<string, number[]>();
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
    for (const isl of list) if (!this.shapes.has(isl.id)) this.shapes.set(isl.id, outline(isl.id));
  }

  /** The island under a screen point (-1..1, y up), or '' for open water. */
  hit(nx: number, ny: number): string {
    const W = this.canvas.clientWidth || 1, H = this.canvas.clientHeight || 1;
    const px = (nx + 1) / 2 * W, py = (1 - ny) / 2 * H;
    let best = '', bd = 1e9;
    for (const isl of this.islands) {
      const p = this.place(isl, W, H);
      const d = Math.hypot(px - p.x, py - p.y) / p.r;
      const label = Math.abs(px - p.x) < 100 && py > p.y + p.r && py < p.y + p.r * 1.45 + 38;
      if ((d < 1.55 || label) && d < bd) { bd = d; best = isl.id; }
    }
    return best;
  }

  highlight(id: string): void { this.hover = id; }

  /** Where an island sits, and how big, at full zoom-out. */
  private place(isl: MapIsland, W: number, H: number): { x: number; y: number; r: number } {
    if (W > H) return { x: W * (.125 + .25 * this.islands.indexOf(isl)), y: H * .42, r: Math.min(W*.064,H*.13) };
    const r = Math.min(W * 0.091, H * 0.042, 62);
    const x = W / 2 + (isl.x - 0.5) * Math.min(W * 0.82, H * 0.95);
    // Leave the stage heading and transport controls clear at both ends.
    const margin = Math.min(89, H*.105);
    return { x, y: margin + isl.y * Math.max(140, H - margin - 163), r };
  }

  draw(dt: number, beat: number): void {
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

    // a thread of light joining the worlds from top to bottom, the way you sink through moods
    const order = [...this.islands].sort((a, b) => a.y - b.y);
    ctx.save();
    ctx.setLineDash([2, 7]);
    ctx.strokeStyle = 'rgba(200,235,255,0.22)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    order.forEach((isl, i) => { const p = this.place(isl, W, H); if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.stroke(); ctx.restore();

    for (const isl of this.islands) this.drawIsland(ctx, isl, W, H, beat, k);
    ctx.restore();

  }

  private drawIsland(ctx: CanvasRenderingContext2D, isl: MapIsland, W: number, H: number, beat: number, k: number): void {
    const p = this.place(isl, W, H), r = p.r;
    const t = this.t, bob = Math.sin(t * 0.5 + isl.x * 9) * r * 0.05;
    const cx = p.x, cy = p.y + bob;
    const acc = rgb(isl.accent), mid = rgb(isl.mid), top = rgb(isl.top), deep = rgb(isl.deep);
    const on = isl.id === this.current, hover = isl.id === this.hover;
    // its own water: a soft sphere of colour, glowing with the beat when it's playing
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * (2.1 + (on ? 0.25 * beat : 0)));
    halo.addColorStop(0, css(acc, 0.32)); halo.addColorStop(0.45, css(mid, 0.22)); halo.addColorStop(1, css(mid, 0));
    ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(cx, cy, r * 2.3, 0, 6.283); ctx.fill();
    ctx.restore();
    // the island: a floating rock, lit from above, with hanging spires
    const pts = this.shapes.get(isl.id)!;
    const body = ctx.createLinearGradient(0, cy - r * 0.5, 0, cy + r * 1.1);
    body.addColorStop(0, css(lift(top, 0.25))); body.addColorStop(0.3, css(mid)); body.addColorStop(1, css(deep));
    ctx.fillStyle = body;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      const x = cx + pts[i] * r, y = cy + pts[i + 1] * r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
    ctx.save();
    ctx.clip();
    for (let i = 0; i < pts.length; i += 2) {
      const x = cx + pts[i] * r, y = cy + pts[i + 1] * r;
      ctx.beginPath();
      ctx.moveTo(cx + r * 0.28, cy - r * 0.4);
      ctx.lineTo(x, y);
      ctx.lineTo(cx + pts[(i + 2) % pts.length] * r, cy + pts[(i + 3) % pts.length] * r);
      ctx.fillStyle = css(i % 4 ? deep : top, 0.08 + 0.12 * Math.sin(i) ** 2);
      ctx.fill();
    }
    ctx.restore();
    // Silhouettes on the shelf echo the destination below.
    ctx.save();
    ctx.translate(cx, cy - r * 0.31);
    ctx.scale(r, r);
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.048;
    if (isl.id === 'coral') {
      const glow = ctx.createRadialGradient(0,-.32,.05,0,-.32,.73);
      glow.addColorStop(0,'rgba(255,218,124,.82)');
      glow.addColorStop(1,'rgba(255,173,71,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(-.8,-1.06,1.6,1.2);
      ctx.fillStyle = '#ffe2a1';
      ctx.beginPath(); ctx.arc(0,-.29,.26,Math.PI,2*Math.PI); ctx.fill();
    }
    for (let j = -3; j <= 3; j++) {
      const x = j * 0.19, h = 0.24 + 0.32 * Math.sin(j * 2.1 + 1) ** 2;
      ctx.strokeStyle = css(lift(acc, 0.56), 0.94);
      ctx.fillStyle = css(lift(acc, 0.28), 0.9);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      if (isl.id === 'kelp') {
        const sway = Math.sin(t + j) * 0.1;
        ctx.bezierCurveTo(x - 0.18, -h * 0.4, x + 0.18, -h, x + sway, -h * 1.6);
        for (let k=0;k<4;k++) {
          const y = -h*(.3+k*.29), turn = k%2 ? -1 : 1;
          ctx.moveTo(x,y);
          ctx.quadraticCurveTo(x+.09*turn,y-.012,x+.105*turn+sway*.24,y-.117);
        }
      } else if (isl.id === 'lagoon') {
        ctx.lineTo(x, -h); ctx.moveTo(x, -h * 0.42); ctx.lineTo(x - 0.1, -h * 0.78);
        ctx.moveTo(x, -h * 0.6); ctx.lineTo(x + 0.11, -h * 0.9);
      } else if (isl.id === 'coral') {
                const y = -.12+.03*Math.sin(t*1.9+j);
        ctx.moveTo(x-.095,y); ctx.quadraticCurveTo(x,y-.16,x+.095,y);
      } else if (isl.id === 'abyss') {
        // A cluster of lanterns instead of the ice cave's sharp crown.
        const y = -h + Math.sin(t + j) * 0.05;
        ctx.quadraticCurveTo(x + 0.09, y * 0.6, x, y);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, 0.065, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.lineTo(x + 0.07, -h); ctx.lineTo(x + 0.14, 0); ctx.fill();
      }
      ctx.stroke();
    }
    ctx.restore();
    // a bright rim of life on top in the world's accent colour
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 9; i++) {
      const a = -0.85 + i * 0.21, x = cx + Math.cos(a - 1.5708) * r * 0.75 * Math.sin(a + 1.5708) * 1.15, y = cy - r * 0.33 - Math.abs(Math.sin(i * 1.7)) * r * 0.08;
      const s = r * (0.028 + 0.018 * Math.sin(t * 1.3 + i));
      const g = ctx.createRadialGradient(x, y, 0, x, y, s * 3);
      g.addColorStop(0, css(lift(acc, 0.4), 0.9)); g.addColorStop(1, css(acc, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, s * 3, 0, 6.283); ctx.fill();
    }
    // a little school circling it
    for (let i = 0; i < 7; i++) {
      const a = t * 0.35 + i * 0.22 + isl.y * 5, rx = r * 1.35, ry = r * 0.38;
      const x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry - r * 0.05;
      ctx.fillStyle = css(lift(acc, 0.6), 0.7 * (0.5 + 0.5 * Math.sin(a)));
      ctx.beginPath(); ctx.ellipse(x, y, r * 0.05, r * 0.018, Math.cos(a) > 0 ? 0.2 : -0.2, 0, 6.283); ctx.fill();
    }
    ctx.restore();
    // you are here
    if (on || hover) {
      ctx.strokeStyle = on ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1.05;
      ctx.beginPath(); ctx.arc(cx, cy, r * (1.42 + 0.05 * Math.sin(t * 2)), 2.42, 7.0); ctx.stroke();
    }
    // its name
    ctx.globalAlpha = Math.max(0, (k - 0.5) / 0.5);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.font = `300 ${Math.max(13, Math.round(r * 0.3 + 6))}px Inter, system-ui, sans-serif`;
    ctx.fillText(isl.name, cx, cy + r * 1.45);
    ctx.fillStyle = css(lift(acc, 0.6), 1);
    const sounds = isl.sounds ?? [isl.feel];
    ctx.font = '500 13px system-ui, sans-serif';
    for (let i = 0; i < sounds.length; i += 2) {
      ctx.fillText(sounds.slice(i, i + 2).join(' · '), cx, cy + r * 1.45 + 17 + i * 8, Math.min(210, W * (W > H ? .23 : .68)));
    }
    ctx.globalAlpha = 1;
  }

  destroy(): void { this.canvas.remove(); }
}

/** A floating island's outline, in island radii: a flat-topped rock with ragged spires hanging below. */
function outline(id: string): number[] {
  let seed = 0;
  for (const ch of id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const pts: number[] = [];
  const n = 40;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a), y = Math.sin(a);
    let rad = 0.9 + rnd() * 0.12;
    let yy = y * 0.42;
    if (y > 0) yy = y * (0.55 + (i % 3 === 0 ? rnd() * 0.9 : rnd() * 0.25)) * (1 - Math.abs(x) * 0.35);  // spires underneath
    else yy = Math.max(yy, -0.32) - rnd() * 0.04;                                                         // a flat top
    pts.push(x * rad, yy * rad);
  }
  return pts;
}
