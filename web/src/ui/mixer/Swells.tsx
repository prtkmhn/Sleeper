import { useEffect, useRef, type ReactNode } from 'react';
import { PARTS } from '../../core/voices';
import type { Part } from '../../core/types';
import { player } from '../../audio/player';
import { everyFrame } from '../../world/pace';
import { ANIMALS, OUTLINE } from '../water/animals';
import { Swimmer } from '../water/Swimmer';

export interface Fader {
  id: string; name: string;
  /** An animal's species, or a drawing. */
  icon: ReactNode | string;
  value: number;
  /** Where the fader ends, and where it rests when nobody touches it. */
  max: number; rest: number;
  /** The part whose notes lift this swell; 'all' follows the whole sound. */
  hears?: Part | 'all';
  /** Let go after a drag. */
  done?(): void;
  set(v: number): void;
}

const H = 196, TOP = 46, FLOOR = H - 26, TALL = FLOOR - TOP;
const ease = (k: number) => k * k * (3 - 2 * k);
const still = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

/**
 * The mix as one stretch of sea. Every sound floats on its own swell: lift it and it comes forward, push it to the
 * bottom and it sleeps. The notes you hear run through the swell of whoever plays them.
 */
export function Swells({ faders, selected, onSelect, light }: {
  faders: Fader[]; selected: string; onSelect(id: string): void; light: string;
}) {
  const root = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const now = useRef(faders), at = useRef(new Map<string, { k: number; push: number; hits: number }>());
  now.current = faders;
  const ids = faders.map((f) => f.id).join();
  useEffect(() => {
    const box = root.current!, el = canvas.current!, g = el.getContext('2d')!;
    let W = 0, dpr = 1, centres: number[] = [], floats: HTMLElement[] = [], last = performance.now();
    const measure = () => {
      const seats = Array.from(box.querySelectorAll<HTMLElement>('.swell'));
      W = box.scrollWidth; dpr = Math.min(2, devicePixelRatio || 1);
      el.width = Math.round(W * dpr); el.height = Math.round(H * dpr); el.style.width = W + 'px';
      centres = seats.map((s) => s.offsetLeft + s.offsetWidth / 2);
      floats = seats.map((s) => s.querySelector<HTMLElement>('.floats')!);
    };
    el.style.width = '0px'; measure();
    const draw = (ms: number) => {
      const t = ms / 1000, clock = performance.now(), dt = Math.min(.1, (clock - last) / 1000); last = clock;
      const list = now.current, hits = player.telemetry.hits;
      const tops = list.map((f) => {
        const goal = f.value / f.max;
        let s = at.current.get(f.id);
        if (!s) at.current.set(f.id, s = { k: .5 * goal, push: 0, hits: -1 });
        s.k += (goal - s.k) * (1 - Math.exp(-dt * 16));
        s.push *= Math.exp(-dt * 2.6);
        if (f.hears === 'all') s.push += (Math.min(1, player.telemetry.level * 3) - s.push) * (1 - Math.exp(-dt * 8));
        else if (f.hears) {
          const n = hits[PARTS.indexOf(f.hears)] ?? 0;
          if (s.hits >= 0 && n > s.hits) s.push = 1;
          s.hits = n;
        }
        return s;
      });
      const moves = still.matches ? 0 : 1;
      const surface = (x: number) => {
        let i = 0;
        while (i < centres.length - 1 && x > centres[i + 1]) i++;
        const a = tops[i], b = tops[Math.min(i + 1, tops.length - 1)], span = (centres[i + 1] ?? centres[i] + 1) - centres[i];
        const q = ease(Math.max(0, Math.min(1, (x - centres[i]) / span))), k = a.k + (b.k - a.k) * q, push = a.push * (1 - q) + b.push * q;
        return FLOOR - k * TALL - moves * Math.min(1, k * 4) * (1.6 * Math.sin(x * .045 + t * 1.1) + (.8 + 5 * push) * Math.sin(x * .16 - t * 5.2));
      };
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      const pts: [number, number][] = [];
      for (let x = 0; x <= W; x += 4) pts.push([x, surface(x)]);
      const line = () => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); };
      const body = g.createLinearGradient(0, TOP - 10, 0, H);
      body.addColorStop(0, light + 'b8'); body.addColorStop(.5, light + '52'); body.addColorStop(1, light + '00');
      line(); g.lineTo(W, H); g.lineTo(0, H); g.closePath(); g.fillStyle = body; g.fill();
      // As it was written: a row of small lights to come back to.
      list.forEach((f, i) => {
        if (!f.rest) return;
        const y = FLOOR - f.rest / f.max * TALL;
        g.fillStyle = '#ffe6b0'; g.globalAlpha = .5;
        for (const d of [-16, 16]) { g.beginPath(); g.arc(centres[i] + d, y, 1.3, 0, 7); g.fill(); }
      });
      g.globalAlpha = 1;
      line(); g.strokeStyle = '#eaf6f2'; g.lineWidth = 2; g.lineJoin = 'round'; g.shadowColor = light; g.shadowBlur = 8 * dpr; g.stroke(); g.shadowBlur = 0;
      floats.forEach((f, i) => {
        if (!f) return;
        const x = centres[i], y = surface(x), lean = Math.atan2(surface(x + 9) - surface(x - 9), 18) * .8;
        f.style.transform = `translate(-50%,${(y - 38).toFixed(2)}px) rotate(${lean.toFixed(3)}rad)`;
      });
    };
    draw(performance.now());
    everyFrame.add(draw);
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    return () => { everyFrame.delete(draw); watch.disconnect(); };
  }, [ids, light]);
  return <div ref={root} className="swells" role="group" aria-label="Faders">
    <canvas ref={canvas} aria-hidden="true" />
    {faders.map((f) => <Swell key={f.id} f={f} on={f.id === selected} onSelect={() => onSelect(f.id)} />)}
  </div>;
}

function Swell({ f, on, onSelect }: { f: Fader; on: boolean; onSelect(): void }) {
  const drag = useRef<{ y: number; from: number; moved: boolean; click: boolean }>();
  const set = (v: number) => {
    v = Math.max(0, Math.min(f.max, v));
    // It settles into the place it was written for.
    if (f.rest && Math.abs(v - f.rest) < .045 * f.max / 2) v = f.rest;
    v = +v.toFixed(2);
    if (v === f.value) return;
    if (v === f.rest || !v) navigator.vibrate?.(4);
    f.set(v);
  };
  const animal = typeof f.icon === 'string' ? OUTLINE[f.icon] : undefined, asleep = !f.value, percent = Math.round(f.value / (f.rest || 1) * 100) + '%';
  return <div className="swell" data-on={on || undefined} data-asleep={asleep || undefined}
    onPointerDown={(e) => {
      if (!e.isPrimary || e.button) return;
      drag.current = { y: e.clientY, from: f.value, moved: false, click: true };
      e.currentTarget.setPointerCapture(e.pointerId);
    }}
    onPointerMove={(e) => {
      const d = drag.current;
      if (!d) return;
      if (!d.moved && Math.abs(e.clientY - d.y) > 5) { d.moved = true; d.y = e.clientY; onSelect(); }
      if (d.moved) set(d.from + (d.y - e.clientY) / TALL * f.max);
    }}
    onPointerUp={() => { if (drag.current?.moved) { if (f.value) f.done?.(); } else if (drag.current) onSelect(); drag.current = undefined; }}
    onPointerCancel={() => { drag.current = undefined; }}>
    <input type="range" min={0} max={f.max} step={.05} value={f.value} aria-label={f.name} aria-valuetext={percent} aria-orientation="vertical"
      onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) onSelect(); }} onChange={(e) => set(+e.target.value)} />
    <span className="floats" aria-hidden="true">{animal && ANIMALS[animal]
      ? <Swimmer id={animal} size={46} moving={!asleep} body={on ? '#ffd684' : '#a9d6dc'} back={on ? '#fff8e2' : '#f3fdfa'} /> : f.icon}</span>
    <span className="swell-name" aria-hidden="true">{f.name.replace(/(\w{4,})(fish|phore)$/, '$1\u00ad$2')}<b>{asleep ? 'off' : percent}</b></span>
  </div>;
}
