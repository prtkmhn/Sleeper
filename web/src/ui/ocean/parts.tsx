// What the quiet pages of the ocean share (Time, Calm and the gear): the way of the sun that you pull with the thumb, words that
// change softly, and lines of large words to touch. Like everything here they lie on the water: no box, no ring.
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { useSession } from '../../state/session';
import type { OceanView } from '../../world/ocean/view';
import { restAt } from '../../world/ride/sky';
import { RideCtx, useRide, useStep, type Box } from '../ride/kit';
import { Bow } from './kit';
import './rest.css';

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const stillness = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** These pages open only in the ocean, so the ride they are given is one. */
export const useSea = () => useRide().ride as OceanView;
/** A phone on its side. */
export const onSide = (b: Box) => b.h < 480 && b.w > b.h;

// ---- the way of the sun ----
/** Half of an ellipse: its middle, its highest point, the two feet, all in pixels of the screen. */
export interface ArcPlace { x: number; top: number; foot: number; rx: number }
/** How big the sun of the picture is, in half-heights of the screen (world/ocean/index.ts). */
export const SUN_R = .058;
/** The way over the page. `aside`: on a phone on its side other words need the right half. */
export function arcIn(b: Box, aside = false): ArcPlace {
  const { w, h, u, y0, y1 } = b, r = SUN_R * h / 2, side = onSide(b);
  if (side) return { x: aside ? w * .30 : w * .5, rx: Math.min(w * (aside ? .20 : .29), 300 * u), top: r + 12, foot: y1 - 34 * u };
  const top = Math.max(y0 + 6 * u, h * .15) + r * .6;
  return { x: w / 2, rx: Math.min(w / 2 - r - 20 * u, 250 * u), top, foot: Math.max(top + 120 * u, Math.min(h * .475, y1 - 200 * u)) };
}
const longOf = (p: ArcPlace) => p.rx + p.foot - p.top;
/** Where the sun stands: `a` -1 at the left foot, 0 at the top, 1 at the right foot. It is measured across and down together, so a thumb
 *  that follows the way has the sun right under it, and one that only pulls down moves it just as well. */
export function pointAt(p: ArcPlace, a: number): [number, number] {
  const high = p.foot - p.top, r = Math.hypot(p.rx, high), t = Math.atan2(high, p.rx) + Math.asin(clamp((clamp(Math.abs(a)) * longOf(p) - high) / r, -1, 1));
  return [p.x + Math.sign(a) * p.rx * Math.sin(t), p.foot - high * Math.cos(t)];
}
/** So far along the way does this move of the thumb take it. On the way up, up is on; on the way down, down is. */
export const stepBy = (p: ArcPlace, a: number, dx: number, dy: number) => (dx + (a < 0 ? -dy : dy)) / longOf(p);
/** The place on the way that is nearest to a touch, and how far from it. `from`: where the way begins. */
export function nearest(p: ArcPlace, x: number, y: number, from = 0): [a: number, far: number] {
  let best = 0, far = 1e9;
  for (let i = 0; i <= 160; i++) { const a = from + (1 - from) * i / 160, [X, Y] = pointAt(p, a), d = Math.hypot(X - x, Y - y); if (d < far) { far = d; best = a; } }
  return [best, far];
}
const wayOf = (p: ArcPlace, from: number, to: number) => { const n = Math.max(2, Math.ceil(Math.abs(to - from) * 48)); return Array.from({ length: n + 1 }, (_, i) => `${i ? 'L' : 'M'}${pointAt(p, from + (to - from) * i / n).map((v) => v.toFixed(1)).join(' ')}`).join(''); };
/** The light of the sea while a page holds the sun: as the clock will have it, and never brighter than the sea was before. Who is on the way to sleep gets no day in the eyes. */
export const lightFor = (high: number, hour = new Date().getHours()) => Math.min(high, restAt(hour));

interface ArcProps {
  place: ArcPlace; /** Where the sun stands, -1..1. */ at: number; /** How bright the sea is with the sun there. */ light(a: number): number;
  /** Only the way down is to be had: the sun never goes left of the top. */ half?: boolean; /** It goes on in a round: over the right foot it comes up again on the left. */ round?: boolean;
  name: string; says: string; now: number; max: number;
  /** While the thumb moves it, and when it lets go. */ onPull(a: number): void; onDrop(a: number): void; onNudge(by: number): void;
  children?: ReactNode;
}
/** The real sun or moon of the sea, on a dotted way. You take it anywhere in the sky and pull. */
export function SunWay({ place: p, at, light, half, round, name, says, now, max, onPull, onDrop, onNudge, children }: ArcProps) {
  const ride = useSea(), bed = useBedtime(), id = useId(), pull = useRef<{ id: number; x: number; y: number; a: number; moved: boolean }>(), here = useRef<number>(), calm = useMemo(stillness, []);
  const knob = useRef<HTMLDivElement>(null), hole = useRef<SVGCircleElement>(null), ahead = useRef<SVGPathElement>(null), lit = useRef(light); lit.current = light;
  const put = useCallback((a: number) => {
    here.current = a; const [x, y] = pointAt(p, a);
    ride.hold?.(bed ? null : { x: 2 * x / innerWidth - 1, y: 1 - 2 * y / innerHeight, light: lit.current(a) });
    if (knob.current) knob.current.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    hole.current?.setAttribute('cx', x.toFixed(1)); hole.current?.setAttribute('cy', y.toFixed(1)); ahead.current?.setAttribute('d', wayOf(p, 1, a));
  }, [p, ride, bed]);
  // It glides to where it belongs. Under a thumb it is there at once.
  useEffect(() => {
    const from = here.current; if (from === undefined || pull.current || calm || Math.abs(from - at) < .002) { put(at); return; }
    let raf = 0, last = performance.now();
    const run = (t: number) => { const a = here.current!, k = 1 - Math.exp(-Math.min(.1, (t - last) / 1000) * 8); last = t; if (Math.abs(at - a) < .002) { put(at); return; } put(a + (at - a) * k); raf = requestAnimationFrame(run); };
    raf = requestAnimationFrame(run); return () => cancelAnimationFrame(raf);
  }, [at, put, calm]);
  useEffect(() => () => ride.hold?.(null), [ride]);
  const tidy = (a: number) => round ? ((a + 1) % 2 + 2) % 2 - 1 : clamp(a, half ? 0 : -1, 1);
  const end = (e: PointerEvent) => {
    const f = pull.current; if (f?.id !== e.pointerId) return; pull.current = undefined;
    if (f.moved) { onDrop(tidy(f.a)); return; }
    if (e.type !== 'pointerup') return;
    const [a, far] = nearest(p, e.clientX, e.clientY, half ? 0 : -1); if (far < 44) onDrop(a);
  };
  return <div className="sun-way" onPointerDown={(e) => { if (e.button !== 0 || pull.current) return; pull.current = { id: e.pointerId, x: e.clientX, y: e.clientY, a: here.current ?? at, moved: false }; }}
    onPointerMove={(e) => {
      const f = pull.current; if (f?.id !== e.pointerId) return; const dx = e.clientX - f.x, dy = e.clientY - f.y;
      if (!f.moved) { if (Math.hypot(dx, dy) < 5) return; f.moved = true; e.currentTarget.setPointerCapture(e.pointerId); navigator.vibrate?.(5); }
      f.x = e.clientX; f.y = e.clientY; f.a += stepBy(p, tidy(f.a), dx, dy); if (!round) f.a = clamp(f.a, half ? -.12 : -1.12, 1.12);
      const a = tidy(f.a); put(a); onPull(a);
    }} onPointerUp={end} onPointerCancel={end}>
    <svg className="way" aria-hidden="true"><defs><radialGradient id={id + 'g'}><stop offset=".62" /><stop offset="1" stopColor="#fff" /></radialGradient><mask id={id + 'm'} maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%"><rect width="100%" height="100%" fill="#fff" /><circle ref={hole} r={SUN_R * innerHeight / 2 + 16} fill={`url(#${id}g)`} /></mask></defs>
      <g mask={`url(#${id}m)`}><path className="way-all" d={wayOf(p, 1, -1)} /><path ref={ahead} className="way-on" /></g></svg>
    {children}
    <div ref={knob} className="way-sun" role="slider" tabIndex={0} aria-label={name} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={max} aria-valuenow={now} aria-valuetext={says}
      onKeyDown={(e: KeyboardEvent) => { const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 4, PageDown: -4, Home: -99, End: 99 }[e.key]; if (by) { e.preventDefault(); e.stopPropagation(); onNudge(by); } }} />
  </div>;
}

/** One step inside a page. The arrow at the top and Escape lead one step back, not out of the page. */
export function Step({ back, children }: { back(): void; children: ReactNode }) {
  const ctx = useRide(); useStep(true, back);
  return <RideCtx.Provider value={useMemo(() => ({ ...ctx, back }), [ctx, back])}>{children}</RideCtx.Provider>;
}
/** The music fades because its time is up. Then no page holds the sun any more: the sea goes to sleep behind it, and when it is quiet the page is gone too. */
export function useBedtime(): boolean {
  const { close } = useRide(), { endingAt, playing } = useSession(), fades = useRef(false);
  useEffect(() => { if (endingAt) fades.current = true; else if (playing) fades.current = false; else if (fades.current) close(); }, [endingAt, playing, close]);
  return !!endingAt;
}
/** So many pixels at the bottom lie under the keyboard of the phone. */
export function useKeys(): number {
  const [n, set] = useState(0);
  useEffect(() => { const v = window.visualViewport; if (!v) return; const look = () => set(v.scale > 1.05 ? 0 : Math.max(0, Math.round(innerHeight - v.height - v.offsetTop))); v.addEventListener('resize', look); v.addEventListener('scroll', look); return () => { v.removeEventListener('resize', look); v.removeEventListener('scroll', look); }; }, []);
  return n;
}
/** How soft the sea is behind this part of a page, 0..1. The page itself says it in pages.ts. */
export function useVeil(soft: number) {
  const ride = useSea(); useEffect(() => { ride.veil?.(soft); }, [ride, soft]);
}

// ---- words ----
/** Words that change softly: the old ones go while the new ones come. `now`: under a thumb they change at once. */
export function Soft({ children, now: at }: { children: string; now?: boolean }) {
  const w = useRef({ now: children, was: '', n: 0 }); if (w.current.now !== children) w.current = { now: children, was: w.current.now, n: w.current.n + 1 };
  const { now, was, n } = w.current;
  if (at) { w.current.was = ''; return <span className="softly"><span>{now}</span></span>; }
  return <span className="softly">{was && <span key={n - 1} className="goes" aria-hidden="true">{was}</span>}<span key={n} className={n ? 'comes' : undefined}>{now}</span></span>;
}
/** A list that you move with the thumb. Each line of it is one large word and what it means. */
export const Lines = ({ children, name, plain }: { children: ReactNode; name?: string; /** Short lines that never break. */ plain?: boolean }) => <div className={plain ? 'say-lines gear-lines' : 'say-lines'} role={name && 'group'} aria-label={name}>{children}</div>;
export const Line = ({ children, small, value, on, onClick, name }: { children: ReactNode; small?: ReactNode; /** At the right: what it is set to. */ value?: ReactNode; on?: boolean; onClick(): void; name?: string }) =>
  <button type="button" className="say-line" data-on={on || undefined} aria-current={on || undefined} aria-label={name} onClick={onClick}><b>{children}</b>{value && <i>{value}</i>}{small && <small>{small}</small>}</button>;
/** On or off, in words. */
export const OnOff = ({ children, small, on, onChange, disabled, always }: { children: ReactNode; small?: ReactNode; on: boolean; onChange?(on: boolean): void; /** This device cannot. */ disabled?: boolean; /** Never off. */ always?: boolean }) =>
  <label className="say-line" data-off={disabled || undefined}><b>{children}</b><i data-on={on || undefined}><input type="checkbox" role="switch" checked={on} disabled={disabled || always} onChange={(e) => onChange?.(e.target.checked)} /><span aria-hidden="true">{disabled && !on ? '–' : on ? 'On' : 'Off'}</span></i>{small && <small>{small}</small>}</label>;
/** A few small words, one of them chosen. */
export function Pick<T extends string | number | boolean>({ name, now, list, onPick, show }: { name: string; now: T | undefined; list: readonly (readonly [T, string, string?])[]; onPick(v: T): void; /** Its name stands before it. */ show?: boolean }) {
  return <div className="pick" role="group" aria-label={name}>{show && <span aria-hidden="true">{name}</span>}{list.map(([v, word, long]) => <button key={String(v)} type="button" aria-pressed={v === now} aria-label={long} onClick={() => onPick(v)}>{word}</button>)}</div>;
}
/** The bow of the kit with steps of its own for the arrow keys. */
export const StepBow = ({ onNudge, ...bow }: { onNudge(by: number): void } & Parameters<typeof Bow>[0]) =>
  <span onKeyDownCapture={(e) => { const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 2, PageDown: -2, Home: -99, End: 99 }[e.key]; if (by) { e.preventDefault(); e.stopPropagation(); onNudge(by); } }}><Bow {...bow} /></span>;
/** The one thing to do here. */
export const Main = ({ children, onClick, name }: { children: ReactNode; onClick(): void; name?: string }) => <button type="button" className="main-word" aria-label={name} onClick={onClick}>{children}</button>;
export const Note = ({ children }: { children: ReactNode }) => <p className="quiet-note">{children}</p>;
/** The words under the sun, or beside it on a phone on its side. */
export const Below = ({ box, place, aside, children }: { box: Box; place: ArcPlace; aside?: boolean; children: ReactNode }) =>
  <div className="below" style={(onSide(box) && aside ? { left: box.w * .54, right: 16, top: 16, bottom: box.h - box.y1, justifyContent: 'center' } : { top: place.foot - 6 * box.u, bottom: box.h - box.y1 }) as CSSProperties}>{children}</div>;
