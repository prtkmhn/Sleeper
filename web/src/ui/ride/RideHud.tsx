import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { player } from '../../audio/player';
import { getSession, setTimer, toggle, useSession } from '../../state/session';
import { settings, useSettings } from '../../state/store';
import type { World } from '../../world';
import { everyFrame } from '../../world/pace';
import type { RideView } from '../../world/ride';
import type { Voice } from '../../world/ride/realm';
import { heightOf, minutesAt, restAt, sayMinutes, SUN } from '../../world/ride/sky';
import { nightAt } from '../../world/ride/realms';
import { countdown } from '../format';
import { Heart } from '../icons';
import { want } from '../water/tide';
import { crewOf, noCrew } from './crew';
import { hold, type Move, MOVES, say } from './hand';
import './ride.css';
import './pages.css';

export type RideDoor = 'breathe' | 'letgo' | 'music' | 'mix' | 'timer' | 'more';
interface Props {
  world: World & { ride: RideView }; pad: HTMLElement; title: string; now: number; favorite: boolean;
  /** Something else has the screen: a page, a breath, words to let go. */
  away: boolean;
  onFavorite(): void; onStep(dir: 1 | -1): void; onDoor(door: RideDoor): void;
}
const WORDS: [RideDoor, string, number, number][] = [
  ['breathe', 'Breathe', -92, -84], ['letgo', 'Let go', 92, -84], ['music', 'Music', -88, -148], ['mix', 'Mix', 88, -148], ['timer', 'Timer', -78, -212], ['more', 'More', 78, -212],
];
/** What everybody is shown once. The other moves are for those who ask for hints in Settings, or open How to play. */
const FIRST = 5;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const did = (move: Move) => { const { tried } = settings.get(); if (!tried.includes(move)) settings.set({ tried: [...tried, move] }); };

/** All that stands on the ride: the sun you pull, the lantern you touch, and a few words that come and go. */
export function RideHud({ world, pad, title, now, favorite, away, onFavorite, onStep, onDoor }: Props) {
  const { ride } = world, s = useSession(), st = useSettings();
  const [open, setOpen] = useState(false), [pulling, setPulling] = useState<number | null>(null), [height, setHeight] = useState<number | null>(null);
  const sun = useRef<HTMLDivElement>(null), lamp = useRef<HTMLButtonElement>(null), menu = useRef<HTMLDivElement>(null);
  const step = useRef(onStep); step.current = onStep;
  const dragged = useRef(false);
  const [there, setThere] = useState(false), seen = useRef(false);
  const night = nightAt(s.modeId), body = night ? 'moon' : 'sun';

  useEffect(() => hold(pad, lamp.current, crewOf(ride), (to) => world.reach!(to), {
    step: (dir) => step.current(dir), did, height: setHeight, dragged(yes) { dragged.current = yes; },
  }), [pad, ride, world]);
  useEffect(() => { ride.height(st.tide); }, [ride, st.tide]);
  useEffect(() => { ride.menu(open); }, [ride, open]);

  // Whoever joins you plays its note, from where it swims.
  useEffect(() => {
    const join = (slot: number, voice: Voice | null, pan: number) => player.friend(slot, voice, pan);
    for (const p of ride.with) join(p.slot, p.voice, p.pan);
    ride.onJoin = join;
    return () => { ride.onJoin = undefined; noCrew(ride); for (let i = 0; i < 5; i++) join(i, null, 0); };
  }, [ride]);

  // The words come out of the lantern, and then stand still: the animal moves, what you want to touch does not.
  useLayoutEffect(() => {
    if (!open) return;
    const lay = () => { menu.current?.style.setProperty('--x', ((1 + ride.lantern.x) * innerWidth / 2).toFixed(0) + 'px'); menu.current?.style.setProperty('--y', Math.min((1 - ride.lantern.y) * innerHeight / 2, innerHeight * .8).toFixed(0) + 'px'); };
    lay(); addEventListener('resize', lay); return () => removeEventListener('resize', lay);
  }, [ride, open]);

  // The sun and the lantern are part of the picture. What you touch lies exactly over them.
  useEffect(() => {
    const put = () => {
      const w = innerWidth / 2, h = innerHeight / 2, a = ride.sunAt, b = ride.lantern, x = (1 + b.x) * w, y = (1 - b.y) * h;
      if (sun.current) sun.current.style.transform = `translate(${((1 + a.x) * w).toFixed(1)}px,${((1 - a.y) * h).toFixed(1)}px)`;
      if (lamp.current) lamp.current.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      const moon = want.lamp !== null;
      if (moon !== under.current) { under.current = moon; setCovered(moon); }
      const { strands, friends, pace } = player.telemetry, on = getSession().playing;
      ride.parts(on ? strands : undefined, on ? friends : undefined, on ? pace : undefined);
      document.documentElement.toggleAttribute('data-bright', ride.light > .74);
      if (ride.there !== seen.current) { seen.current = ride.there; setThere(ride.there); }
    };
    put(); everyFrame.add(put);
    return () => { everyFrame.delete(put); document.documentElement.removeAttribute('data-bright'); };
  }, [ride]);

  // The sun goes down with the time that is left. When the music has gone it stays night, until somebody touches it.
  const [covered, setCovered] = useState(false), under = useRef(false);
  const asleep = useRef(false), first = useRef(true), left = s.playing && s.timerEndsAt ? (s.timerEndsAt - now) / 60000 : s.timerKind === 'fixed' ? s.timerMinutes : null;
  useEffect(() => {
    if (pulling !== null) return;
    if (s.endingAt) asleep.current = true; else if (s.playing) asleep.current = false;
    if (asleep.current || covered) ride.sun(0, false, true);
    else ride.sun(left === null ? restAt(new Date(now).getHours()) : heightOf(left), first.current);
    first.current = false;
  }, [ride, pulling, covered, left, now, s.endingAt, s.playing]);
  const grab = useRef<{ y: number; h: number; moved: boolean }>();
  const at = (clientY: number) => clamp(grab.current!.h + (grab.current!.y - clientY) / (innerHeight / 2) / (SUN[1] - SUN[0]));
  const setTime = (m: number) => { if (m) setTimer('fixed', m); else setTimer('none'); did('ride-sun'); };
  const nudge = (by: number) => { const h = clamp(heightOf(left ?? 60) + by); setTime(minutesAt(h)); };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || (e.target as Element)?.closest('input,textarea,select,[contenteditable],[role=slider]')) return;
      if (e.key === 'Escape' && open) { e.preventDefault(); setOpen(false); lamp.current?.focus(); return; }
      if (open || document.querySelector('dialog[open],[role="dialog"]')) return;
      if (e.key === ' ' && !(e.target as Element)?.closest('button')) { if (!e.repeat) toggle(); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const dir = e.key === 'ArrowRight' ? 1 : -1; ride.bank(dir); step.current(dir); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { const tide = clamp(settings.get().tide + (e.key === 'ArrowUp' ? .1 : -.1)); settings.set({ tide }); }
      else if (e.key === 'm') setOpen(true);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [ride, open]);

  // The name of a song comes when it comes, and goes again.
  const [named, setNamed] = useState(true);
  useEffect(() => { setNamed(true); const t = window.setTimeout(() => setNamed(false), 4200); return () => clearTimeout(t); }, [title]);
  // One new move at a time, until you have done it. A little quiet lies between two of them.
  const next = MOVES.find((m, i) => (i < FIRST || st.tips) && !st.tried.includes(m.id)), [quiet, setQuiet] = useState(false), shown = useRef(next?.id);
  useEffect(() => {
    if (shown.current === next?.id) return;
    shown.current = next?.id; setQuiet(true);
    const t = window.setTimeout(() => setQuiet(false), 7000); return () => clearTimeout(t);
  }, [next?.id]);
  // Nobody is asked to touch an animal that is still on its way.
  const hint = s.starting ? 'One moment' : !there ? '' : say(!s.playing ? asleep.current ? '' : 'Touch the {animal} to begin' : next && !quiet ? 'night' in next && night ? next.night : next.text : '', ride.place);

  const time = pulling !== null ? sayMinutes(minutesAt(pulling)) : left !== null && s.playing ? countdown(left * 60000) : '';
  const go = (door: RideDoor) => { setOpen(false); onDoor(door); };
  return <div className="ride" data-away={away || undefined} data-open={open || undefined}>
    <div ref={sun} className="ride-sun" role="slider" tabIndex={0} aria-label="Timer" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={480} aria-valuenow={Math.round(left ?? 0)}
      aria-valuetext={left === null ? 'No end' : sayMinutes(Math.max(1, Math.round(left)))} title={`Pull the ${body}: the timer`}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        grab.current = { y: e.clientY, h: (ride.sunAt.y - SUN[0]) / (SUN[1] - SUN[0]), moved: false };
      }}
      onPointerMove={(e) => {
        if (!grab.current) return;
        if (Math.abs(e.clientY - grab.current.y) > 6) grab.current.moved = true;
        if (!grab.current.moved) return;
        const h = at(e.clientY);
        if (pulling !== null && minutesAt(h) !== minutesAt(pulling)) navigator.vibrate?.(4);
        ride.sun(h, true); setPulling(h);
      }}
      onPointerUp={(e) => { const g = grab.current; if (!g) return; const h = at(e.clientY); grab.current = undefined; setPulling(null); if (g.moved) setTime(minutesAt(h)); else onDoor('timer'); }}
      onPointerCancel={() => { grab.current = undefined; setPulling(null); }}
      onKeyDown={(e) => { const by = { ArrowUp: .045, ArrowDown: -.045 }[e.key]; if (by) { e.preventDefault(); nudge(by); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onDoor('timer'); } }}>
      {time && <b className={pulling !== null ? 'big' : ''}>{time}</b>}
    </div>
    <button ref={lamp} type="button" className="ride-lamp" aria-label="Menu" aria-expanded={open} onClick={(e) => { if (dragged.current && e.detail) { dragged.current = false; return; } did('ride-menu'); setOpen(!open); }} />
    <h1 className="ride-title" data-on={named && !open && !away || undefined}>{title}</h1>
    {height !== null && <p className="ride-height" aria-hidden="true">{height < .2 ? 'calm' : height > .8 ? 'full' : height < .5 ? 'softer' : 'fuller'}</p>}
    {!open && height === null && hint && <p key={hint} className={s.playing ? 'ride-hint' : 'ride-hint begin'} role="status">{hint}</p>}
    {open && <div ref={menu} className="ride-menu" role="dialog" aria-label="Menu" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <div className="ride-song">
        <button type="button" aria-label="Song before" onClick={() => { ride.bank(-1); onStep(-1); }}>‹</button><b>{title}</b><button type="button" aria-label="Next song" onClick={() => { ride.bank(1); onStep(1); }}>›</button>
        <button type="button" className="ride-heart" aria-label="Favorite" aria-pressed={favorite} onClick={onFavorite}><Heart on={favorite} /></button>
      </div>
      {WORDS.map(([id, word, x, y], i) => <button key={id} type="button" className="ride-word" style={{ '--dx': x + 'px', '--dy': y + 'px', '--i': i } as CSSProperties} onClick={() => go(id)}>{word}</button>)}
      <button type="button" className="ride-word" style={{ '--dx': '0px', '--dy': '-276px', '--i': 6 } as CSSProperties} onClick={() => { setOpen(false); toggle(); }}>{s.playing || s.starting ? 'Pause' : 'Play'}</button>
      <label className="ride-tide"><i>calm</i><input type="range" min={0} max={1} step={.01} value={st.tide} aria-label="Calm to full" onChange={(e) => { const tide = +e.target.value; player.setTide(tide); settings.set({ tide }); }} /><i>full</i></label>
    </div>}
  </div>;
}

/** Every move of the hand, in plain words. */
export function RideHelp({ ride }: { ride: RideView }) {
  return <ul className="ride-moves">{MOVES.map((m) => <li key={m.id}><b>{say(m.move, ride.place)}</b><span>{m.does}</span></li>)}</ul>;
}
