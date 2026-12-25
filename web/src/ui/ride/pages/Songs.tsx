import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { STAGES } from '../../../core/stage';
import { useSession } from '../../../state/session';
import { useSettings } from '../../../state/store';
import type { RealmId } from '../../../world/ride/realm';
import { First } from '../../music/first';
import { catalogue } from '../../music/listen';
import { Glyph } from '../glyphs';
import { Page, useRide, type Box, type Scene } from '../kit';
import { rows } from '../strand';
import { ask, placeBeside, placeName, SHAPE, songsOf, takePlace } from './music';
import './music.css';

/** Where the four rows lie: x and size of the rings, the right end, and the height of each. */
export function lay({ x0, x1, y0, y1, u }: Box) {
  const wide = Math.min(x1 - x0, 460 * u), left = (x0 + x1 - wide) / 2, high = y1 - y0;
  const r = Math.min(40 * u, high / 9.6), step = Math.min(114 * u, (high - 2 * r - 14 * u) / 3), top = y0 + 8 * u + r + Math.max(0, high - 8 * u - 2 * r - 3 * step) * .3;
  return { x: left + 42 * u + r, r, end: left + wide - 42 * u, step, ys: [0, 1, 2, 3].map((i) => top + i * step) };
}
/** Longer than this and a finger is not tapping: it listens. */
const HOLD = 420;
interface Touch { id: number; x: number; y: number; at: number; from: number; i: number; swims: boolean; heard: boolean; timer: number }

/** The four songs of a place, one on each row. Tap one and it plays; keep the finger on it and you listen first. */
export function Songs() {
  const { kind, ride, go, song, say } = useRide(), { modeId, playing, starting } = useSession(), { favorites } = useSettings();
  const [place, setPlace] = useState<RealmId>(() => takePlace() ?? kind), [way, setWay] = useState(0), [lit, setLit] = useState(-1), [held, setHeld] = useState(-1);
  const list = songsOf(place), root = useRef<HTMLDivElement>(null), did = useRef({ song, say }); did.current = { song, say };
  const [first] = useState(() => new First({
    choose: (id) => { navigator.vibrate?.(18); did.current.song(id); },
    fill: (k) => root.current?.style.setProperty('--full', `${k * 360}deg`),
    fail: () => { setHeld(-1); did.current.say('It cannot be heard first right now. Tap to play it.'); },
  }));
  useEffect(() => { void catalogue().catch(() => {}); return () => first.end(); }, [first]);

  // The rows of the next place grow out of the ones that were there.
  const before = useRef<{ list: string[]; at: number }>({ list, at: -9e9 });
  const turn = (dir: 1 | -1) => { before.current = { list, at: performance.now() }; setWay(dir); setPlace(placeBeside(place, dir)); ride?.bank?.(dir); };
  const scene = (t: number, box: Box): Scene => {
    const { x, r, end, ys } = lay(box), x0 = x - r, from = (2 * r + 6 * box.u) / (end - x0), k = Math.min(1, (performance.now() - before.current.at) / 620), s = k * k * (3 - 2 * k);
    return {
      lines: [{ p: rows(box.w, x0, end, ys.map((y, i) => ({ y, f: (v) => {
        const u = (v - from) / (1 - from);
        if (u <= 0) return 0;
        const go = s < 1 ? (1 - s) * SHAPE[before.current.list[i]](u, t) + s * SHAPE[list[i]](u, t) : SHAPE[list[i]](u, t);
        return go * box.u * Math.min(1, u * 7) * Math.min(1, (1 - u) * 7);
      } }))), look: { plain: true, size: box.u } }],
      rings: ys.map((y, i) => ({ x, y, r: r * (i === lit ? 1.06 : 1), on: list[i] === modeId || i === lit, bare: true })),
    };
  };

  // One finger: tap, hold, slide to a ring, or push the whole page to the next place.
  const touch = useRef<Touch>(), box_ = useRef<Box>();
  const row = (y: number) => { const { ys, step } = lay(box_.current!), i = Math.round((y - ys[0]) / step); return i >= 0 && i < 4 && Math.abs(y - ys[i]) < step / 2 ? i : -1; };
  const ring = (x: number, y: number) => { const g = lay(box_.current!); return g.ys.findIndex((v) => Math.hypot(x - g.x, y - v) < g.r * 1.2); };
  const listen = (i: number) => { const d = touch.current; if (d) d.heard = true; setHeld(i); navigator.vibrate?.(16); first.start(list[i]); };
  const over = () => { const d = touch.current; if (!d) return; clearTimeout(d.timer); touch.current = undefined; if (d.heard) first.lift(); if (d.swims) ride?.steer(null); setLit(-1); setHeld(-1); };
  const undo = useRef(over); undo.current = over;
  useEffect(() => () => undo.current(), []);
  const down = (e: PointerEvent) => {
    if (e.button !== 0 || touch.current) return;
    const g = lay(box_.current!), i = e.clientX > g.x - g.r * 1.3 && e.clientX < g.end ? row(e.clientY) : -1;
    touch.current = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, from: i, i, swims: false, heard: false, timer: i < 0 ? 0 : window.setTimeout(() => listen(i), HOLD) };
    if (i >= 0) { setLit(i); navigator.vibrate?.(5); }
  };
  const move = (e: PointerEvent) => {
    const d = touch.current;
    if (d?.id !== e.pointerId || d.heard) return;
    if (!d.swims) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 14) return; d.swims = true; clearTimeout(d.timer); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }
    const i = ring(e.clientX, e.clientY);
    if (i !== d.i) { d.i = i; setLit(i); if (i >= 0) navigator.vibrate?.(8); }
    ride?.steer(Math.max(-1, Math.min(1, (e.clientX / box_.current!.w - .5) * 2.2)));
  };
  const up = (e: PointerEvent) => {
    const d = touch.current;
    if (d?.id !== e.pointerId) return;
    const dx = e.clientX - d.x, sideways = Math.abs(dx) > 46 * box_.current!.u && Math.abs(dx) > 1.7 * Math.abs(e.clientY - d.y), quick = e.timeStamp - d.at < 500;
    over();
    if (!d.swims) return;
    // Along one row is a push, also when it ends on that row's ring.
    if (sideways && (quick || d.i < 0 || d.i === d.from)) turn(dx < 0 ? 1 : -1); else if (d.i >= 0) song(list[d.i]);
  };
  // The space bar held down listens first, too.
  const heard = useRef(false);
  const press = (i: number) => (e: KeyboardEvent) => { if (e.key !== ' ' || e.repeat || touch.current) return; heard.current = false; touch.current = { id: -1, x: 0, y: 0, at: 0, from: i, i, swims: false, heard: false, timer: window.setTimeout(() => { heard.current = true; listen(i); }, HOLD) }; };
  const release = (e: KeyboardEvent) => { if (e.key !== ' ') return; if (heard.current) e.preventDefault(); heard.current = false; over(); };
  const tapped = useRef(false);

  return <Page title={`${placeName(place)} songs`} scene={scene} live={lit >= 0} right={{ icon: 'list', label: 'All music', onClick: () => { ask({ place }); go('all'); } }}>{(box) => {
    box_.current = box;
    const g = lay(box);
    return <>
      <div ref={root} className="songs" role="group" aria-label={`${placeName(place)} songs`} onPointerDown={down} onPointerMove={move} onContextMenu={(e) => e.preventDefault()}
        onPointerUp={(e) => { tapped.current = !!touch.current?.heard || !!touch.current?.swims; up(e); }} onPointerCancel={over}
        onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); turn(e.key === 'ArrowRight' ? 1 : -1); } }}>
        {list.map((id, i) => { const on = id === modeId, { name, line } = STAGES[id]; return <button key={i} type="button" className="song" data-on={on || undefined} aria-pressed={on} aria-label={name} aria-description={`${line} Hold to listen first.`}
          style={{ left: g.x - g.r, top: g.ys[i] - g.step / 2, width: g.end - g.x + g.r, height: g.step, '--r': g.r + 'px', '--name': Math.min(33 * box.u, g.step * .37) + 'px' } as CSSProperties}
          onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setLit(i); }} onBlur={() => { setLit(-1); if (touch.current?.id === -1) over(); }} onKeyDown={press(i)} onKeyUp={release}
          onClick={(e) => { if (e.detail && tapped.current) return; song(id); }}>
          <span className="ring" data-held={i === held || undefined}><Glyph name={on && (playing || starting) ? 'audio-waveform' : 'play'} size={g.r * .74} /></span>
          <b key={id} className="song-name" data-way={way || undefined}>{name}{favorites.includes('m:' + id) && <Glyph name="heart" size={17 * box.u} solid />}</b>
        </button>; })}
      </div>
      {([-1, 1] as const).map((dir) => <button key={dir} type="button" className="song-turn" data-dir={dir} aria-label={`${placeName(placeBeside(place, dir))} songs`} onClick={() => turn(dir)}><Glyph name={dir < 0 ? 'chevron-left' : 'chevron-right'} size={28 * box.u} /></button>)}
    </>;
  }}</Page>;
}
