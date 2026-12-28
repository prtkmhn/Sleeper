import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { player } from '../../../audio/player';
import { OCEAN_SONGS, stageFor } from '../../../core/stage';
import { followPlaces, getSession, isFollowing, isNever, sceneSongs, useSession } from '../../../state/session';
import { useSettings } from '../../../state/store';
import { isOcean } from '../../../world/ocean/view';
import { useRide, useStep } from '../../ride/kit';
import { Sheet } from '../kit';
import { ownSongs, worldSongs } from './more-songs';
import { Filters, Library, type Filter } from './Library';
import { axis, nearby, steps, titleSize, Wheel, wrapIndex } from './wheel';
import './music.css';

const group: Record<string, string> = {
  study: 'kelp', relax: 'kelp', rain: 'kelp', nature: 'kelp',
  focus: 'lagoon', recovery: 'ediacara', uplift: 'coral', deeperfocus: 'cambrian',
  ocean: 'whales', skipping: 'whales', move: 'whales', wake: 'whales',
  odyssey: 'abyss', sleep: 'abyss', hibernation: 'abyss', lullaby: 'abyss',
  ice: 'drift', fire: 'ember',
};
// An explicit tap on water may precede the last half-second of settling.
// Reopening Music cancels that choice even if decoding is still underway.
let departing: Wheel | undefined;

export function Music() {
  const { ride, go } = useRide(), session = useSession(), { favorites } = useSettings();
  const at = isOcean(ride) && ride.at || session.modeId;
  const [jump, setJump] = useState<string>();
  const [library, setLibrary] = useState(false);
  const scroll = useRef<Partial<Record<Filter, number>>>({});
  const catalog = useMemo(() => {
    const worlds = worldSongs(), mine = ownSongs();
    const sections = [
      { world: 'recorded', name: 'World songs', songs: OCEAN_SONGS.map(id => ({ id, name: stageFor(id)!.name, why: '' })) },
      ...worlds, { world: 'mine', name: 'Yours', songs: mine },
    ].map(w => ({ ...w, songs: w.songs.filter(s => !isNever(s.id)) }));
    const names = new Map(sections.flatMap(w => w.songs.map(s => [s.id, s.name] as const)));
    const local = worlds.find(w => w.world === group[at]);
    const sea = new Set([...sceneSongs(at), ...local?.songs.map(s => s.id) ?? []].filter(id => names.has(id)));
    return { names, sea, sections };
  }, [at]);
  const loved = useMemo(() => favorites.filter(k => k.startsWith('m:')).map(k => k.slice(2)).filter(id => catalog.names.has(id)), [catalog, favorites]);
  const [filter, setFilter] = useState<Filter>(() => catalog.sea.has(session.modeId) ? 'This World' : 'All');
  const list = useMemo(() => {
    if (filter === 'Loved') return loved;
    if (filter === 'All') return [...catalog.names.keys()];
    return [...catalog.sea];
  }, [catalog, loved, filter]);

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
  const pick = (id: string, group: Filter = 'All') => {
    // Click on the input event. Mount effects can replay while changing filters.
    player.tickChoice();
    setFilter(group);
    setJump(id);
    dismiss();
  };
  return <Sheet title={library ? 'Songs' : 'Music'} bare={!library} five={false} onBack={library ? dismiss : undefined}>
    {library ? <Library sections={catalog.sections} sea={catalog.sea} selected={session.modeId}
      scroll={scroll.current} pick={pick} dismiss={dismiss} /> : <>
      <select className="music-by-name" aria-label="Choose a song by name" value={jump ?? session.modeId}
        onChange={e => pick(e.currentTarget.value)}>
        {[...catalog.names].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
      <div className="music-links">
        <button type="button" onClick={() => go('all')}>All music</button>
        <button type="button" onClick={() => go('worlds')}>More songs</button>
      </div>
      <Chooser jump={jump} jumped={() => setJump(undefined)} at={at} key={filter + at} names={catalog.names} list={list}
        current={session.modeId} open={() => setLibrary(true)}
        filter={filter} setFilter={f => f === 'Loved' && (!loved.length || filter === f) ? go('loved') : setFilter(f)} />
    </>}
    {library && <div className="library-links">
      <button type="button" onClick={() => go('ready')}>Ready mixes</button>
      {!isFollowing(session) && <button type="button" onClick={() => { followPlaces(true, at); setFilter('This World'); dismiss(); }}>Match world</button>}
    </div>}
  </Sheet>;
}

function Chooser({ names, list, current, filter, setFilter, jump, jumped, at, open }: {
  jump?: string; jumped(): void; at: string; open(): void;
  names: Map<string, string>; list: string[]; current: string; filter: Filter; setFilter(value: Filter): void;
}) {
  const { song, close, say, ride } = useRide();
  const { startedAt, playing } = useSession();
  const [index, setIndex] = useState(() => Math.max(0, list.indexOf(current)));
  const [waiting, setWaiting] = useState(false);
  const hand = useRef<{ x: number; y: number; t: number; id: number; axis?: 'x' | 'y' }>();
  const track = useRef<HTMLDivElement>(null);
  const api = useRef({ song, say }); api.current = { song, say };
  const leaving = useRef(false);
  const wheel = useMemo(() => {
    const w = new Wheel(list, Math.max(0, list.indexOf(current)), {
      valid: () => {
        const now = getSession();
        return now.modeId === current && now.startedAt === startedAt && now.playing === playing &&
          !now.starting && !now.endingAt && (!isOcean(ride) || ride.at === at);
      },
      click: () => player.tickChoice(), quiet: active => player.duck(active),
      show: i => { if (!leaving.current) setIndex(i); },
      waiting: active => { if (!leaving.current) setWaiting(active); },
      prepare: (id, active) => id === getSession().modeId ? Promise.resolve(true) : player.beds.prepare(id, active),
      choose: id => { if (id !== getSession().modeId || !getSession().playing) api.current.song(id); },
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
  const shift = (by: number, offset = 0) => {
    if (n < 2) return wheel.turn(0);
    track.current?.removeAttribute('data-return');
    track.current?.style.setProperty('--arrive', Math.sign(by) * (track.current.clientWidth * .38) + offset + 'px');
    wheel.release(by);
  };
  const release = () => {
    hand.current = undefined;
    track.current?.setAttribute('data-return', '');
    track.current?.style.removeProperty('--drag');
    track.current?.removeAttribute('data-held');
  };
  const leave = () => { leaving.current = true; close(); };
  const activate = (by: number) => by ? shift(by) : open();
  return <>
    <div className="music-water" aria-hidden="true" onClick={leave} />
    <div className="music-thumb">
      {n ? <>
        <div className="music-track" ref={track} data-waiting={waiting || undefined}
          onKeyDown={e => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); shift(e.key === 'ArrowRight' ? 1 : -1); }
            if (e.key === 'ArrowUp') { e.preventDefault(); open(); }
            if (e.key === 'ArrowDown') { e.preventDefault(); leave(); }
          }}
          onPointerDown={e => {
            if (!e.isPrimary || e.button !== 0) return;
            hand.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp };
            // Preserve the native click until there is deliberate travel.
            // Replacing this button on pointerup feeds its click to a library row.
            (e.target as HTMLElement).setPointerCapture(e.pointerId);
          }}
          onPointerMove={e => {
            const h = hand.current;
            if (!h || h.id !== e.pointerId) return;
            const dx = e.clientX - h.x;
            if (!h.axis) {
              h.axis = axis(dx, e.clientY - h.y);
              if (h.axis) e.currentTarget.setPointerCapture(e.pointerId);
              if (h.axis === 'x' && n > 1) wheel.begin();
            }
            if (h.axis !== 'x' || n < 2) return;
            e.currentTarget.dataset.held = '';
            const limit = e.currentTarget.clientWidth * .38;
            e.currentTarget.style.setProperty('--drag', Math.max(-limit, Math.min(limit, dx)) + 'px');
          }}
          onPointerUp={e => {
            const h = hand.current;
            if (!h || h.id !== e.pointerId) return;
            const width = e.currentTarget.clientWidth, dx = (h.x - e.clientX) / width, dy = e.clientY - h.y;
            const offset = parseFloat(e.currentTarget.style.getPropertyValue('--drag')) || 0;
            release();
            if (h.axis === 'x' && n > 1) {
              const by = steps(dx, dx * 1000 / Math.max(40, e.timeStamp - h.t));
              if (by) shift(by, offset);
              else wheel.release(0);
            } else if (h.axis === 'y') {
              if (dy < -34) open();
              else if (dy > 40) leave();
            }
          }}
          onPointerCancel={() => { release(); wheel.release(0); }}>
          {[-1, 0, 1].map(by => {
            if (by && n === 1) return null;
            const id = list[wrapIndex(index + by, n)], name = names.get(id)!;
            return <button key={by} type="button" data-by={by}
              aria-label={by ? (by > 0 ? 'Next, ' : 'Previous, ') + name : name + ', open song library'}
              aria-current={!by && id === current ? 'true' : undefined}
              onClick={() => activate(by)}>
              <span key={id} style={{ fontSize: titleSize(name, !!by) }}>{name}</span>
            </button>;
          })}
          <i className="music-lift" aria-hidden="true" />
        </div>
        <div className="music-marks" aria-hidden="true">{Array.from({ length: Math.min(13, n) }, (_, i) =>
          <i key={i} data-current={i === Math.round(index * Math.min(12, n - 1) / Math.max(1, n - 1)) || undefined} />)}</div>
        <span className="picker-sr-only" role="status">{waiting ? 'Loading ' : ''}{names.get(list[index])}</span>
      </> : <button type="button" className="ocean-word" onClick={open}>Browse songs</button>}
      <Filters value={filter} select={setFilter} />
    </div>
  </>;
}
