import { mixFor } from '../../core/mix';
import { AnimalNames } from '../ocean/AnimalNames';
import { savedMix } from '../../core/mix';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { player } from '../../audio/player';
import { crossTo, getSession, play, setTimer, setTrim, soundingModeId, suggestion, toggle, useSession } from '../../state/session';
import { settings, useSettings } from '../../state/store';
import type { World } from '../../world';
import type { OceanView } from '../../world/ocean/view';
import { everyFrame } from '../../world/pace';
import { homeOf, nightAt } from '../../world/ride/realms';
import { heightOf, minutesAt, restAt, sayMinutes, SUN } from '../../world/ride/sky';
import { countdown } from '../format';
import { aside } from '../ocean/aside';
import { Held, TideThread, type Holds } from '../ocean/Held';
import { Five, Lamp } from '../ocean/kit';
import { Names } from '../ocean/music/Names';
import { levelOf, setLevel, soloSound } from '../ocean/sound/level';
import { StartOcean } from '../water/Start';
import { want } from '../water/tide';
import { dawnAt, DIM, isNight, useDim, useNightPace, useRest } from '../../night/rest';
import { useAsleep } from './asleep';
import { crewOf, noCrew } from './crew';
import { Glyph } from './glyphs';
import { say } from './hand';
import { guess, kindVars, useUnit, type PageId } from './kit';
import { OCEAN_MOVES, oceanHand, type OceanMove } from './ocean-hand';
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
/** So many moves everybody is shown, one at a time. How long the five words stay, how long nobody has to touch anything before a word of help comes, and before one more on this visit. */
const FIRST = 3, REST = 5200, IDLE = 2600, LATER = 26000;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const tried = (what: string) => { if (!settings.get().tried.includes(what)) settings.set((s) => ({ tried: [...s.tried, what] })); };
const did = (move: OceanMove) => tried(move);
/** How loud an animal plays its own notes: from a breath far off to a voice beside you. With the Animals fader where it starts, in the middle, it lies clearly over the song. */
export const heardAt = (close: number, level: number) => clamp((.4 + 2.7 * close) * Math.sqrt(level), 0, 4);
/** Nothing has played on this visit: the ocean still greets you. A page of help comes at most once on a visit, too. */
const visit = { begun: false, tip: false };

/** The one ocean, and almost nothing on it: the sun is the clock, and one small light at the bottom holds everything that is not in the water. */
export function OceanHud({ world, pad, title, now, favorite, away, onFavorite, onStep, onPage, onSong }: Props) {
  const { ride } = world, s = useSession(), st = useSettings(), kind = homeOf(ride.at), u = useUnit(), night = nightAt(s.modeId), body = night ? 'moon' : 'sun', sounds = s.playing || s.starting;
  const [pulling, setPulling] = useState<number | null>(null), [flow, setFlow] = useState<number | null>(null), [open, setOpen] = useState(false), [named, setNamed] = useState(false), [out, setOut] = useState(false), [there, setThere] = useState(false);
  const [held, setHeld] = useState<Holds | null>(null), [note, setNote] = useState<{ text: string; more?: { label: string; onClick(): void } } | null>(null), [greets, setGreets] = useState(() => !visit.begun && !sounds);
  const sun = useRef<HTMLDivElement>(null), lamp = useRef<HTMLButtonElement>(null), name = useRef<HTMLHeadingElement>(null), hello = useRef<HTMLDivElement>(null), five = useRef<HTMLDivElement>(null), finger = useRef<HTMLSpanElement>(null);
  const act = useRef({ onStep, onPage, onSong }); act.current = { onStep, onPage, onSong };
  const dragged = useRef(false), hold = useRef(held); hold.current = held;
  const trims = savedMix(soundingModeId(), st).trims, levels = PARTS.map((p) => mixFor(soundingModeId(), st).animals ? clamp(trims[p] ?? 1, 0, 2) : 0), loud = useRef(levels); loud.current = levels;

  // ---- asleep: the timer has ended and the music is gone; only a touch brings it back
  const asleep = useRef(false), ended = () => { const { playing, starting } = getSession(); return asleep.current && !playing && !starting; }, [covered, setCovered] = useState(false), under = useRef(false), [lit, setLit] = useState(true), dark = ended() && !lit;
  // Woken in the night there is only a dim light, until music plays again. The alarm brings the sun up, and after it nobody is put to sleep.
  const woken = useRef(false), dawn = s.sessionId === 'wakeup';
  useAsleep(dark, () => { asleep.current = false; woken.current = true; setLit(true); }, () => { asleep.current = true; setLit(false); });
  useRest(world, dark); useDim(woken.current && !s.playing && isNight(now)); useNightPace(world, s.playing && (night || isNight(now)));
  // The words go again by themselves, unless the keys stand on one of them. The name of a song comes with the song.
  useEffect(() => { if (!open) return; const t = window.setTimeout(() => { if (!five.current?.querySelector(':focus-visible')) setOpen(false); }, REST); return () => clearTimeout(t); }, [open, sounds]);
  const last = useRef(''); useEffect(() => { if (!sounds || away || last.current === title) return; last.current = title; setNamed(true); const t = window.setTimeout(() => setNamed(false), 5200); return () => { clearTimeout(t); setNamed(false); }; }, [title, away, sounds]);
  useEffect(() => { if (away) { setOpen(false); setNote(null); } }, [away]);
  useEffect(() => { if (sounds) { visit.begun = true; setGreets(false); } }, [sounds]);
  useEffect(() => { if (!note) return; const t = window.setTimeout(() => setNote(null), note.more ? 8000 : 3600); return () => clearTimeout(t); }, [note]);

  // ---- the hand, the parts and who plays them
  useEffect(() => {
    const call = (band: number) => (ride.heard[band]?.name ?? 'animal').toLowerCase();
    return oceanHand(pad, lamp.current, crewOf(ride) as OceanView, (to) => world.reach!(to), {
      only: soloSound, preview: setHeld, did, tap: () => setOpen((v) => !v), flow: setFlow, dragged(yes) { dragged.current = yes; }, level: (band) => loud.current[band] ?? 1,
      pull(who, band, level, to) { if (who === null) { setHeld(null); return; } setNote(null); setHeld({ who, band, level, to }); setTrim(PARTS[band], Math.round(level * 50) / 50); },
      thing(id, level) { if (id === null) { setHeld(null); return; } setHeld({ id, level }); setLevel(id, level); },
      paired: (a, b) => setNote({ text: ride.bandOf(a) === ride.bandOf(b) ? 'Now they swim together' : `The ${call(ride.bandOf(a))} and the ${call(ride.bandOf(b))} play together` }),
      taught: (_, band) => setNote({ text: `The ${call(band)} has learned it` }),
      freed: (_, band) => setNote({ text: `The ${call(band)} swims free`, more: { label: 'Call it back', onClick: () => { ride.gather(); navigator.vibrate?.(12); setNote(null); } } }),
    });
  }, [pad, ride, world]);
  useEffect(() => { ride.height(st.tide); }, [ride, st.tide]);
  useEffect(() => { ride.levels(levels); });
  // The rain, the waves and the voices of the sea look as loud as they are, also when a fader or another song changed them.
  useEffect(() => { for (const t of ride.things ?? []) { const l = levelOf(t.id), h = hold.current; if (Math.abs(l - t.level) > .02 && !(h && 'id' in h && h.id === t.id)) ride.pullThing?.(t.id, l); } }, [ride, s.modeId, st.oceanMix, st.mixes, st.trims]);
  // Only arriving at a place chosen on the map can bring its song.
  useEffect(() => {
    crossTo(ride.at);
    ride.onPlace = (id) => { crossTo(id); navigator.vibrate?.(8); };
    return () => { ride.onPlace = undefined; crossTo(null); };
  }, [ride]);
  // Every family is heard as near as it is seen: far off a breath, beside you a voice.
  useEffect(() => {
    const send = (touched = -1) => document.hidden ? undefined : ride.heard.forEach((f, slot) => { const l = loud.current[slot] ?? 1; player.friend(slot, l > .02 && f.close > .02 ? f.voice : null, f.pan, heardAt(f.close, l), slot === touched); });
    send(); const t = window.setInterval(send, 220);
    ride.onJoin = (slot) => send(slot); ride.onTune = (tune) => player.figure(tune);
    return () => { clearInterval(t); ride.onJoin = ride.onTune = undefined; noCrew(ride); for (let i = 0; i < 5; i++) player.friend(i, null, 0); };
  }, [ride]);

  // ---- help, only while nobody does anything: three moves, one at a time, each gone once it is done; one more on a later visit
  const [idle, setIdle] = useState(false), next = OCEAN_MOVES.slice(0, FIRST).find((m) => !st.tried.includes(m.id)), [tip, setTip] = useState<(typeof OCEAN_MOVES)[number] | null>(null);
  useEffect(() => {
    let t = 0; const touch = () => { setIdle(false); clearTimeout(t); }, rest = () => { clearTimeout(t); t = window.setTimeout(() => setIdle(true), IDLE); };
    rest(); addEventListener('pointerdown', touch, true); addEventListener('pointerup', rest, true); addEventListener('pointercancel', rest, true); addEventListener('keydown', rest, true);
    return () => { clearTimeout(t); removeEventListener('pointerdown', touch, true); removeEventListener('pointerup', rest, true); removeEventListener('pointercancel', rest, true); removeEventListener('keydown', rest, true); };
  }, []);
  // One of the others, once each, and only on a visit that did not begin with the first three.
  const learned = useRef(!next); useEffect(() => {
    if (!idle || !learned.current || next || visit.tip || !st.tips || !s.playing || away || dark) return;
    const t = window.setTimeout(() => { const m = OCEAN_MOVES.find((x) => !st.tried.includes(x.id) && !st.tried.includes('told ' + x.id)); visit.tip = true; if (m) { tried('told ' + m.id); setTip(m); } }, LATER);
    return () => clearTimeout(t);
  }, [idle, next, st.tips, s.playing, away, dark, st.tried]);
  useEffect(() => { if (!tip) return; const t = window.setTimeout(() => setTip(null), 9000); return () => clearTimeout(t); }, [tip]);
  const [quiet, setQuiet] = useState(false), told = useRef(next?.id);
  useEffect(() => { if (told.current === next?.id) return; told.current = next?.id; setQuiet(true); const t = window.setTimeout(() => setQuiet(false), 5000); return () => clearTimeout(t); }, [next?.id]);
  // Let the first demonstration rest even if the listener never steers.
  useEffect(() => {
    if (!idle || !there || !s.playing || next?.id !== 'ocean-swim') return;
    const timer = window.setTimeout(() => setQuiet(true), 6500);
    return () => clearTimeout(timer);
  }, [idle, there, s.playing, next?.id]);
  const [lesson, setLesson] = useState(false);
  const shown = useRef(false);
  useEffect(() => {
    if (!there || !sounds || shown.current) return;
    shown.current = true;
    setLesson(true);
    const timer = window.setTimeout(() => setLesson(false), 6000);
    return () => { clearTimeout(timer); setLesson(false); };
  }, [there, sounds]);
  const busy = lesson || open || out || flow !== null || held !== null || pulling !== null || !!note || away || dark, move = s.playing && there && idle && !busy ? next && !quiet ? next : tip && !st.tried.includes(tip.id) ? tip : undefined : undefined, shows = useRef<string>(); shows.current = move?.id;

  // ---- all that hangs in the picture lies exactly where the picture has it
  const where = useRef({ now: 0, name: 0, hello: 0, who: -1, looked: 0 });
  const big = useRef({ name: [0, 0], hello: [0, 0] }); useEffect(() => { const of = (el: HTMLElement | null) => [el?.offsetWidth ?? 0, el?.offsetHeight ?? 0]; const m = () => { big.current = { name: of(name.current), hello: of(hello.current) }; }; m(); void document.fonts?.ready.then(m); addEventListener('resize', m); return () => removeEventListener('resize', m); }, [title, greets, u]);
  const time = pulling !== null ? sayMinutes(minutesAt(pulling)) : '', left = s.playing && s.timerEndsAt ? (s.timerEndsAt - now) / 60000 : s.timerKind === 'fixed' ? s.timerMinutes : null, clock = left !== null && s.playing && s.sessionId !== 'wakeup' ? countdown(left * 60000) : '', timed = useRef(false); timed.current = !!clock;
  useEffect(() => {
    const put = (ms: number) => {
      player.surface(ride.air ?? 1);
      const w = innerWidth / 2, h = innerHeight / 2, g = guess(), a = ride.sunAt, far = ride.away > 34, X = (1 + a.x) * w, Y = (1 - a.y) * h, R = Math.max(a.r * h * 1.5, 30), q = where.current;
      const to = (el: HTMLElement | null, x: number, y: number) => { if (el) el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; };
      to(sun.current, X, Y);
      // The time stands below the sun, and stays on the glass when the sun hangs at the very edge.
      if (sun.current) { sun.current.style.setProperty('--in', `${(clamp(X, 40, 2 * w - 40) - X).toFixed(0)}px`); sun.current.style.setProperty('--under', R.toFixed(0) + 'px'); }
      const on = { x: X, y: Y, r: R, time: timed.current ? 28 : 0 }, side = g.x1 < g.w, top = (side ? 12 : 52) * g.u;
      const { name: n, hello: o } = big.current, y1 = aside(top, n[0], n[1], g.w, on, q.name || top), y2 = aside((side ? 34 : 108) * g.u, o[0], o[1], g.w, on, q.hello || top, h * (side ? .9 : .78));
      if (y1 !== q.name) { q.name = y1; name.current?.style.setProperty('--y', y1.toFixed(0) + 'px'); } if (y2 !== q.hello) { q.hello = y2; hello.current?.style.setProperty('--y', y2.toFixed(0) + 'px'); }
      // The hand that shows how: on the nearest animal when it is about animals, else in the open water.
      if (finger.current && shows.current) {
        let x = w, y = h * .78; const m = shows.current;
        if (m === 'ocean-tap') { x = w + 6 * g.u; y = 2 * h - 46 * g.u; }
        else if (m === 'ocean-pull' || m === 'ocean-touch') {
          if (ms - q.looked > 1200 && !ride.where(q.who)) { q.looked = ms; q.who = -1; let best = 9; for (let i = -4; i <= 4; i++) for (let j = -2; j <= 7; j++) { const t = ride.pick(i * .2, j * .1), d = Math.hypot(i * .2, j * .1 - .22); if (t.on === 'calf' && t.who !== undefined && d < best) { best = d; q.who = t.who; } } }
          const z = q.who >= 0 && ride.where(q.who); if (z) { x = clamp((1 + z[0]) * w, 30, 2 * w - 30); y = clamp((1 - z[1]) * h, 90, 1.4 * h); }
        }
        to(finger.current, x, y);
      }
      setOut(far); const moon = want.lamp !== null; if (moon !== under.current) { under.current = moon; setCovered(moon); }
      const { strands, friends, pace } = player.telemetry, plays = getSession().playing;
      ride.parts(plays ? strands : undefined, plays ? friends : undefined, plays ? pace : undefined); setThere(ride.there);
    };
    put(performance.now()); everyFrame.add(put); return () => { everyFrame.delete(put); player.surface(1); };
  }, [ride]);

  // ---- the sun goes down with the time that is left
  const first = useRef(true);
  useEffect(() => {
    if (pulling !== null) return;
    if (s.endingAt) asleep.current = !dawn; else if (s.playing) asleep.current = woken.current = false;
    if (s.endingAt && lit) setLit(false); // the next time it ends it is night again, also after it was woken once
    if (asleep.current || covered) ride.sun(0, false, true); else ride.sun(dawn ? dawnAt(s.playing ? s.sessionProgress : 1) : woken.current && isNight(now) ? DIM : left === null ? restAt(new Date(now).getHours()) : heightOf(left), first.current, false, left !== null && !dawn);
    first.current = false;
  }, [ride, pulling, covered, left, now, s.endingAt, s.playing, dark, dawn, s.sessionProgress]);
  const grab = useRef<{ y: number; h: number; moved: boolean }>(), at = (y: number) => clamp(grab.current!.h + (grab.current!.y - y) / (innerHeight / 2) / (SUN[1] - SUN[0]));
  const setTime = (m: number) => { if (m) setTimer('fixed', m); else setTimer('none'); did('ocean-sun'); };
  const ends = () => { const m = minutesAt(pulling!); return m ? `Ends at ${new Date(Date.now() + m * 60000).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : 'It plays on and on'; };

  useEffect(() => {
    const down = new Set<string>(), lead = () => { const x = +down.has('ArrowRight') - +down.has('ArrowLeft'), y = +down.has('w') - +down.has('s'); ride.lead(x || y ? { x: x * .7, y: y * .7 } : null); };
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented || (e.target as Element)?.closest('input,textarea,select,[contenteditable],[role=slider]') || document.querySelector('dialog[open],[role="dialog"]')) return;
      if (e.key === ' ' && !(e.target as Element)?.closest('button')) { if (!e.repeat) toggle(); }
      else if (['ArrowLeft', 'ArrowRight', 'w', 's'].includes(e.key)) { down.add(e.key); lead(); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') settings.set({ tide: clamp(settings.get().tide + (e.key === 'ArrowUp' ? .1 : -.1)) });
      else if (e.key === 'm') setOpen((v) => !v); else if (e.key === 'Escape') setOpen(false); else if (e.key === 'o') world.reach!((world.reach!() ?? 0) > .5 ? 0 : 1); else return;
      e.preventDefault();
    }, up = (e: KeyboardEvent) => { if (down.delete(e.key)) lead(); };
    window.addEventListener('keydown', key); window.addEventListener('keyup', up); return () => { window.removeEventListener('keydown', key); window.removeEventListener('keyup', up); };
  }, [ride, world]);


  const words = greets && !away && !dark && !sounds, day = useMemo(() => suggestion(), [s.modeId, Math.floor(now / 6e4)]);
  let line: ReactNode = null;
  if (!away && !dark && !words) {
    if (note) line = <>{note.text}{note.more && <button type="button" onClick={note.more.onClick}>{note.more.label}</button>}</>;
    else if (s.starting) line = <span className="wait">One moment</span>;
    else if (!s.playing) { if (!open && !out && !asleep.current) line = 'Touch the water to go on'; }
    else if (player.beds.missingOffline) line = 'This recording needs a connection.';
    else if (move) line = 'night' in move && night ? move.night : say(move.text, ride.place);
  }
  return <div className="ride ocean" data-away={away || undefined} style={{ ...kindVars(kind), '--u': u + 'px' } as CSSProperties}>
    {out && !away && <Names ride={ride} now={ride.at} room={{ x0: 10, x1: innerWidth - 10, y0: 54 * u, y1: innerHeight - 112 * u }} onSong={(id) => ride.visit(id)} />}
    <div ref={sun} className="ride-sun" data-on role="slider" tabIndex={0} aria-label="Timer" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={480} aria-valuenow={Math.round(left ?? 0)} aria-valuetext={left === null ? 'No end' : sayMinutes(Math.max(1, Math.round(left)))} title={`Pull the ${body}: the timer`}
      onPointerDown={(e) => { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); grab.current = { y: e.clientY, h: ride.clock, moved: false }; }}
      onPointerMove={(e) => { const g = grab.current; if (!g) return; if (Math.abs(e.clientY - g.y) > 4) g.moved = true; if (!g.moved) return; const h = at(e.clientY); if (pulling !== null && minutesAt(h) !== minutesAt(pulling)) navigator.vibrate?.(4); ride.sun(h, true); setPulling(h); }}
      onPointerUp={(e) => { const g = grab.current; if (!g) return; const h = at(e.clientY); grab.current = undefined; setPulling(null); if (g.moved) setTime(minutesAt(h)); else onPage('timer'); }}
      onPointerCancel={() => { grab.current = undefined; setPulling(null); }}
      onKeyDown={(e) => { const by = { ArrowUp: .045, ArrowDown: -.045 }[e.key]; if (by) { e.preventDefault(); setTime(minutesAt(clamp(heightOf(left ?? 60) + by))); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPage('timer'); } }}>
      {clock && pulling === null && !words && <b>{clock}</b>}
    </div>
    {pulling !== null && <p className="ocean-big" role="status"><b>{time}</b><span>{ends()}</span></p>}
    <h1 ref={name} className="ocean-name" data-on={!words && pulling === null && !out && (named || open || !sounds && !dark) || undefined}><span>{title}</span><button type="button" aria-label="Favorite" aria-pressed={favorite} onClick={onFavorite}><Glyph name="heart" size={26 * u} solid={favorite} /></button></h1>
    {there && (sounds || !greets) && <AnimalNames hidden={away || dark || out} thread={!held && (lesson || open || flow !== null)} ride={ride} open={open} always={!!st.alwaysNames} held={held} />}
    {held && <Held ride={ride} held={held} />}
    <TideThread ride={ride} value={flow ?? st.tide}
      show={!away && !dark && !out && !held && (flow !== null || open || lesson)}
      teach={lesson && flow === null && !open} />
    {words && <StartOcean words={hello} song={title} picked={day.id === s.modeId && !s.sessionId} why={day.why} now={now} onBegin={() => void play(s.modeId, true)} />}
    {move && <span ref={finger} className="ocean-finger" data-how={move.id} aria-hidden="true"><i><Glyph name="pointer" size={46 * u} /></i></span>}
    <p key={typeof line === 'string' ? line : note?.text ?? 'none'} className="ocean-line" role="status">{line}</p>
    <div ref={five} className="ocean-five" data-on={open || undefined} onKeyDown={(e) => { if (e.key === 'Escape') { setOpen(false); lamp.current?.focus(); } }}><Five off={!open} onDoor={(id) => { setOpen(false); onPage(id); }} /></div>
    <Lamp ref={lamp} label="Controls: pause, music, sound, time, calm" open={open} hidden={open || words || dark} onClick={(e) => { if (dragged.current && e.detail) { dragged.current = false; return; } did('ocean-tap'); setOpen(true); if (!e.detail) window.setTimeout(() => five.current?.querySelector('button')?.focus(), 60); }} />
  </div>;
}
