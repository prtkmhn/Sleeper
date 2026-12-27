import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { player } from '../../audio/player';
import { STAGE_IDS, STAGES } from '../../core/stage';
import { getSession, setTimer, setTrim, soundingModeId, toggle, useSession } from '../../state/session';
import { settings, useSettings } from '../../state/store';
import type { World } from '../../world';
import type { OceanView } from '../../world/ocean/view';
import { everyFrame } from '../../world/pace';
import { homeOf, nightAt } from '../../world/ride/realms';
import { heightOf, minutesAt, restAt, sayMinutes, SUN } from '../../world/ride/sky';
import { countdown } from '../format';
import { want } from '../water/tide';
import { useAsleep } from './asleep';
import { crewOf, noCrew } from './crew';
import { Glyph } from './glyphs';
import { say } from './hand';
import { guess, kindVars, Strand, usePause, useUnit, type Act, type PageId, type Scene } from './kit';
import { apart, OCEAN_MOVES, oceanHand, type OceanMove } from './ocean-hand';
import { curve, type Pt } from './strand';
import './ride.css';
import './pages.css';
import './ocean.css';

interface Props {
  world: World & { ride: OceanView }; pad: HTMLElement; title: string; now: number; favorite: boolean;
  /** Something else has the screen: a page, a breath, words to let go. */ away: boolean;
  onFavorite(): void; onStep(dir: 1 | -1): void; onPage(page: PageId): void; onSong(id: string): void;
}
/** The parts of a song, deep to bright: the four families around you. */
const PARTS = ['bass', 'pad', 'bells', 'arp'] as const;
/** What everybody is shown once, one at a time. */
const FIRST = 6, REST = 5200;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, k: number) => a + (b - a) * k, ease = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const did = (move: OceanMove) => { const { tried } = settings.get(); if (!tried.includes(move)) settings.set({ tried: [...tried, move] }); };
const word = (v: number) => v < .3 ? 'calm' : v > .7 ? 'full' : 'soft';
/** How loud an animal plays its own notes: from a breath far off to a voice beside you. With the Animals fader where it starts, in the middle, it lies clearly over the song. */
export const heardAt = (close: number, level: number) => clamp((.4 + 2.7 * close) * Math.sqrt(level), 0, 4);
/** Where the beads hang: in the reach of one thumb, on a line that swings. */
const beads = (n: number, t: number): { x: number; y: number; r: number }[] => { const { w, h, u, x1 } = guess(), side = x1 < w; return Array.from({ length: n }, (_, i) => { const k = (i + .5) / n, bow = Math.sin(Math.PI * k); return { x: (side ? .5 : .02) * w + k * w * (side ? .48 : .96), y: h - (side ? 62 : 128) * u + (bow * 30 + 3 * Math.sin(t * .9 + i * 1.1)) * u, r: 29 * u }; }); };

/** The one ocean, and almost nothing on it: the sun is the clock, your lantern holds a strand with the few things that are not in the water. */
export function OceanHud({ world, pad, title, now, favorite, away, onFavorite, onStep, onPage, onSong }: Props) {
  const { ride } = world, s = useSession(), st = useSettings(), kind = homeOf(ride.at), u = useUnit(), night = nightAt(s.modeId), body = night ? 'moon' : 'sun';
  const [pulling, setPulling] = useState<number | null>(null), [flow, setFlow] = useState<number | null>(null), [open, setOpen] = useState(false), [named, setNamed] = useState(true), [out, setOut] = useState(false), [there, setThere] = useState(false);
  const [held, setHeld] = useState<{ who: number; band: number; level: number } | null>(null);
  const sun = useRef<HTMLDivElement>(null), lamp = useRef<HTMLButtonElement>(null), tag = useRef<HTMLParagraphElement>(null), knots = useRef<(HTMLSpanElement | null)[]>([]), names = useRef(new Map<string, HTMLButtonElement>());
  const act = useRef({ onStep, onPage, onSong }); act.current = { onStep, onPage, onSong };
  const dragged = useRef(false), hold = useRef(held); hold.current = held;
  const trims = st.trims[soundingModeId()] ?? {}, levels = PARTS.map((p) => clamp(trims[p] ?? 1, 0, 2)), loud = useRef(levels); loud.current = levels;

  // ---- asleep: the timer has ended and the music is gone; only a touch brings it back
  const asleep = useRef(false), ended = () => { const { playing, starting } = getSession(); return asleep.current && !playing && !starting; }, [covered, setCovered] = useState(false), under = useRef(false), [lit, setLit] = useState(true), dark = ended() && !lit;
  useAsleep(dark, () => { asleep.current = false; setLit(true); }, () => { asleep.current = true; setLit(false); });
  // The strand folds up by itself, and the name of a place goes again.
  useEffect(() => { if (!open) return; const t = window.setTimeout(() => { if (!document.activeElement?.matches('.ocean-knot :focus-visible')) setOpen(false); }, REST); return () => clearTimeout(t); }, [open, s.playing]);
  useEffect(() => { setNamed(true); const t = window.setTimeout(() => setNamed(false), 5200); return () => clearTimeout(t); }, [title, away]);
  useEffect(() => { if (away) setOpen(false); }, [away]);

  // ---- the hand, the parts and who plays them
  useEffect(() => oceanHand(pad, lamp.current, crewOf(ride) as OceanView, (to) => world.reach!(to), {
    did, tap: () => setOpen((v) => !v), flow: setFlow, dragged(yes) { dragged.current = yes; }, level: (band) => loud.current[band] ?? 1,
    pull(who, band, level) { if (who === null) { setHeld(null); return; } setHeld({ who, band, level }); setTrim(PARTS[band], Math.round(level * 50) / 50); },
  }), [pad, ride, world]);
  useEffect(() => { ride.height(st.tide); }, [ride, st.tide]);
  useEffect(() => { ride.levels(levels); });
  useEffect(() => { ride.onPlace = (id) => { navigator.vibrate?.(12); act.current.onSong(id); }; return () => { ride.onPlace = undefined; }; }, [ride]);
  // Every family is heard as near as it is seen: far off a breath, beside you a voice.
  useEffect(() => {
    const send = (touched = -1) => ride.heard.forEach((f, slot) => { const l = loud.current[slot] ?? 1; player.friend(slot, l > .02 && f.close > .02 ? f.voice : null, f.pan, heardAt(f.close, l), slot === touched); });
    send(); const t = window.setInterval(send, 220);
    ride.onJoin = (slot) => send(slot);
    return () => { clearInterval(t); ride.onJoin = undefined; noCrew(ride); for (let i = 0; i < 5; i++) player.friend(i, null, 0); };
  }, [ride]);

  // ---- all that hangs in the picture lies exactly where the picture has it
  const unfold = useRef(0), was = useRef(0), beat = useRef(.4), opened = useRef(open); opened.current = open;
  useEffect(() => {
    const put = (ms: number) => {
      const w = innerWidth / 2, h = innerHeight / 2, a = ride.sunAt, b = ride.lantern, far = ride.away > 34, to = (el: HTMLElement | null, x: number, y: number) => { if (el) el.style.transform = `translate(${((1 + x) * w).toFixed(1)}px,${((1 - y) * h).toFixed(1)}px)`; };
      to(sun.current, a.x, a.y); to(lamp.current, b.x, b.y);
      // Its time stays on the glass, also when it hangs at the very edge.
      const X = (1 + a.x) * w; sun.current?.style.setProperty('--in', `${(clamp(X, 84, Math.max(84, 2 * w - 84)) - X).toFixed(0)}px`);
      const q = hold.current, p = q && ride.where(q.who); if (p) to(tag.current, clamp(p[0], -.62, .62), p[1]);
      setOut(far); if (far) { const edge = 1 - 76 / w, sight = ride.spots.map((p) => ({ ...p, on: Math.abs(p.x) < 1.6 && Math.abs(p.y) < .95 })); for (const { song, x, y, on } of [...apart(sight.filter((p) => p.on).map((p) => ({ ...p, x: clamp(p.x, -edge, edge) })), 128 / w, 42 / h), ...sight.filter((p) => !p.on)]) { const el = names.current.get(song); if (el) { to(el, x, y); el.style.opacity = String(on ? clamp((ride.away - 34) / 40) : 0); el.style.pointerEvents = on ? '' : 'none'; } } }
      const dt = Math.min(.1, Math.max(0, ms / 1000 - was.current)); was.current = ms / 1000; unfold.current = clamp(unfold.current + (opened.current ? dt * 2.6 : -dt * 3.4));
      beads(knots.current.length, ms / 1000).forEach((k, i, all) => { const el = knots.current[i]; if (!el) return; const e = ease(unfold.current * 1.7 - .7 * i / all.length); el.style.transform = `translate(${k.x.toFixed(1)}px,${k.y.toFixed(1)}px) scale(${(.3 + .7 * e).toFixed(3)})`; el.style.opacity = e.toFixed(3); });
      const moon = want.lamp !== null; if (moon !== under.current) { under.current = moon; setCovered(moon); }
      const { strands, friends, pace } = player.telemetry, on = getSession().playing; beat.current += ((on && strands ? Math.min(1, Math.max(...strands) * 1.4) : .25) - beat.current) * .12;
      ride.parts(on ? strands : undefined, on ? friends : undefined, on ? pace : undefined); setThere(ride.there);
    };
    put(performance.now()); everyFrame.add(put); return () => { everyFrame.delete(put); };
  }, [ride]);

  // ---- the sun goes down with the time that is left
  const first = useRef(true), left = s.playing && s.timerEndsAt ? (s.timerEndsAt - now) / 60000 : s.timerKind === 'fixed' ? s.timerMinutes : null;
  useEffect(() => {
    if (pulling !== null) return;
    if (s.endingAt) asleep.current = true; else if (s.playing) asleep.current = false;
    if (s.endingAt && lit) setLit(false); // the next time it ends it is night again, also after it was woken once
    if (asleep.current || covered) ride.sun(0, false, true); else ride.sun(left === null ? restAt(new Date(now).getHours()) : heightOf(left), first.current);
    first.current = false;
  }, [ride, pulling, covered, left, now, s.endingAt, s.playing, dark]);
  const grab = useRef<{ y: number; h: number; moved: boolean }>(), at = (y: number) => clamp(grab.current!.h + (grab.current!.y - y) / (innerHeight / 2) / (SUN[1] - SUN[0]));
  const setTime = (m: number) => { if (m) setTimer('fixed', m); else setTimer('none'); did('ocean-sun'); };
  const time = pulling !== null ? sayMinutes(minutesAt(pulling)) : left !== null && s.playing ? countdown(left * 60000) : '';

  useEffect(() => {
    const down = new Set<string>(), lead = () => { const x = +down.has('ArrowRight') - +down.has('ArrowLeft'), y = +down.has('w') - +down.has('s'); ride.lead(x || y ? { x: x * .7, y: y * .7 } : null); };
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented || (e.target as Element)?.closest('input,textarea,select,[contenteditable],[role=slider]') || document.querySelector('dialog[open],[role="dialog"]')) return;
      if (e.key === ' ' && !(e.target as Element)?.closest('button')) { if (!e.repeat) toggle(); }
      else if (['ArrowLeft', 'ArrowRight', 'w', 's'].includes(e.key)) { down.add(e.key); lead(); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') settings.set({ tide: clamp(settings.get().tide + (e.key === 'ArrowUp' ? .1 : -.1)) });
      else if (e.key === 'm') act.current.onPage('menu'); else if (e.key === 'o') world.reach!((world.reach!() ?? 0) > .5 ? 0 : 1); else return;
      e.preventDefault();
    }, up = (e: KeyboardEvent) => { if (down.delete(e.key)) lead(); };
    window.addEventListener('keydown', key); window.addEventListener('keyup', up); return () => { window.removeEventListener('keydown', key); window.removeEventListener('keyup', up); };
  }, [ride, world]);

  const pause = usePause(), all: Act[] = [pause, { icon: 'music', label: 'Music', onClick: () => onPage('songs') }, { icon: 'map', label: out ? 'Back' : 'See all', onClick: () => { world.reach!(out ? 0 : 1); setOpen(false); did('ocean-far'); } }, { icon: 'wind', label: 'Breathe', onClick: () => onPage('breathe') }, { icon: 'ellipsis', label: 'Menu', onClick: () => onPage('menu') }];
  knots.current.length = all.length;
  /** The strand itself: out of the lantern, down, and along the beads. */
  const scene = (t: number, w: number, h: number): Scene => {
    const k = unfold.current; if (k < .01) return {};
    const b = beads(all.length, t), from: Pt = [(1 + ride.lantern.x) * w / 2, (1 - ride.lantern.y) * h / 2], side = from[0] < w / 2 ? 1 : -1, row = side > 0 ? [...b].reverse() : b;
    const p = curve([from, [mix(from[0], row[0].x, .55) + side * 26 * u, from[1] + 24 * u], [row[0].x + side * 24 * u, mix(from[1], row[0].y, .6)], ...row.map((q) => [q.x, q.y] as const), [row[row.length - 1].x - side * 70 * u, row[row.length - 1].y - 20 * u]], 14), n = Math.max(2, Math.round(p.length * ease(k)));
    return { lines: [{ p: p.slice(0, n), look: { size: u * .8, beat: beat.current, few: true } }], rings: b.map((q, i) => ({ ...q, r: q.r * ease(k * 1.7 - .7 * i / b.length), on: false, bare: true })).filter((q) => q.r > 6) };
  };

  const next = OCEAN_MOVES.find((m, i) => (i < FIRST || st.tips) && !st.tried.includes(m.id)), [quiet, setQuiet] = useState(false), told = useRef(next?.id);
  useEffect(() => { if (told.current === next?.id) return; told.current = next?.id; setQuiet(true); const t = window.setTimeout(() => setQuiet(false), 8000); return () => clearTimeout(t); }, [next?.id]);
  const busy = open || out || flow !== null || held !== null || pulling !== null, hint = s.starting ? 'One moment' : !there ? '' : !s.playing ? asleep.current ? '' : 'Touch the water to begin' : next && !quiet && !busy ? say('night' in next && night ? next.night : next.text, ride.place) : '';
  const heard = held && ride.heard[held.band];
  return <div className="ride ocean" data-away={away || undefined} style={{ ...kindVars(kind), '--u': u + 'px' } as CSSProperties}>
    {out && !away && STAGE_IDS.filter((id) => ride.spots.some((q) => q.song === id)).map((id) => <button key={id} type="button" ref={(el) => { if (el) names.current.set(id, el); else names.current.delete(id); }} className="ocean-place" data-on={id === s.modeId || undefined}
      onClick={() => { onSong(id); if (id === s.modeId) ride.go(id); world.reach!(0); navigator.vibrate?.(8); }}>{STAGES[id].name}</button>)}
    <div ref={sun} className="ride-sun" data-on role="slider" tabIndex={0} aria-label="Timer" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={480} aria-valuenow={Math.round(left ?? 0)} aria-valuetext={left === null ? 'No end' : sayMinutes(Math.max(1, Math.round(left)))} title={`Pull the ${body}: the timer`}
      onPointerDown={(e) => { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); grab.current = { y: e.clientY, h: ride.clock, moved: false }; }}
      onPointerMove={(e) => { const g = grab.current; if (!g) return; if (Math.abs(e.clientY - g.y) > 6) g.moved = true; if (!g.moved) return; const h = at(e.clientY); if (pulling !== null && minutesAt(h) !== minutesAt(pulling)) navigator.vibrate?.(4); ride.sun(h, true); setPulling(h); }}
      onPointerUp={(e) => { const g = grab.current; if (!g) return; const h = at(e.clientY); grab.current = undefined; setPulling(null); if (g.moved) setTime(minutesAt(h)); else onPage('timer'); }}
      onPointerCancel={() => { grab.current = undefined; setPulling(null); }}
      onKeyDown={(e) => { const by = { ArrowUp: .045, ArrowDown: -.045 }[e.key]; if (by) { e.preventDefault(); setTime(minutesAt(clamp(heightOf(left ?? 60) + by))); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPage('timer'); } }}>
      {time && <b className={pulling !== null ? 'big' : ''}>{time}</b>}
    </div>
    <button ref={lamp} type="button" className="ride-lamp" aria-label="Your lantern: pause, music, breathe, menu" aria-expanded={open} onClick={(e) => { if (dragged.current && e.detail) { dragged.current = false; return; } did('ocean-tap'); setOpen((v) => !v); }} />
    <Strand kind={kind} draw={scene} still={away || !open && unfold.current < .01} />
    <nav className="ocean-strand" aria-label="Controls" data-on={open || undefined}>{all.map((a, i) => <span key={i} className="ocean-knot" ref={(el) => { knots.current[i] = el; }}>
      <button type="button" tabIndex={open ? 0 : -1} aria-label={a.label} onClick={a.onClick}><Glyph name={a.icon} size={26 * u} /></button><i aria-hidden="true">{a.label}</i></span>)}</nav>
    <h1 className="ride-title" data-on={named || open || out || !s.playing || undefined}><span>{title}</span><button type="button" className="ride-heart" aria-label="Favorite" aria-pressed={favorite} onClick={onFavorite}><Glyph name="heart" size={27 * u} solid={favorite} /></button></h1>
    {held && heard && <p ref={tag} className="ocean-tag" role="status"><b>{heard.name}</b><span className="ocean-level" style={{ '--v': held.level / 2 } as CSSProperties} />{held.level < .04 ? 'silent' : held.level < .7 ? 'soft, and few' : held.level > 1.3 ? 'loud, and many' : 'as written'}</p>}
    {flow !== null && <p className="ocean-flow" role="status">{word(flow)}</p>}
    {hint && <p key={hint} className={s.playing ? 'ride-hint' : 'ride-hint begin'} role="status">{hint}</p>}
  </div>;
}
