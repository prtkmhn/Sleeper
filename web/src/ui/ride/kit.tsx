// What every page on the ride is made of: one line, rings, and three buttons that never move.
// The line says how much. A ring says where to. Left is the way back, the middle is the main thing, right is one more.
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as KeyEvent, type MutableRefObject, type PointerEvent as PointEvent, type ReactNode } from 'react';
import type { World } from '../../world';
import type { RideView } from '../../world/ride';
import type { RealmId } from '../../world/ride/realm';
import { toggle, useSession } from '../../state/session';
import type { OceanPageId } from '../ocean/kit';
import type { ToolId } from '../Tools';
import { Glyph, type GlyphName } from './glyphs';
import { colorsOf, grip, hoop, line, rows, wave, type Look, type Pt, type Ring } from './strand';
import './kit.css';

export type RidePageId = 'menu' | 'places' | 'songs' | 'all' | 'mix' | 'ready' | 'nature' | 'timer' | 'alarm' | 'breathe' | 'letgo' | 'guided' | 'focus' | 'mood' | 'body' | 'more' | 'settings' | 'help';
export type PageId = RidePageId | OceanPageId;
/** The pages with everything on them, from before. They open on top and lead back here. */
export type FullPage = 'library' | 'describe' | 'favorites' | 'energy' | 'listen' | 'mix' | 'noise' | 'timer' | 'sensors' | 'settings' | 'music' | 'feel' | 'output' | { session: string };
export interface From { x: number; y: number }
export interface RideApi {
  kind: RealmId; world: World & { ride: RideView }; ride: RideView;
  /** The song that is on, its key among the favorites, and whether it is one. */
  title: string; favorite: boolean; onFavorite(): void;
  /** Swims through a ring to a page. `from`: where the ring is. */
  go(page: PageId, from?: From): void; back(): void; close(): void;
  sheet(page: FullPage): void; tool(id: ToolId): void;
  /** Plays a song and flies to its place. */
  song(id: string): void; step(dir: 1 | -1): void;
  /** A few words that come and go. */
  say(text: string): void;
}
export const RideCtx = createContext<RideApi>(null as unknown as RideApi);
export const useRide = () => useContext(RideCtx);

/** The room for a page in CSS pixels. `u`: one pixel of the drawing (390 wide) on this screen. */
export interface Box { w: number; h: number; u: number; x0: number; x1: number; y0: number; y1: number }
const unit = (w: number, h: number) => Math.min(1.3, Math.max(.78, Math.min(w / 390, h / 760)));
export const guess = (): Box => {
  const w = typeof innerWidth === 'number' && innerWidth || 390, h = typeof innerHeight === 'number' && innerHeight || 844, side = h < 480 && w > h;
  const u = side ? Math.min(1, Math.max(.78, h / 400)) : unit(w, h);
  return { w, h, u, x0: 0, x1: side ? w - 124 * u : w, y0: (side ? 74 : 132) * u, y1: h - (side ? 14 : 176) * u };
};

/** The same measure for everything that stands outside a page: the three buttons, a word that passes. */
export function useUnit() {
  const [u, set] = useState(() => guess().u);
  useEffect(() => { const lay = () => set(guess().u); addEventListener('resize', lay); return () => removeEventListener('resize', lay); }, []);
  return u;
}

export interface Scene { lines?: { p: Pt[]; look?: Look }[]; rings?: Ring[]; /** x, y, r */ grips?: [number, number, number][]; /** Anything else that belongs in the picture, drawn last. */ over?(g: CanvasRenderingContext2D, t: number): void }
interface Stage { rings: Ring[]; path?: (t: number) => Pt[] }
const StageCtx = createContext<MutableRefObject<Stage>>({ current: { rings: [] } });

/** The canvas the line lives on. It draws thirty pictures a second, sixty under a finger, and none when nobody can see it. */
export function Strand({ kind, draw, live, still, className }: { kind: RealmId; draw(t: number, w: number, h: number): Scene; /** A finger is on it. */ live?: boolean; /** Out of sight. */ still?: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null), now = useRef(draw), quick = useRef(live);
  now.current = draw; quick.current = live;
  useEffect(() => {
    if (still) return;
    const el = ref.current!, g = el.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)'), music = document.getElementsByClassName('music');
    if (!g) return;
    let raf = 0, last = 0;
    const run = (ms: number) => {
      raf = requestAnimationFrame(run);
      if (ms - last < (calm.matches && !quick.current ? 400 : quick.current ? 10 : 30)) return;
      last = ms;
      // A full page lies over it, or the night: nobody can see it.
      const { sheet, asleep } = document.documentElement.dataset; if (sheet !== undefined || asleep !== undefined || music.length) return;
      const w = el.clientWidth, h = el.clientHeight, k = Math.min(2, devicePixelRatio || 1), t = calm.matches ? 2 : ms / 1000;
      if (!w || !h) return;
      if (el.width !== Math.round(w * k) || el.height !== Math.round(h * k)) { el.width = Math.round(w * k); el.height = Math.round(h * k); }
      g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h);
      const s = now.current(t, w, h);
      for (const l of s.lines ?? []) line(g, kind, l.p, t, l.look);
      if (s.rings?.length) {
        g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
        for (const r of s.rings) { g.beginPath(); g.arc(r.x, r.y, r.r, 0, Math.PI * 2); g.fill(); }
        g.restore();
        for (const r of s.rings) hoop(g, kind, r, t);
      }
      for (const [x, y, r] of s.grips ?? []) grip(g, kind, x, y, r, t);
      s.over?.(g, t);
    };
    raf = requestAnimationFrame(run);
    return () => cancelAnimationFrame(raf);
  }, [kind, still]);
  return <canvas ref={ref} className={className ?? 'strand'} aria-hidden="true" />;
}

// ---- three buttons, always in the same place ----
export interface Act { icon: GlyphName; label: string; /** For a screen reader, when the label is short. */ name?: string; onClick(): void; on?: boolean; solid?: boolean }
export function Three({ left, main, right }: { left?: Act; main?: Act; right?: Act }) {
  const one = (a: Act | undefined, big?: boolean) => <span className={big ? 'three-at big' : 'three-at'}>{a && <>
    <button type="button" className="orb" aria-label={a.name ?? a.label} aria-pressed={a.on} onPointerDown={() => navigator.vibrate?.(5)} onClick={a.onClick}><Glyph name={a.icon} size={big ? 34 : 27} solid={a.solid} /></button>
    <i aria-hidden="true">{a.label}</i></>}</span>;
  return <nav className="three" aria-label="Controls">{one(left)}{one(main, true)}{one(right)}</nav>;
}
export function usePause(): Act {
  const s = useSession(), on = s.playing || s.starting;
  return { icon: on ? 'pause' : 'play', label: on ? 'Pause' : 'Play', onClick: toggle };
}

/** The same colours and the same measure on the whole document, for the old full pages that open in front of the ride (pages.css). */
export function useRideRoot(on: boolean, kind: RealmId) {
  const u = useUnit();
  useLayoutEffect(() => {
    if (!on) return;
    const { style } = document.documentElement, all = { ...colorsOf(kind), '--u': u + 'px' };
    for (const [k, v] of Object.entries(all)) style.setProperty(k, v);
    return () => { for (const k in all) style.removeProperty(k); };
  }, [on, kind, u]);
}

interface PageProps {
  title: string; children?: ReactNode | ((box: Box) => ReactNode);
  /** The line of this page. Rings bring their own. */
  scene?(t: number, box: Box): Scene; live?: boolean;
  /** Left out: back, pause, nothing. `null`: no button there. */
  left?: Act | null; main?: Act | null; right?: Act | null;
  /** The page is longer than the screen: its words scroll under the title. */
  scroll?: boolean;
  /** Its title is only for screen readers. */
  bare?: boolean;
}
/** One page: a title, whatever stands on it, and the three buttons. */
export function Page({ title, children, scene, live, left, main, right, scroll, bare }: PageProps) {
  const { kind, back } = useRide(), pause = usePause(), [box, setBox] = useState(guess), stage = useRef<Stage>({ rings: [] });
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = root.current!;
    // The words say how much room they leave, so nothing ever lies under a notch or a button.
    const lay = () => {
      const g = guess(), head = el.querySelector<HTMLElement>('.page-title')!, foot = el.parentElement!.querySelector('.three')!.getBoundingClientRect(), side = foot.top < g.h * .3;
      const next = { ...g, y0: bare ? g.y0 : Math.round(head.offsetTop + head.offsetHeight + 14 * g.u) /* not its rectangle: the page is still growing in */, y1: side ? g.y1 : Math.round(foot.top - 14 * g.u), x1: side ? Math.round(foot.left) : g.w };
      setBox((b) => (Object.keys(next) as (keyof Box)[]).every((k) => b[k] === next[k]) ? b : next);
    };
    if (el.closest('dialog')?.open !== false) lay(); /* else in a moment, when it stands: the fonts call it */ addEventListener('resize', lay); void document.fonts?.ready.then(lay);
    return () => removeEventListener('resize', lay);
  }, [bare]);
  const draw = (t: number): Scene => {
    const s = scene?.(t, box) ?? {}, { rings, path } = stage.current;
    return { ...s, lines: [...(path ? [{ p: path(t), look: { plain: true, size: box.u } }] : []), ...(s.lines ?? [])], rings: [...rings, ...(s.rings ?? [])] };
  };
  return <>
    <div ref={root} className="page-in" style={{ '--u': box.u + 'px', '--y0': box.y0 + 'px', '--y1': box.h - box.y1 + 'px', '--right': box.w - box.x1 + 'px' } as CSSProperties}>
      <Strand kind={kind} draw={draw} live={live} />
      <h2 className={bare ? 'page-title picker-sr-only' : 'page-title'}>{title}</h2>
      <StageCtx.Provider value={stage}><div className={scroll ? 'page-body scroll' : 'page-body'}>{typeof children === 'function' ? children(box) : children}</div></StageCtx.Provider>
    </div>
    <Three left={left === null ? undefined : left ?? { icon: 'chevron-left', label: 'Back', onClick: back }} main={main === null ? undefined : main ?? pause} right={right ?? undefined} />
  </>;
}

// ---- rings ----
export interface RingItem {
  id: string; /** Inside the ring. */ label?: string; /** Below a small ring. */ under?: string; icon?: GlyphName; /** Drawn instead of a sign. */ face?: ReactNode;
  on?: boolean; name?: string; /** For a ring that is a switch. */ pressed?: boolean; at?: number; /** Only the clean ring, for one with a picture in it. */ bare?: boolean;
  onOpen(from: From): void;
  /** Held: listen first. What it gives back runs when the finger lifts. */
  onHold?(): (() => void) | void;
}
/** Rows of rings that always fit between the title and the buttons, also on a small phone or on its side. */
export function grid({ x0, x1, y0, y1, u }: Box, n: number, { cols = 2, r = 58, row = 148, under = 0, lift = .38 }: { cols?: number; r?: number; row?: number; /** Room for words below each. */ under?: number; /** Where they stand in the room: 0 top, 1 bottom. */ lift?: number } = {}): { rings: Ring[]; cols: number } {
  const wide = x1 - x0, high = y1 - y0, down = under * u;
  let c = cols;
  while (c < n && Math.ceil(n / c) * (2 * 40 * u + down) > high * 1.02) c++;
  const m = Math.ceil(n / c), R = Math.max(8, Math.min(r * u, wide / (c * 2.36), (high - m * down) / (m * 2.16))), step = m > 1 ? Math.min(row * u, (high - 2 * R - down) / (m - 1)) : 0;
  const top = y0 + R + (high - 2 * R - down - step * (m - 1)) * lift, dx = Math.min(wide / c, R * 3.02), mid = (x0 + x1) / 2;
  return { cols: c, rings: Array.from({ length: n }, (_, i) => { const at = Math.floor(i / c), full = at < m - 1 || n % c === 0 ? c : n % c; return { x: mid + (i % c - (full - 1) / 2) * dx, y: top + at * step, r: R }; }) };
}
interface Drag { id: number; x: number; y: number; i: number; swims: boolean; timer: number; undo?: (() => void) | void; heard?: boolean }
const PLACES = [2.45, -.75, 2.6, .7, 2.3, -.6, 2.5, -.7, 2.4];
/** Rings on one line. Tap one, or put a finger down and slide: you steer, and swim into the ring where you let go. */
export function Rings({ box, items, cols, r, row, under, lift, label }: { box: Box; items: RingItem[]; cols?: number; r?: number; row?: number; under?: number; lift?: number; /** What they are, for a screen reader. */ label?: string }) {
  const { ride } = useRide(), stage = useContext(StageCtx), [lit, setLit] = useState(-1), [held, setHeld] = useState(-1);
  const g = useMemo(() => grid(box, items.length, { cols, r, row, under, lift }), [box, items.length, cols, r, row, under, lift]);
  stage.current.rings = g.rings.map((q, i) => ({ ...q, r: q.r * (i === lit ? 1.05 : 1), on: items[i].on || i === lit && items[i].pressed === undefined /* a switch is gold only while it is on */, at: items[i].at ?? PLACES[i % 9], bare: items[i].bare || q.r < 30 }));
  const ys = [...new Set(g.rings.map((q) => q.y))], first = g.rings[0], last = g.rings[Math.min(g.cols, g.rings.length) - 1];
  stage.current.path = (t) => rows(box.w, first.x - first.r * 1.08, last.x + last.r * 1.08, ys.map((y) => ({ y, f: wave(4 * box.u, 7, t) })));
  useEffect(() => () => { stage.current = { rings: [] }; }, [stage]);

  const drag = useRef<Drag>(), heard = useRef(false);
  const over = (x: number, y: number) => g.rings.findIndex((q) => Math.hypot(q.x - x, q.y - y) < q.r * 1.12);
  const stop = () => { const d = drag.current; if (!d) return; clearTimeout(d.timer); d.undo?.(); drag.current = undefined; setLit(-1); setHeld(-1); ride?.steer(null); };
  const undo = useRef(stop); undo.current = stop;
  useEffect(() => () => undo.current(), []);
  const down = (e: PointEvent) => {
    if (e.button !== 0 || drag.current) return;
    const i = over(e.clientX, e.clientY), hold = i >= 0 ? items[i].onHold : undefined;
    const d: Drag = { id: e.pointerId, x: e.clientX, y: e.clientY, i, swims: false, timer: 0 };
    drag.current = d; heard.current = false;
    if (i >= 0) { setLit(i); navigator.vibrate?.(5); }
    if (hold) d.timer = window.setTimeout(() => { d.heard = heard.current = true; d.undo = hold(); setHeld(i); navigator.vibrate?.(16); }, 420);
  };
  const move = (e: PointEvent) => {
    const d = drag.current;
    if (d?.id !== e.pointerId || d.heard) return;
    if (!d.swims) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 14) return; d.swims = true; clearTimeout(d.timer); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }
    const i = over(e.clientX, e.clientY);
    if (i !== d.i) { d.i = i; setLit(i); if (i >= 0) navigator.vibrate?.(8); }
    ride?.steer(Math.max(-1, Math.min(1, (e.clientX / box.w - .5) * 2.2)));
  };
  const up = (e: PointEvent) => {
    const d = drag.current;
    if (d?.id !== e.pointerId) return;
    const i = d.i, go = d.swims && i >= 0;
    stop();
    if (go) items[i].onOpen(g.rings[i]);
  };
  return <div className="rings" role={label ? 'group' : undefined} aria-label={label} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}>
    {items.map((it, i) => { const q = g.rings[i]; return <button key={it.id} type="button" className="ring" data-on={it.on || i === lit || undefined} data-held={i === held || undefined} aria-label={it.name ?? it.label ?? it.under} aria-pressed={it.pressed}
      style={{ left: q.x - q.r, top: q.y - q.r, width: q.r * 2, height: q.r * 2, '--r': q.r + 'px' } as CSSProperties}
      onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setLit(i); }} onBlur={() => setLit(-1)}
      onClick={(e) => { if (e.detail && heard.current) return; it.onOpen(q); }}>
      {it.face ?? (it.icon && <Glyph name={it.icon} size={q.r * (it.label ? .60 : .74)} />)}{it.label && <b style={{ fontSize: Math.min(22 * box.u, q.r * 1.42 / Math.max(2.4, it.label.length * .53)) }}>{it.label}</b>}{it.under && <i>{it.under}</i>}
    </button>; })}
  </div>;
}

// ---- the few other things a page may have ----
/** A word you can tap, in a row of its kind. */
export const Pill = ({ children, on, onClick, name }: { children: ReactNode; on?: boolean; onClick(): void; name?: string }) => <button type="button" className="tab" aria-pressed={!!on} aria-label={name} onClick={onClick}>{children}</button>;
export const Pills = ({ children, label }: { children: ReactNode; label?: string }) => <div className="tabs" role="group" aria-label={label}>{children}</div>;
/** One line of a list: a sign, a word, and a switch. */
export const Switch = ({ icon, children, on, onChange, small, disabled }: { icon: GlyphName; children: ReactNode; on: boolean; onChange?(on: boolean): void; /** A quiet word under it. */ small?: ReactNode; /** This device cannot, or it never changes. */ disabled?: boolean }) =>
  <label className="row"><Glyph name={icon} /><span>{children}{small && <small>{small}</small>}</span><input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={(e) => onChange?.(e.target.checked)} /></label>;
/** One line of a list that leads somewhere. */
export const Door = ({ icon, children, onClick, small, end }: { icon: GlyphName; children: ReactNode; onClick(): void; small?: ReactNode; /** Instead of the arrow. */ end?: ReactNode }) =>
  <button type="button" className="row" onClick={onClick}><Glyph name={icon} /><span>{children}{small && <small>{small}</small>}</span>{end ?? <Glyph name="chevron-right" size={22} />}</button>;

/** Something you pull with a finger, up and down or left and right, that also listens to the arrow keys. `value` 0..1. */
export function usePull({ value, set, done, dir, length, nudge, tap }: { value: number; set(v: number): void; done?(): void; dir: 'up' | 'across'; /** How many pixels it is from 0 to 1. */ length: number;
  /** For steps of its own on the arrow keys: 1 or -1, a big step is 4, the ends are 99. */ nudge?(by: number): void; /** A touch that did not move. */ tap?(e: PointEvent): void }) {
  const from = useRef<{ id: number; at: number; v: number; moved?: boolean }>(), [live, setLive] = useState(false);
  const clamp = (v: number) => Math.min(1, Math.max(0, v)), at = (e: PointEvent) => dir === 'up' ? -e.clientY : e.clientX;
  const end = useCallback((e: PointEvent) => { const f = from.current; if (f?.id !== e.pointerId) return; from.current = undefined; setLive(false); if (!f.moved && e.type === 'pointerup') tap?.(e); done?.(); }, [done, tap]);
  return { live, on: {
    onPointerDown: (e: PointEvent<HTMLElement>) => { if (e.button !== 0) return; e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); from.current = { id: e.pointerId, at: at(e), v: value }; setLive(true); navigator.vibrate?.(5); },
    onPointerMove: (e: PointEvent) => { const f = from.current; if (f?.id !== e.pointerId) return; f.moved ||= Math.abs(at(e) - f.at) > 5; if (f.moved || !tap) set(clamp(f.v + (at(e) - f.at) / length)); },
    onPointerUp: end, onPointerCancel: end,
    onKeyDown: (e: KeyEvent) => { const by = { ArrowUp: .05, ArrowRight: .05, ArrowDown: -.05, ArrowLeft: -.05, PageUp: .2, PageDown: -.2, Home: -1, End: 1 }[e.key]; if (by) { e.preventDefault(); e.stopPropagation(); if (nudge) nudge(Math.sign(by) * (Math.abs(by) === 1 ? 99 : Math.abs(by) * 20)); else set(clamp(value + by)); done?.(); } },
  } };
}
export const kindVars = (kind: RealmId) => colorsOf(kind) as CSSProperties;
/** A step inside a page: Escape and the phone's own way back leave the step first, then the page. */
export function useStep(on: boolean, leave: () => void) {
  const now = useRef(leave); now.current = leave;
  useEffect(() => {
    if (!on) return;
    const go = (e: Event) => { if (e.type === 'keydown' && (e as KeyboardEvent).key !== 'Escape' || document.querySelector('dialog.sheet-backdrop')) return; e.preventDefault(); e.stopPropagation(); now.current(); };
    addEventListener('keydown', go, true); addEventListener('cancel', go, true);
    return () => { removeEventListener('keydown', go, true); removeEventListener('cancel', go, true); };
  }, [on]);
}
