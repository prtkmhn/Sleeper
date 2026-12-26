import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { player } from '../../audio/player';
import { STAGE_IDS, STAGES } from '../../core/stage';
import { getSession, setTimer, toggle, useSession } from '../../state/session';
import { settings, useSettings } from '../../state/store';
import type { World } from '../../world';
import { everyFrame } from '../../world/pace';
import type { RideView } from '../../world/ride';
import type { Voice } from '../../world/ride/realm';
import { heightOf, minutesAt, restAt, sayMinutes, SUN } from '../../world/ride/sky';
import { homeOf, nightAt } from '../../world/ride/realms';
import { countdown } from '../format';
import { want } from '../water/tide';
import { useAsleep } from './asleep';
import { crewNow, crewOf, noCrew } from './crew';
import { Glyph } from './glyphs';
import { hold, type Move, MOVES, say } from './hand';
import { guess, kindVars, Strand, Three, usePause, usePull, type PageId, type Scene } from './kit';
import { curve } from './strand';
import './ride.css';
import './pages.css';

interface Props {
  world: World & { ride: RideView }; pad: HTMLElement; title: string; now: number; favorite: boolean;
  /** Something else has the screen: a page, a breath, words to let go. */
  away: boolean;
  onFavorite(): void; onStep(dir: 1 | -1): void; onPage(page: PageId): void;
}
/** What everybody is shown once. The other moves are for those who ask for hints in Settings, or open How to play. */
const FIRST = 5;
/** So long after the last touch everything fades but the ride. */
const REST = 4600;
/** How long you steer until you are through the ring of the next song. */
const REACH = 1.35;
const clamp = (v: number) => Math.min(1, Math.max(0, v)), mix = (a: number, b: number, k: number) => a + (b - a) * k;
const did = (move: Move) => { const { tried } = settings.get(); if (!tried.includes(move)) settings.set({ tried: [...tried, move] }); };
const songBeside = (id: string, dir: number) => STAGES[STAGE_IDS[(STAGE_IDS.indexOf(id) + dir + STAGE_IDS.length) % STAGE_IDS.length]]?.name ?? '';
/** Where the line lies: its foot, and how far it can be lifted. */
const room = () => { const { w, h, u, x1 } = guess(), side = x1 < w; return { w, h, u, mid: x1 / 2, foot: h * (side ? .66 : .498), up: h * (side ? .36 : .272), wide: Math.min(2.1, Math.max(1, w / (430 * u))) }; };

/** All that stands on the ride: the line you lift, three buttons, the sun you pull, the lantern you touch. Left alone, all of it goes. */
export function RideHud({ world, pad, title, now, favorite, away, onFavorite, onStep, onPage }: Props) {
  const { ride } = world, s = useSession(), st = useSettings(), kind = homeOf(s.modeId);
  const [pulling, setPulling] = useState<number | null>(null), [height, setHeight] = useState<number | null>(null);
  const sun = useRef<HTMLDivElement>(null), lamp = useRef<HTMLButtonElement>(null), grip = useRef<HTMLDivElement>(null), word = useRef<HTMLParagraphElement>(null);
  const act = useRef({ onStep, onPage }); act.current = { onStep, onPage };
  const dragged = useRef(false), aim = useRef<number | null>(null);
  const [there, setThere] = useState(false), seen = useRef(false);
  const night = nightAt(s.modeId), body = night ? 'moon' : 'sun';

  // A touch brings the line and the buttons. Left alone while it plays, they go again.
  const [awake, setAwake] = useState(true), busy = useRef(false), rest = useRef(0);
  // Asleep: the timer has ended and the music is gone. Then it all goes too, and only a touch brings it back (asleep.ts).
  const asleep = useRef(false), ended = () => { const { playing, starting } = getSession(); return asleep.current && !playing && !starting; }, dark = ended() && !awake;
  busy.current = height !== null || pulling !== null || !ended() && (!s.playing || away);
  const wake = useRef(() => {});
  wake.current = () => {
    if (dark) return;
    setAwake(true); clearTimeout(rest.current);
    const doze = () => { if (busy.current || !ended() && (document.querySelector('.needs-you') || document.activeElement?.matches('.ride-ui :focus-visible'))) rest.current = window.setTimeout(doze, REST); else setAwake(false); };
    rest.current = window.setTimeout(doze, REST);
  };
  useEffect(() => {
    const on = ['pointerdown', 'pointermove', 'keydown', 'focusin'] as const, go = () => wake.current();
    go(); on.forEach((n) => window.addEventListener(n, go));
    return () => { clearTimeout(rest.current); on.forEach((n) => window.removeEventListener(n, go)); };
  }, []);
  useEffect(() => { wake.current(); }, [title, away, s.playing, dark]);
  useAsleep(dark, () => { asleep.current = false; setAwake(true); }, () => { asleep.current = true; setAwake(false); });

  useEffect(() => hold(pad, lamp.current, crewOf(ride), (to) => world.reach!(to), {
    step: (dir) => act.current.onStep(dir), did, height: setHeight, steer(v) { aim.current = v; }, dragged(yes) { dragged.current = yes; },
  }), [pad, ride, world]);
  useEffect(() => { ride.height(st.tide); }, [ride, st.tide]);

  // Whoever joins you plays its note, from where it swims, and a ring of light closes around it.
  const hello = useRef<{ who: number; at: number } | null>(null);
  useEffect(() => {
    const join = (slot: number, voice: Voice | null, pan: number) => {
      player.friend(slot, voice, pan);
      if (voice) requestAnimationFrame(() => { const who = crewNow().find((m) => m.slot === slot)?.who; if (who !== undefined) hello.current = { who, at: performance.now() }; });
    };
    for (const p of ride.with) player.friend(p.slot, p.voice, p.pan);
    ride.onJoin = join;
    return () => { ride.onJoin = undefined; noCrew(ride); for (let i = 0; i < 5; i++) player.friend(i, null, 0); };
  }, [ride]);

  // The sun and the lantern are part of the picture. What you touch lies exactly over them.
  const beat = useRef(.5);
  useEffect(() => {
    const put = () => {
      const w = innerWidth / 2, h = innerHeight / 2, a = ride.sunAt, b = ride.lantern, x = (1 + b.x) * w, y = (1 - b.y) * h;
      if (sun.current) sun.current.style.transform = `translate(${((1 + a.x) * w).toFixed(1)}px,${((1 - a.y) * h).toFixed(1)}px)`;
      if (lamp.current) lamp.current.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      const moon = want.lamp !== null;
      if (moon !== under.current) { under.current = moon; setCovered(moon); }
      const { strands, friends, pace } = player.telemetry, on = getSession().playing;
      beat.current += ((on && strands ? Math.min(1, Math.max(...strands) * 1.4) : .25) - beat.current) * .12;
      ride.parts(on ? strands : undefined, on ? friends : undefined, on ? pace : undefined);
      if (ride.there !== seen.current) { seen.current = ride.there; setThere(ride.there); }
    };
    put(); everyFrame.add(put);
    return () => { everyFrame.delete(put); };
  }, [ride]);

  // The sun goes down with the time that is left. When the music has gone it stays night, until somebody touches it.
  const [covered, setCovered] = useState(false), under = useRef(false);
  const first = useRef(true), left = s.playing && s.timerEndsAt ? (s.timerEndsAt - now) / 60000 : s.timerKind === 'fixed' ? s.timerMinutes : null;
  useEffect(() => {
    if (pulling !== null) return;
    if (s.endingAt) asleep.current = true; else if (s.playing) asleep.current = false;
    if (asleep.current || covered) ride.sun(0, false, true);
    else ride.sun(left === null ? restAt(new Date(now).getHours()) : heightOf(left), first.current);
    first.current = false;
  }, [ride, pulling, covered, left, now, s.endingAt, s.playing, dark]);
  const grab = useRef<{ y: number; h: number; moved: boolean }>();
  const at = (clientY: number) => clamp(grab.current!.h + (grab.current!.y - clientY) / (innerHeight / 2) / (SUN[1] - SUN[0]));
  const setTime = (m: number) => { if (m) setTimer('fixed', m); else setTimer('none'); did('ride-sun'); };
  const nudge = (by: number) => { const h = clamp(heightOf(left ?? 60) + by); setTime(minutesAt(h)); };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented || (e.target as Element)?.closest('input,textarea,select,[contenteditable],[role=slider]')) return;
      if (document.querySelector('dialog[open],[role="dialog"]')) return;
      if (e.key === ' ' && !(e.target as Element)?.closest('button')) { if (!e.repeat) toggle(); }
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const dir = e.key === 'ArrowRight' ? 1 : -1; ride.bank(dir); act.current.onStep(dir); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { const tide = clamp(settings.get().tide + (e.key === 'ArrowUp' ? .1 : -.1)); settings.set({ tide }); }
      else if (e.key === 'm') act.current.onPage('menu');
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key);
  }, [ride]);

  // The line. It follows the finger at once, and everything else on a soft spring.
  const value = height ?? st.tide, goal = useRef(value), shown = useRef(value), last = useRef(0);
  goal.current = value;
  const [place, setPlace] = useState(room), last_ = useRef(value);
  useEffect(() => { const lay = () => setPlace(room()); addEventListener('resize', lay); return () => removeEventListener('resize', lay); }, []);
  const pull = usePull({ value, dir: 'up', length: place.up, set(v) { last_.current = v; ride.height(v); player.setTide(v); setHeight(v); }, done() { settings.set({ tide: last_.current }); setHeight(null); did('ride-line'); } });
  const quick = useRef(false); quick.current = height !== null;

  // Steer, and the ring of the next song comes towards you. Stay with it and you are through.
  const gate = useRef({ k: 0, side: 1, through: false }), names = useMemo(() => [songBeside(s.modeId, -1), songBeside(s.modeId, 1)], [s.modeId]);
  const scene = (t: number): Scene => {
    const { w, h, u, mid, foot, up, wide } = place, hill = u * wide, dt = Math.min(.1, Math.max(0, t - last.current)), rings: NonNullable<Scene['rings']> = []; last.current = t;
    shown.current += (goal.current - shown.current) * (quick.current ? 1 : Math.min(1, dt * 7));
    const top = foot - up * shown.current, sway = 1.6 * u;
    const p = curve([[Math.min(-24, mid - 280 * hill), foot], [mid - 208 * hill, foot], [mid - 139 * hill, foot - 2], [mid - 71 * hill, mix(foot - 6, top, .32)], [mid, top], [mid + 71 * hill, mix(foot - 6, top, .32)], [mid + 139 * hill, foot - 2], [mid + 208 * hill, foot], [Math.max(w + 24, mid + 280 * hill), foot]], 20).map(([x, y]) => [x, y + sway * Math.sin(x * .021 + t * 1.1)] as const);
    const y = top + sway * Math.sin(mid * .021 + t * 1.1);
    if (grip.current) grip.current.style.transform = `translate(${mid}px,${y.toFixed(1)}px)`;
    if (word.current) word.current.style.transform = `translate(${mid}px,${(y - 34 * u).toFixed(1)}px)`;
    const a = aim.current, q = gate.current;
    if (a === null) q.through = false;
    if (a !== null && Math.abs(a) > .42 && !q.through) { const side = a > 0 ? 1 : -1; if (side !== q.side && q.k > 0) q.k = Math.max(0, q.k - dt * 5); else { q.side = side; q.k += dt / REACH; } } else q.k = Math.max(0, q.k - dt * 2.4);
    if (q.k >= 1) { q.k = 0; q.through = true; navigator.vibrate?.(18); act.current.onStep(q.side as 1 | -1); }
    let sign: { x: number; y: number; r: number; o: number; text: string } | undefined;
    if (q.k > .02) { const e = q.k ** 2.1, r = mix(12, 128, e) * u, x = mid + q.side * mix(w * .34, w * .10, e), Y = mix(h * .335, h * .60, e); rings.push({ x, y: Y, r, on: true, at: q.side > 0 ? -.75 : 2.45, bare: r < 26 }); sign = { x, y: Y, r, o: clamp(q.k * 4) * (1 - clamp((q.k - .86) * 7)), text: names[q.side > 0 ? 1 : 0] }; }
    const hi = hello.current, spot = hi && ride.where(hi.who), age = hi ? (performance.now() - hi.at) / 1000 : 9;
    if (hi && age > 1.9) hello.current = null;
    else if (hi && spot) rings.push({ x: (1 + spot[0]) * w / 2, y: (1 - spot[1]) * h / 2, r: mix(76, 44, clamp(age * 2.4)) * u * (1 - clamp((age - 1.5) * 2.5)), on: true, bare: true });
    return { lines: s.playing ? [{ p, look: { size: u, beat: beat.current } }] : [], grips: s.playing ? [[mid, y, 14 * u]] : [], rings, over(g) {
      if (!sign) return;
      g.globalAlpha = sign.o; g.fillStyle = '#fff4d6'; g.textAlign = 'center'; g.shadowColor = 'rgba(24,8,48,.7)'; g.shadowBlur = 8;
      g.font = `${Math.max(15 * u, Math.min(42 * u, sign.r * 1.6 / Math.max(3, sign.text.length * .44)))}px "Lull Serif",Georgia,serif`; g.fillText(sign.text, sign.x, sign.y + sign.r * .10); g.globalAlpha = 1; g.shadowBlur = 0;
    } };
  };

  // One new move at a time, until you have done it. A little quiet lies between two of them.
  const next = MOVES.find((m, i) => (i < FIRST || st.tips) && !st.tried.includes(m.id)), [quiet, setQuiet] = useState(false), told = useRef(next?.id);
  useEffect(() => {
    if (told.current === next?.id) return;
    told.current = next?.id; setQuiet(true);
    const t = window.setTimeout(() => setQuiet(false), 7000); return () => clearTimeout(t);
  }, [next?.id]);
  // Nobody is asked to touch an animal that is still on its way.
  const hint = s.starting ? 'One moment' : !there ? '' : say(!s.playing ? asleep.current ? '' : 'Touch the {animal} to begin' : next && !quiet ? 'night' in next && night ? next.night : next.text : '', ride.place);

  const time = pulling !== null ? sayMinutes(minutesAt(pulling)) : left !== null && s.playing ? countdown(left * 60000) : '';
  const middle = usePause();
  return <div className="ride" data-away={away || undefined}>
    <div ref={sun} className="ride-sun" data-on={awake || pulling !== null || undefined} role="slider" tabIndex={0} aria-label="Timer" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={480} aria-valuenow={Math.round(left ?? 0)}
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
      onPointerUp={(e) => { const g = grab.current; if (!g) return; const h = at(e.clientY); grab.current = undefined; setPulling(null); if (g.moved) setTime(minutesAt(h)); else if (awake) onPage('timer'); }}
      onPointerCancel={() => { grab.current = undefined; setPulling(null); }}
      onKeyDown={(e) => { const by = { ArrowUp: .045, ArrowDown: -.045 }[e.key]; if (by) { e.preventDefault(); nudge(by); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPage('timer'); } }}>
      {time && <b className={pulling !== null ? 'big' : ''}>{time}</b>}
    </div>
    <button ref={lamp} type="button" className="ride-lamp" aria-label="Your lantern: the menu" onClick={(e) => { if (dragged.current && e.detail) { dragged.current = false; return; } did('ride-menu'); onPage('menu'); }} />
    <div className="ride-ui" data-on={awake || height !== null || undefined} style={{ ...kindVars(kind), '--u': place.u + 'px' } as CSSProperties}>
      <Strand kind={kind} draw={scene} live={height !== null || pull.live} still={away || !awake} />
      <h1 className="ride-title"><span>{title}</span><button type="button" className="ride-heart" aria-label="Favorite" aria-pressed={favorite} onClick={onFavorite}><Glyph name="heart" size={27 * place.u} solid={favorite} /></button></h1>
      {s.playing && <><p ref={word} className="ride-word" aria-hidden="true">{value < .3 ? 'calm' : value > .7 ? 'full' : 'soft'}</p>
        <div ref={grip} className="ride-grip" role="slider" tabIndex={0} aria-label="Calm to full" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)} aria-valuetext={value < .3 ? 'calm' : value > .7 ? 'full' : 'soft'} {...pull.on} /></>}
      {height === null && hint && <p key={hint} className={s.playing ? 'ride-hint' : 'ride-hint begin'} role="status">{hint}</p>}
      <Three left={{ icon: 'menu', label: 'Menu', onClick: () => onPage('menu') }} main={middle} right={{ icon: 'skip-forward', label: 'Next', name: 'Next song', onClick: () => { ride.bank(1); onStep(1); } }} />
    </div>
  </div>;
}
