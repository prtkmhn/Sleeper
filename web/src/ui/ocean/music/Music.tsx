import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { player } from '../../../audio/player';
import { placeOf, realById, realOf } from '../../../core/real';
import { stageFor } from '../../../core/stage';
import { followPlaces, getSession, heardSong, isFollowing, useSession } from '../../../state/session';
import { settings, useSettings } from '../../../state/store';
import { isOcean } from '../../../world/ocean/view';
import { Glyph } from '../../ride/glyphs';
import { useRide, useStep } from '../../ride/kit';
import { Sheet } from '../kit';
import { useOwnFiles } from '../../../state/own-songs';
import { songLists } from './lists';
import { Filters, Library, type Filter } from './Library';
import { axis, nearby, steps, titleSize, Wheel, wrapIndex } from './wheel';
import './music.css';

// An explicit tap on water may precede the last half-second of settling.
// Reopening Music cancels that choice even if decoding is still underway.
let departing: Wheel | undefined;

export function Music() {
  const { ride, go } = useRide(), session = useSession(), { favorites } = useSettings();
  const at = isOcean(ride) && ride.at || placeOf(session.modeId), current = heardSong(session), other = realById(current)?.home === at ? realOf(at)[0].id : current;
  const [jump, setJump] = useState<string>();
  const [library, setLibrary] = useState(false);
  const scroll = useRef<Partial<Record<Filter, number>>>({});
  // Built once for the world you are in; what you love changes while you look.
  const files = useOwnFiles();
  const catalog = useMemo(() => songLists(at, favorites, other), [at, favorites, files, other]);
  const [filter, setFilter] = useState<Filter>('This World');
  const list = useStable(catalog.lists[filter]);
  const restoreFocus = useRef(false);
  const dismiss = useCallback(() => {
    restoreFocus.current = !!document.activeElement?.matches(':focus-visible');
    setLibrary(false);
  }, []);
  useLayoutEffect(() => {
    if (!library && restoreFocus.current) {
      document.querySelector<HTMLButtonElement>('.music-track [data-by="0"]')?.focus({ preventScroll: true });
      restoreFocus.current = false;
    }
  }, [library]);
  useStep(library, dismiss);
  const sea = useMemo(() => new Set(catalog.lists['This World'].slice(0, catalog.here)), [catalog]);
  const pick = (id: string, group: Filter = 'All') => {
    // Click on the input event. Mount effects can replay while changing filters.
    player.tickChoice();
    setFilter(group);
    setJump(id);
    dismiss();
  };
  const worldName = stageFor(at)?.name ?? 'this world';
  return <Sheet title={library ? 'Songs' : 'Music'} bare={!library} door="music" onBack={library ? dismiss : undefined}>
    {library ? <Library sections={catalog.sections} sea={sea} selected={current}
      scroll={scroll.current} pick={pick} dismiss={dismiss} /> : <>
      <select className="music-by-name" aria-label="Choose a song by name" value={jump ?? current}
        onChange={e => pick(e.currentTarget.value)}>
        {[...catalog.names].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
      <div className="music-links">
        <button type="button" onClick={() => go('all')}>All music</button>
        <button type="button" onClick={() => go('worlds')}>More songs</button>
      </div>
      <Chooser jump={jump} jumped={() => setJump(undefined)} at={at} key={filter + at} names={catalog.names} list={list}
        current={current} open={() => setLibrary(true)} world={worldName} here={catalog.here}
        counts={{ 'This World': catalog.here, Loved: catalog.lists.Loved.length, All: catalog.lists.All.length }}
        filter={filter} setFilter={f => f === 'Loved' && (!catalog.lists.Loved.length || filter === f) ? go('loved') : setFilter(f)} />
    </>}
    {library && <div className="library-links">
      <button type="button" onClick={() => go('ready')}>Ready mixes</button>
      {!isFollowing(session) && <button type="button" onClick={() => { followPlaces(true, at); setFilter('This World'); dismiss(); }}>Match world</button>}
    </div>}
  </Sheet>;
}

/** The same list stays the same object, so the wheel is not built anew while you love a song. */
function useStable(list: string[]) { const was = useRef(list); if (was.current.join() !== list.join()) was.current = list; return was.current; }
/** From one name to the next, as a part of the width of the track: exactly where the names beside it stand. */
const STEP = .38;
/** Beyond one song the drag gives way only a little, so a single swipe is never more than one. */
const give = (dx: number, step: number) => Math.abs(dx) <= step ? dx : Math.sign(dx) * (step + (Math.abs(dx) - step) * .12);

function Chooser({ names, list, current, filter, setFilter, counts, world, here, jump, jumped, at, open }: {
  jump?: string; jumped(): void; at: string; open(): void; world: string; here: number; counts: Record<Filter, number>;
  names: Map<string, string>; list: string[]; current: string; filter: Filter; setFilter(value: Filter): void;
}) {
  const { song, close, say, ride } = useRide();
  const { startedAt, playing } = useSession();
  const { tried } = useSettings();
  const [index, setIndex] = useState(() => Math.max(0, list.indexOf(current)));
  const [waiting, setWaiting] = useState(false);
  const hand = useRef<{ x: number; y: number; t: number; id: number; from: number; axis?: 'x' | 'y'; moved?: boolean; path: [number, number][] }>();
  const track = useRef<HTMLDivElement>(null);
  const api = useRef({ song, say }); api.current = { song, say };
  const leaving = useRef(false);
  /** Where the names stood, in points, at the moment the wheel turned: they glide home from there. */
  const carry = useRef(0), was = useRef(index);
  const wheel = useMemo(() => {
    const w = new Wheel(list, Math.max(0, list.indexOf(current)), {
      valid: () => {
        const now = getSession();
        return heardSong(now) === current && now.startedAt === startedAt && now.playing === playing &&
          !now.starting && !now.endingAt && (!isOcean(ride) || ride.at === at);
      },
      click: () => player.tickChoice(), quiet: active => player.duck(active),
      show: i => { if (!leaving.current) setIndex(i); },
      waiting: active => { if (!leaving.current) setWaiting(active); },
      prepare: (id, active) => id === heardSong() ? Promise.resolve(true) : player.beds.prepare(id, active),
      choose: id => { if (id !== heardSong() || !getSession().playing) api.current.song(id); },
      failed: () => {
        w.index = Math.max(0, list.indexOf(current));
        if (!leaving.current) {
          setIndex(w.index);
          api.current.say('This song needs a connection.');
        }
      },
      done: () => {
        if (departing !== w) return;
        // play() first awaits the engine, then consumes the decoded song.
        // Leave that buffer available until startup ends or Music reopens.
        const release = () => {
          if (departing !== w) return;
          if (getSession().starting) { setTimeout(release, 100); return; }
          departing = undefined;
          void player.beds.neighbours([]);
        };
        queueMicrotask(release);
      },
    });
    return w;
  }, [at, ride, list, current, startedAt, playing]);
  useLayoutEffect(() => {
    departing?.close();
    departing = undefined;
    setIndex(wheel.index);
    return () => {
      if (leaving.current && wheel.pending) departing = wheel;
      else { wheel.close(); void player.beds.neighbours([]); }
    };
  }, [wheel]);
  useEffect(() => {
    const around = nearby(list, index);
    if (list[index] && list[index] !== current) around.unshift(list[index]);
    void player.beds.neighbours(around);
  }, [index, list, current]);
  useEffect(() => {
    if (!jump) return;
    wheel.pick(jump, false);
    jumped();
  }, [jump, jumped, wheel]);

  const n = list.length;
  const step = () => (track.current?.clientWidth ?? 0) * STEP;
  /** Every name stands `dx` points from its place; the one nearest the middle is the large one. */
  const place = (dx: number) => {
    const el = track.current, s = step(); if (!el || !s) return;
    el.style.setProperty('--drag', dx + 'px');
    el.querySelectorAll<HTMLElement>('[data-by]').forEach(b => b.style.setProperty('--near', String(Math.max(0, 1 - Math.abs(Number(b.dataset.by) + dx / s)))));
  };
  const rest = () => {
    const el = track.current; if (!el) return;
    el.removeAttribute('data-held'); el.style.removeProperty('--drag');
    el.querySelectorAll<HTMLElement>('[data-by]').forEach(b => b.style.removeProperty('--near'));
  };
  // The wheel turned: the new names begin where the old ones were and glide home.
  useLayoutEffect(() => {
    const d = index - was.current; was.current = index;
    const dx = carry.current; carry.current = 0;
    if (!d || !track.current) return;
    const by = Math.abs(d) > n / 2 ? -Math.sign(d) : Math.sign(d);
    track.current.setAttribute('data-held', '');
    place(by * step() + dx);
    void track.current.offsetWidth;
    rest();
  }, [index]);
  const shift = (by: number, offset = 0) => {
    if (n < 2) return wheel.turn(0);
    carry.current = offset;
    if (!tried.includes('music-swipe')) settings.set({ tried: [...tried, 'music-swipe'] });
    wheel.release(by);
  };
  const leave = () => { leaving.current = true; close(); };
  const activate = (by: number) => by ? shift(by) : open();
  /** How far the large name is from the middle right now, also while it is still gliding. */
  const off = () => {
    const el = track.current, at = el?.querySelector('[data-by="0"] span')?.getBoundingClientRect(), all = el?.getBoundingClientRect();
    return at && all && at.width ? at.left + at.width / 2 - all.left - all.width / 2 : 0;
  };
  /** The whole page under the thumb: nobody has to aim. */
  const swipe = {
    onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!e.isPrimary || e.button !== 0) return;
      const from = off();
      hand.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, from, path: [[e.clientX, e.timeStamp]] };
      // A finger on a moving name holds it where it is.
      if (Math.abs(from) > 1 && track.current) { track.current.setAttribute('data-held', ''); place(from); }
      // Preserve the native click until there is deliberate travel.
      // Replacing this button on pointerup feeds its click to a library row.
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    },
    onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => {
      const h = hand.current;
      if (!h || h.id !== e.pointerId) return;
      const dx = e.clientX - h.x;
      if (Math.abs(dx) + Math.abs(e.clientY - h.y) > 10) h.moved = true;
      if (!h.axis) {
        h.axis = axis(dx, e.clientY - h.y);
        if (h.axis) e.currentTarget.setPointerCapture(e.pointerId);
        if (h.axis === 'x' && n > 1) wheel.begin();
      }
      if (h.axis !== 'x' || n < 2) return;
      h.path.push([e.clientX, e.timeStamp]); if (h.path.length > 12) h.path.shift();
      track.current?.setAttribute('data-held', '');
      place(give(h.from + dx, step()));
    },
    onPointerUp: (e: ReactPointerEvent<HTMLDivElement>) => {
      const h = hand.current;
      if (!h || h.id !== e.pointerId) return;
      hand.current = undefined;
      const width = track.current?.clientWidth || e.currentTarget.clientWidth, dx = (h.x - e.clientX) / width, dy = e.clientY - h.y;
      const offset = give(h.from + e.clientX - h.x, step());
      if (h.axis === 'x' && n > 1) {
        // A flick is judged by its last moment, not by how long the thumb rested first.
        const [x0, t0] = h.path.find(([, t]) => e.timeStamp - t < 120) ?? h.path[0];
        const by = steps(dx, Math.max(dx * 1000 / Math.max(40, e.timeStamp - h.t), e.timeStamp - t0 > 40 ? (x0 - e.clientX) * 1000 / (width * (e.timeStamp - t0)) : 0));
        if (by) { shift(by, offset); if (wheel.index === was.current) rest(); else track.current?.removeAttribute('data-held'); }
        else { rest(); wheel.release(0); }
        return;
      }
      rest();
      if (h.axis === 'y') {
        if (dy < -34) open();
        else if (dy > 40) leave();
      }
      // A touch on open water, without a move, goes back into it.
      else if (!h.moved && (e.target as Element).matches?.('.music-water')) leave();
    },
    onPointerCancel: () => { hand.current = undefined; rest(); wheel.release(0); },
  };
  // First this world's own songs; swipe past them and all the others follow.
  const own = filter === 'This World' && index < here;
  const where = filter === 'This World' ? own ? `Songs of ${world}` : `More songs, played in ${world}` : filter === 'Loved' ? 'Songs you love' : 'All songs';
  const by = realById(list[index])?.by;
  const spot = own ? index + 1 : filter === 'This World' ? index + 1 - here : index + 1, of = own ? here : filter === 'This World' ? n - here : n;
  return <div className="music-swipe" {...swipe}>
    <div className="music-water" aria-hidden="true" />
    <div className="music-thumb">
      {n ? <>
        <p className="music-where" aria-hidden="true">{where}{n > 1 && !tried.includes('music-swipe') ? <small>Swipe, or tap an arrow</small> : by && <small>By {by}</small>}</p>
        <div className="music-track" ref={track} data-waiting={waiting || undefined}
          onKeyDown={e => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); shift(e.key === 'ArrowRight' ? 1 : -1); }
            if (e.key === 'ArrowUp') { e.preventDefault(); open(); }
            if (e.key === 'ArrowDown') { e.preventDefault(); leave(); }
          }}>
          {[-2, -1, 0, 1, 2].map(by => {
            if (by && (n === 1 || Math.abs(by) === 2 && n < 4)) return null;
            const id = list[wrapIndex(index + by, n)], name = names.get(id)!;
            // The two far ones only wait outside the picture to glide in.
            if (Math.abs(by) === 2) return <span key={by} className="music-far" data-by={by} aria-hidden="true"><span style={{ fontSize: titleSize(name, false) }}>{name}</span></span>;
            return <button key={by} type="button" data-by={by}
              aria-label={by ? (by > 0 ? 'Next, ' : 'Previous, ') + name : name + ', open song library'}
              aria-current={!by && id === current ? 'true' : undefined}
              onClick={() => activate(by)}>
              <span style={{ fontSize: titleSize(name, false) }}>{name}</span>
            </button>;
          })}
        </div>
        {/* The same step by a tap, for a thumb that would rather not swipe. */}
        <div className="music-marks">
          {n > 1 && <button type="button" aria-label="Song before" onClick={() => shift(-1)}><Glyph name="chevron-left" size={28} /></button>}
          <span aria-hidden="true">{Array.from({ length: Math.min(9, of) }, (_, i) =>
            <i key={i} data-current={i === Math.round((spot - 1) * Math.min(8, of - 1) / Math.max(1, of - 1)) || undefined} />)}<b>{spot} of {of}</b></span>
          {n > 1 && <button type="button" aria-label="Song after" onClick={() => shift(1)}><Glyph name="chevron-right" size={28} /></button>}
        </div>
        <span className="picker-sr-only" role="status">{waiting ? 'Loading ' : ''}{names.get(list[index])}</span>
      </> : <><p className="music-where">{where}</p><button type="button" className="ocean-word" onClick={open}>Browse songs</button></>}
      <Filters value={filter} select={setFilter} counts={counts} />
    </div>
  </div>;
}
