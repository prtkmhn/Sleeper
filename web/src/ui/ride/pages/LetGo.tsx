import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { player } from '../../../audio/player';
import { letters, rows } from '../../wonder/letters';
import { pen } from '../../wonder/pen';
import { Page, useRide, type Box, type Scene } from '../kit';
import { curve, type Pt } from '../strand';
import './calm.css';

/** From the press until it is gone, in seconds: the ring closes, then it goes. The last lights have left just after. */
export const CLOSE = .4, GO = 1.75, GONE = CLOSE + GO, SWEPT = GONE + .75;
/** All the lights go in so many groups, so a long word is gone as soon as a short one. */
const GROUPS = 4, SHOAL = 15;
/** The small rings ahead: how far along the way, and how big. */
const SMALL = [[.44, .5], [.68, .27], [.87, .13]] as const;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, k: number) => a + (b - a) * k, soft = (k: number) => k * k * (3 - 2 * k);

/** Where the ring waits, and the field below it. */
export function home({ h, u, x0, x1, y1 }: Box) {
  const side = h < 480, low = y1 - (side ? 92 : 104) * u, r = Math.min(72 * u, low * .24), x = x0 + (x1 - x0) * (side ? .3 : .34);
  return { x, y: Math.min(low - r - (side ? 12 : 28) * u, side ? h : h * .54), r };
}
/** The way up: it comes in low, through the ring, and leaves at the top right. */
export function path({ w, x1, u }: Box, x: number, y: number): Pt[] {
  // On a phone on its side it is over before the buttons begin, and only the line runs on behind them.
  const side = x1 < w, X = side ? x1 - 14 * u : w + 16, Y = Math.min(92 * u, y * .4), at = (k: number, l: number): Pt => [mix(x, X, k), mix(y, Y, l)];
  return curve([[-16, y + 74 * u], [x * .45, y + 62 * u], [x, y], at(.39, .38), at(.59, .625), at(.77, .865), [X, Y], ...(side ? [[w + 16, Y - 8 * u] as const] : [])], 16);
}
/** The point `k` of the way along, 0..1. */
function along(p: readonly Pt[], k: number): Pt {
  const long = p.map((q, i) => i ? Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), all = long.reduce((a, b) => a + b, 0);
  let left = all * k, i = 1;
  while (i < p.length - 1 && left > long[i]) left -= long[i++];
  const t = long[i] ? clamp(left / long[i]) : 0;
  return [mix(p[i - 1][0], p[i][0], t), mix(p[i - 1][1], p[i][1], t)];
}

/** Write it on the picture, or type it. One press, and a ring closes around it and takes it away. */
export function LetGo() {
  const { world, back, close } = useRide(), lights = world.lights;
  const [stage, setStage] = useState<'empty' | 'some' | 'going' | 'gone'>('empty'), [word, setWord] = useState('');
  const field = useRef<HTMLInputElement>(null), text = useRef<HTMLParagraphElement>(null), timers = useRef<number[]>([]), writing = useRef(false);
  /** What the finger wrote, stroke by stroke, and from where to where it reaches. */
  const ink = useRef<[number, number, number, number] | null>(null), strokes = useRef<Pt[][]>([]), started = useRef(0), calm = useMemo(() => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const hand = useMemo(() => lights && pen(lights, (n) => Math.floor(n / SHOAL) % GROUPS), [lights]);
  const later = (s: number, f: () => void) => { timers.current.push(window.setTimeout(f, s * 1000)); };
  const clean = useCallback(() => { timers.current.forEach(clearTimeout); timers.current = []; hand?.wipe(); writing.current = false; ink.current = null; strokes.current = []; }, [hand]);
  useEffect(() => { clean(); return clean; }, [clean]);
  // The keyboard waits until somebody touches the field.
  useEffect(() => field.current?.blur(), []);

  const spot = (e: { clientX: number; clientY: number }) => { const { clientX: x, clientY: y } = e, b = ink.current; ink.current = b ? [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)] : [x, y, x, y]; strokes.current[strokes.current.length - 1].push([x, y]); };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !hand || writing.current || stage === 'going' || stage === 'gone') return;
    field.current?.blur();
    e.currentTarget.setPointerCapture(e.pointerId);
    writing.current = true; strokes.current.push([]); hand.down(e); spot(e); setStage('some');
  };
  const move = (e: PointerEvent) => { if (writing.current) for (const q of e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]) { hand!.move(q); spot(q); } };
  const up = () => { writing.current = false; hand?.up(); };
  const again = () => { clean(); setWord(''); setStage('empty'); };

  const typed = word.trim(), some = stage === 'some' || !!typed;
  const letGo = () => {
    if (!some) { field.current?.focus(); return; }
    field.current?.blur(); up();
    // What you typed turns to light inside its ring.
    if (typed && lights) {
      const spots = letters(typed, 1.4, 260), wide = Math.max(.01, ...spots.map(([u]) => Math.abs(u))), last = 1 + Math.max(0, ...spots.map((q) => q[2])), { x, y, r } = ring.current, half = innerWidth / 2, k = r * .74 / half / wide;
      for (const [u, v, n] of spots) lights.put(x / half - 1 + u * k, (innerHeight / 2 - y) / half + (v - .12) * k, Math.floor(n / last * GROUPS));
    }
    started.current = performance.now(); setStage('going'); navigator.vibrate?.(10);
    let heard = 0;
    lights?.letGo((n, u, v) => {
      // They go with a few soft low notes, never two at once.
      const now = performance.now(); if (n < 0 || now - heard < 330) return; heard = now;
      player.conduct({ kind: 'accent', x: clamp(u, -1, 1), y: clamp(v * .4 - .3, -.8, .1) });
    });
    later(GONE, () => { setStage('gone'); setWord(''); }); later(SWEPT, () => hand?.wipe());
  };

  const ring = useRef({ x: 0, y: 0, r: 0 }), wrote = stage === 'some' && !typed;
  const scene = (_t: number, box: Box): Scene => {
    const { u, w } = box, at = home(box), going = stage === 'going', b = typed ? null : ink.current;
    const t = going ? (performance.now() - started.current) / 1000 : 0, k = soft(clamp(t / CLOSE)), e = clamp((t - CLOSE) / GO), go = calm ? 0 : e * e * (1.7 - .7 * e);
    // The line bends to where you wrote, so the ring that closes there already stands on it.
    const mid: Pt = going && b ? [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] : [at.x, at.y], X = mix(at.x, clamp(mid[0], 60 * u, w * .8), k), Y = mix(at.y, Math.max(150 * u, mid[1]), k), p = path(box, X, Y), way = p.slice(32, 97);
    // It closes from around your words to its own size. The ring stands a third of the way along the line; from there it runs to its end.
    const wide = going && b ? clamp(Math.hypot(b[2] - b[0], b[3] - b[1]) * .56 + 22 * u, at.r, Math.min(w * .46, 190 * u)) : at.r;
    const [x, y] = go > 0 ? along(way, go) : [mix(mid[0], X, k), mix(mid[1], Y, k)], r = mix(mix(wide, at.r, soft(clamp(t / (CLOSE + .35)))), 0, go ** .8);
    ring.current = { x, y, r };
    if (text.current) { text.current.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${(r / at.r).toFixed(3)})`; text.current.style.opacity = String(calm ? 1 - e : clamp((r / at.r - .12) * 3)); }
    // Where it will go: the same ring, smaller and smaller.
    const ahead = SMALL.map(([l, size]) => { const [X, Y] = along(way, l); return { x: X, y: Y, r: size * at.r * (going ? 1 - k : 1), bare: true }; });
    return { lines: [{ p, look: { plain: true, size: u, beat: .3 } }], rings: stage === 'gone' || calm && e >= 1 ? [] : [...ahead, { x, y, r, on: some || going, at: 1.85, bare: r < 28 * u }].filter((q) => q.r > 2),
      // What you wrote goes with the ring, while its lights blow away.
      over(g) {
        if (!going || !b || r < 3) return;
        const s = r / wide, cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
        g.save(); g.globalAlpha = calm ? 1 - e : clamp(t * 6); g.translate(x, y); g.scale(s, s); g.translate(-cx, -cy); g.lineCap = g.lineJoin = 'round';
        g.beginPath(); for (const l of strokes.current) l.forEach(([X, Y], i) => { if (i) g.lineTo(X, Y); else { g.moveTo(X, Y); g.lineTo(X + .1, Y); } });
        g.strokeStyle = 'rgba(255,220,160,.22)'; g.lineWidth = 13 * u; g.stroke(); g.strokeStyle = '#fff4d6'; g.lineWidth = 4.5 * u; g.stroke(); g.restore();
      } };
  };
  const size = (b: Box) => { const most = typed.length > 34 ? 14 : 11, l = rows(typed || ' ', most), r = home(b).r; return { l, px: Math.min(25 * b.u, r * 1.66 / Math.max(3, ...l.map((x) => x.length * .55)), r * 1.5 / (l.length * 1.18)) }; };
  return <Page title={stage === 'gone' ? 'It is gone' : 'Let it go'} live={stage === 'some' || stage === 'going'} scene={scene} left={{ icon: 'chevron-left', label: 'Back', onClick: back }}
    main={stage === 'gone' ? { icon: 'check', label: 'Done', onClick: close } : { icon: 'feather', label: 'Let go', onClick: letGo }}
    right={stage === 'gone' ? { icon: 'feather', label: 'One more', onClick: again } : stage === 'some' ? { icon: 'rotate-ccw', label: 'Start over', onClick: again } : null}>
    {(box) => { const { l, px } = size(box); return <>
      <div className="letgo-pad" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()} />
      {typed && stage !== 'gone' && <p ref={text} className="letgo-word" aria-hidden="true" style={{ fontSize: px }}>{l.map((x, i) => <span key={i}>{x}</span>)}</p>}
      {(stage === 'empty' || wrote) && <form className="letgo-low" data-off={wrote || undefined} style={{ bottom: box.h - box.y1 + (box.h < 480 ? 6 : 20) * box.u }} onSubmit={(e) => { e.preventDefault(); if (typed) letGo(); }}>
        <p className="page-note">Write it on the picture, or type it here</p>
        <input ref={field} className="page-field" value={word} maxLength={60} autoComplete="off" enterKeyHint="go" aria-label="What is on your mind?" placeholder="What is on your mind?" onChange={(e) => setWord(e.target.value)} />
      </form>}
      <p className="picker-sr-only" role="status">{stage === 'gone' ? 'It is gone' : stage === 'going' ? 'Watch it go' : ''}</p>
    </>; }}
  </Page>;
}
