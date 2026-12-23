import { useLayoutEffect, useRef } from 'react';
import { followers, push, want } from './tide';

const STOPS = [0, 5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240], LAST = STOPS.length - 1;
/** How far up its path the moon is for this many minutes: every stop is one equal step. */
const heightOf = (m: number): number => {
  const i = Math.max(1, STOPS.findIndex((s) => s >= Math.min(240, m)));
  return (i - 1 + (Math.min(240, m) - STOPS[i - 1]) / (STOPS[i] - STOPS[i - 1])) / LAST;
};
const minutesAt = (t: number): number => {
  const f = Math.max(0, Math.min(1, t)) * LAST, i = Math.min(LAST - 1, Math.floor(f)), k = f - i;
  // The path holds the moon a little at every stop.
  if (k < .26) return STOPS[i];
  if (k > .74) return STOPS[i + 1];
  return Math.round((STOPS[i] + (STOPS[i + 1] - STOPS[i]) * (k - .26) / .48) / 5) * 5;
};
const MARKS: Record<number, string> = { 15: '15 min', 30: '30 min', 60: '1 hour', 120: '2 hours', 240: '4 hours' };

/** Lift the moon out of the water: the higher, the longer the music plays. It goes down again as time passes. */
export function MoonSky({ minutes, text, page, onChange }: { minutes: number; text: string; page: string | null; onChange(m: number): void }) {
  const sky = useRef<HTMLDivElement>(null), moon = useRef<HTMLDivElement>(null), dots = useRef<HTMLDivElement>(null);
  const grab = useRef<{ x: number; y: number; from: number; moved: boolean }>();
  const goal = useRef(0), at = useRef<number | null>(null), speed = useRef(0), live = useRef(minutes);
  const away = useRef(page);   // on the inner pages the sky is only a sky
  live.current = minutes; away.current = page;
  if (!grab.current) goal.current = heightOf(minutes);

  const path = (t: number, W: number, H: number): [number, number] => {
    const left = Math.max(46, W / 2 - 250), right = Math.min(W - 58, W / 2 + 250), roof = Math.max(96, H * .3);
    const up = Math.sin(Math.min(1, t) * Math.PI / 2) ** .92;
    return [left + (right - left) * t, H + 8 - (H + 8 - roof) * up];
  };
  useLayoutEffect(() => {
    let last = performance.now();
    const draw = () => {
      const now = performance.now(), dt = Math.min(.05, (now - last) / 1000); last = now;
      const W = innerWidth, H = sky.current!.offsetHeight;
      at.current ??= Math.max(0, goal.current - .12);
      for (let left = dt; left > 0; left -= 1 / 120) {
        speed.current += ((goal.current - at.current) * 150 - speed.current * 20) / 120;
        at.current += speed.current / 120;
      }
      const [x, y] = path(at.current, W, H);
      moon.current!.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)`;
      want.lamp = !away.current ? x : away.current === 'alarm' ? W * .78 : null;
      sky.current!.style.opacity = String(Math.max(0, Math.min(1, (H - 200) / 60)));
      Array.from(dots.current!.children).forEach((d, i) => {
        const el = d as HTMLElement, t = (i + 1) / LAST, [px, py] = path(t, W, H);
        el.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`;
        el.classList.toggle('lit', t <= at.current! + .01);
      });
    };
    draw();
    followers.add(draw);
    return () => { followers.delete(draw); want.lamp = null; };
  }, []);

  const lift = (t: number) => {
    goal.current = Math.max(0, Math.min(1, t));
    const m = minutesAt(goal.current);
    if (m !== live.current) { live.current = m; onChange(m); navigator.vibrate?.(4); }
  };
  const drop = (e: React.PointerEvent) => {
    const g = grab.current;
    grab.current = undefined;
    if (!g) return;
    if (!g.moved) {
      // A tap sends the moon to the nearest place on its path.
      const W = innerWidth, H = sky.current!.offsetHeight;
      let best = 0, near = 1e9;
      for (let i = 0; i <= LAST; i++) {
        const [x, y] = path(i / LAST, W, H), d = Math.hypot(x - e.clientX, Math.min(y, H) - e.clientY);
        if (d < near) { near = d; best = i; }
      }
      lift(best / LAST);
    }
    goal.current = heightOf(live.current);
    push(want.lamp ?? 40, 120, 40);
  };
  return <div ref={sky} className="sky" data-page={page ?? undefined}
    onPointerDown={(e) => { if (page) return; e.currentTarget.setPointerCapture(e.pointerId); grab.current = { x: e.clientX, y: e.clientY, from: goal.current, moved: false }; }}
    onPointerMove={(e) => {
      const g = grab.current;
      if (!g) return;
      const dx = e.clientX - g.x, dy = e.clientY - g.y;
      g.moved ||= Math.hypot(dx, dy) > 7;
      if (!g.moved) return;
      const H = sky.current!.offsetHeight, [x0, y0] = path(0, innerWidth, H), [x1, y1] = path(1, innerWidth, H);
      lift(g.from + 1.45 * (dx * (x1 - x0) + dy * (y1 - y0)) / ((x1 - x0) ** 2 + (y1 - y0) ** 2));
    }}
    onPointerUp={drop} onPointerCancel={() => { grab.current = undefined; goal.current = heightOf(live.current); }}>
    <input type="range" min={0} max={240} disabled={!!page} step={5} value={Math.min(240, Math.round(minutes))} aria-label="Timer, minutes" aria-valuetext={text}
      onChange={(e) => onChange(+e.target.value)} />
    <div ref={dots} className="moon-path" aria-hidden="true">{STOPS.slice(1).map((m) => <i key={m}>{MARKS[m] && <em>{MARKS[m]}</em>}</i>)}</div>
    <div ref={moon} className="full-moon" aria-hidden="true"><svg viewBox="-60 -60 120 120">
      <defs>
        <radialGradient id="moon-halo"><stop offset=".36" stopColor="#fff2cf" stopOpacity=".5" /><stop offset=".62" stopColor="#ffe9b8" stopOpacity=".13" /><stop offset="1" stopColor="#ffe9b8" stopOpacity="0" /></radialGradient>
        <radialGradient id="moon-face" cx=".38" cy=".34" r=".78"><stop offset="0" stopColor="#fffdf2" /><stop offset=".62" stopColor="#f6e8c4" /><stop offset="1" stopColor="#cdb68a" /></radialGradient>
        <radialGradient id="moon-sea"><stop offset="0" stopColor="#b59f78" stopOpacity=".55" /><stop offset=".7" stopColor="#b59f78" stopOpacity=".3" /><stop offset="1" stopColor="#b59f78" stopOpacity="0" /></radialGradient>
      </defs>
      <circle r="60" fill="url(#moon-halo)" /><circle r="25" fill="url(#moon-face)" />
      <g fill="url(#moon-sea)"><ellipse cx="-7" cy="-8" rx="9" ry="7.5" /><ellipse cx="6" cy="-10" rx="6.5" ry="6" /><ellipse cx="-10" cy="4" rx="7" ry="9" /><ellipse cx="10" cy="1" rx="6" ry="5" /><ellipse cx="2" cy="13" rx="6" ry="4" /></g>
    </svg></div>
  </div>;
}
