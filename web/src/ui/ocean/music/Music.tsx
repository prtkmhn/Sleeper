import { useEffect, useMemo, useRef, useState } from 'react';
import { player } from '../../../audio/player';
import { OCEAN_SONGS, stageFor } from '../../../core/stage';
import { followPlaces, getSession, isFollowing, isNever, sceneSongs, useSession } from '../../../state/session';
import { useSettings } from '../../../state/store';
import { isOcean } from '../../../world/ocean/view';
import { useRide } from '../../ride/kit';
import { Sheet } from '../kit';
import { ownSongs, worldSongs } from './more-songs';
import { nearby, steps, Wheel, wrapIndex } from './wheel';
import './music.css';

const group: Record<string, string> = {
  study: 'kelp', relax: 'kelp', rain: 'kelp', nature: 'kelp',
  focus: 'lagoon', recovery: 'ediacara', uplift: 'coral', deeperfocus: 'cambrian',
  ocean: 'whales', skipping: 'whales', move: 'whales', wake: 'whales',
  odyssey: 'abyss', sleep: 'abyss', hibernation: 'abyss', lullaby: 'abyss',
  ice: 'drift', fire: 'ember',
};
const filters = ['For this sea', 'Loved', 'All'] as const;
type Filter = typeof filters[number];

export function Music() {
  const { ride, go } = useRide(), session = useSession(), { favorites } = useSettings();
  const at = isOcean(ride) && ride.at || session.modeId;
  const [jump, setJump] = useState<string>();
  const [filter, setFilter] = useState<Filter>('For this sea');
  const catalog = useMemo(() => {
    const worlds = worldSongs();
    const names = new Map([...OCEAN_SONGS.map(id => ({ id, name: stageFor(id)!.name })),
      ...worlds.flatMap(w => w.songs), ...ownSongs()].map(s => [s.id, s.name]));
    const local = worlds.find(w => w.world === group[at]);
    const sea = [...new Set([...sceneSongs(at), ...local?.songs.map(s => s.id) ?? []])];
    return { names, sea };
  }, [at]);
  const loved = useMemo(() => favorites.filter(k => k.startsWith('m:')).map(k => k.slice(2)).filter(id => catalog.names.has(id)), [catalog, favorites]);
  const list = useMemo(() => {
    if (filter === 'Loved') return loved;
    if (filter === 'All') return [...catalog.names.keys()].filter(id => !isNever(id));
    return catalog.sea.filter(id => catalog.names.has(id) && !isNever(id));
  }, [catalog, loved, filter]);

  return <Sheet title="Music" bare five={false} more={[
    { label: 'All music', onClick: () => go('all') },
    { label: 'More songs', onClick: () => go('worlds') },
    { label: 'Ready mixes', onClick: () => go('ready') },
  ]}>
    <select className="music-by-name" aria-label="Choose a song by name" value={jump ?? session.modeId}
      onChange={e => { setFilter('All'); setJump(e.currentTarget.value); }}>
      {[...catalog.names].map(([id, name]) => <option key={id} value={id} disabled={isNever(id)}>{name}</option>)}
    </select>
    <Chooser jump={jump} jumped={() => setJump(undefined)} hasLoved={!!loved.length} key={filter + at} names={catalog.names} list={list} current={session.modeId} filter={filter} setFilter={setFilter} />
    {!isFollowing(session) && <button className="resume-sea" onClick={() => followPlaces(true, at)}>Songs of the places</button>}
  </Sheet>;
}

function Chooser({ names, list, current, filter, setFilter, jump, jumped, hasLoved }: {
  jump?: string; jumped(): void; hasLoved: boolean;
  names: Map<string, string>; list: string[]; current: string; filter: Filter; setFilter(value: Filter): void;
}) {
  const { song, close, go, say } = useRide();
  const [index, setIndex] = useState(() => Math.max(0, list.indexOf(current)));
  const [waiting, setWaiting] = useState(false);
  const hand = useRef<{ x: number; t: number; id: number; target: number | undefined; moved: boolean }>();
  const track = useRef<HTMLDivElement>(null);
  const api = useRef({ song, say }); api.current = { song, say };
  const wheel = useMemo(() => new Wheel(list, Math.max(0, list.indexOf(getSession().modeId)), {
    click: () => player.tickChoice(), quiet: active => player.duck(active), show: setIndex, waiting: setWaiting,
    prepare: (id, active) => id === getSession().modeId ? Promise.resolve(true) : player.beds.prepare(id, active),
    choose: id => { if (id !== getSession().modeId || !getSession().playing) api.current.song(id); },
    failed: () => api.current.say('This song needs a connection.'),
  }), [list]);
  useEffect(() => {
    setIndex(wheel.index);
    return () => { wheel.close(); void player.beds.neighbours([]); };
  }, [wheel]);
  useEffect(() => {
    const around = nearby(list, index);
    if (list[index] && list[index] !== current) around.unshift(list[index]);
    void player.beds.neighbours(around);
  }, [index, list, current]);

  useEffect(() => {
    if (!jump) return;
    const to = list.indexOf(jump);
    if (to >= 0) {
      wheel.index = to;
      setIndex(to);
      player.tickChoice();
      wheel.turn(0);
    }
    jumped();
  }, [jump, jumped, list, wheel]);
  const n = list.length;
  const shift = (by: number) => {
    track.current?.style.setProperty('--arrive', Math.sign(by) * 21 + 'px');
    if (n === 1) return wheel.turn(0);
    wheel.turn(by);
  };
  const release = () => {
    hand.current = undefined;
    track.current?.style.removeProperty('--drag');
    track.current?.removeAttribute('data-held');
  };
  return <>
    <div className="music-water" aria-hidden="true" onClick={close} />
    <div className="music-thumb">
      {n ? <>
        <div className="music-track" ref={track} data-waiting={waiting || undefined}
          onKeyDown={e => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); shift(e.key === 'ArrowRight' ? 1 : -1); }
          }}
          onPointerDown={e => {
            if (!e.isPrimary || e.button !== 0) return;
            const dir = (e.target as HTMLElement).closest<HTMLElement>('[data-by]')?.dataset.by;
            hand.current = { id: e.pointerId, x: e.clientX, t: e.timeStamp, target: dir === undefined ? undefined : Number(dir), moved: false };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={e => {
            const h = hand.current;
            if (!h || h.id !== e.pointerId) return;
            const dx = e.clientX - h.x;
            if (Math.abs(dx) < 5 && !h.moved) return;
            if (!h.moved) { wheel.begin(); h.moved = true; }
            e.currentTarget.dataset.held = '';
            e.currentTarget.style.setProperty('--drag', Math.tanh(dx / 180) * 104 + 'px');
          }}
          onPointerUp={e => {
            const h = hand.current;
            if (!h || h.id !== e.pointerId) return;
            const dx = (h.x - e.clientX) / e.currentTarget.clientWidth;
            release();
            if (h.moved) {
              const by = steps(dx, dx * 1000 / Math.max(40, e.timeStamp - h.t));
              if (by) shift(by);
              else wheel.close();
            }
            else if (h.target !== undefined) shift(h.target);
            else close();
          }}
          onPointerCancel={() => { release(); wheel.close(); }}>
          {[-1, 0, 1].map(by => {
            if (by && n === 1) return null;
            const id = list[wrapIndex(index + by, n)], name = names.get(id)!;
            const longest = Math.max(...name.split(/\s+/).map(w => w.length));
            const size = by ? Math.min(5.8, 34 / longest) : Math.min(13, 77 / longest);
            return <button key={by} type="button" data-by={by} aria-label={by ? (by > 0 ? 'Next, ' : 'Previous, ') + name : name} aria-current={!by && id === current ? 'true' : undefined}
              onClick={e => { if (!e.detail) shift(by); }}>
              <span key={id} style={{ fontSize: 'min(' + size + 'vw,' + (by ? 22 : Math.max(24, 67 - name.length * 2.3)) + 'px)' }}>{name}</span>
            </button>;
          })}
        </div>
        <div className="music-marks" aria-hidden="true">{Array.from({ length: Math.min(13, n) }, (_, i) =>
          <i key={i} data-current={i === Math.round(index * Math.min(12, n - 1) / Math.max(1, n - 1)) || undefined} />)}</div>
      </> : <p className="page-note">Touch a heart to keep a song here.</p>}
      <div className="music-filters" role="group" aria-label="Songs">
        {filters.map(f => <button key={f} type="button" aria-pressed={filter === f}
          onClick={() => f === 'Loved' && (!hasLoved || filter === f) ? go('loved') : setFilter(f)}>{f}</button>)}
      </div>
    </div>
  </>;
}
