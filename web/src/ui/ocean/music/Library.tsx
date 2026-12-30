import { useEffect, useRef, useState } from 'react';
import { toggleFavorite, useSettings } from '../../../state/store';
import { Glyph } from '../../ride/glyphs';
import { useRide } from '../../ride/kit';
import type { World } from './more-songs';
import { AddSong, OwnTools } from './AddSong';
import { axis } from './wheel';

export const filters = ['This World', 'Loved', 'All'] as const;
export type Filter = typeof filters[number];

export function Filters({ value, select, counts }: { value: Filter; select(f: Filter): void; /** How many songs each holds. */ counts: Record<Filter, number> }) {
  return <div className="music-filters" role="group" aria-label="Songs">
    {filters.map(f => <button key={f} type="button" aria-pressed={value === f} aria-label={`${f}, ${counts[f]} ${counts[f] === 1 ? 'song' : 'songs'}`} onClick={() => select(f)}><b>{f}</b><small>{counts[f]}</small></button>)}
  </div>;
}

/** Remember the last list position for each filter during this visit to Music. */
export function Library({ sections, sea, selected, pick, dismiss, scroll }: {
  sections: World[]; sea: Set<string>; selected: string; pick(id: string, filter: Filter): void;
  dismiss(): void; scroll: Partial<Record<Filter, number>>;
}) {
  const { go } = useRide(), { favorites } = useSettings();
  const [filter, setFilter] = useState<Filter>('All');
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = list.current!;
    el.scrollTop = scroll[filter] ?? 0;
    if (scroll[filter] === undefined) el.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'center' });
    el.focus({ preventScroll: true });
  }, [filter, scroll]);

  // Let the browser scroll long lists natively. Only a pull from the very
  // top can close it. A downward swipe on the heading always works.
  useEffect(() => {
    const el = list.current!.closest<HTMLElement>('.ocean-sheet')!;
    let start: Touch | undefined, vertical = false;
    const down = (e: TouchEvent) => {
      vertical = false;
      start = e.touches.length === 1 && (!list.current?.contains(e.target as Node) || list.current.scrollTop <= 0)
        ? e.touches[0] : undefined;
    };
    const move = (e: TouchEvent) => {
      if (!start) return;
      const dx = e.touches[0].clientX - start.clientX, dy = e.touches[0].clientY - start.clientY;
      if (dy < -6 || !vertical && axis(dx, dy) === 'x') start = undefined;
      else if (dy > 7) vertical = true;
    };
    const up = (e: TouchEvent) => {
      if (start && vertical && e.changedTouches[0].clientY - start.clientY > 58) dismiss();
      start = undefined;
    };
    el.addEventListener('touchstart', down, { passive: true });
    el.addEventListener('touchmove', move, { passive: true });
    el.addEventListener('touchend', up, { passive: true });
    return () => {
      el.removeEventListener('touchstart', down);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', up);
    };
  }, [dismiss]);
  const loved = new Set(favorites);
  const every = sections.flatMap(w => w.songs.map(s => s.id));
  const counts = { 'This World': every.filter(id => sea.has(id)).length, Loved: every.filter(id => loved.has('m:' + id)).length, All: every.length };
  // Yours stands there also while it is empty: that is where your own songs come to.
  const shownSections = sections.some(w => w.world === 'mine') ? sections : [...sections, { world: 'mine', name: 'Yours', songs: [] }];
  const rows = shownSections.map(({ world, name, songs }) => {
    const shown = songs.filter(({ id }) => filter === 'All' || (filter === 'This World' ? sea.has(id) : loved.has('m:' + id)));
    const mine = world === 'mine' && filter === 'All';
    return shown.length || mine ? <section key={world} aria-label={name}>
      <h3>{name}</h3>
      <ul>{shown.map(({ id, name }) =>
        <li key={id}>
          <button type="button" aria-current={selected === id ? true : undefined} onClick={() => pick(id, filter)}>{name}</button>
          <button type="button" aria-label={'Love ' + name} aria-pressed={loved.has('m:' + id)} onClick={() => toggleFavorite('m:' + id)}>
            <Glyph name="heart" size={22} solid={loved.has('m:' + id)} />
          </button>
          {world === 'mine' && <OwnTools id={id} />}
        </li>)}</ul>
      {mine && <AddSong />}
    </section> : null;
  });
  return <>
    <div className="music-library" ref={list} tabIndex={-1} role="region" aria-label="Song library"
      onScroll={e => { scroll[filter] = e.currentTarget.scrollTop; }}>
      {filter === 'All' && <AddSong />}
      {rows.some(Boolean) ? rows : <p className="page-note">Touch a heart beside a song to keep it here.</p>}
      {filter === 'Loved' && <button type="button" className="ocean-word" onClick={() => go('loved')}>Loved recordings</button>}
    </div>
    <div className="library-bottom"><Filters value={filter} select={setFilter} counts={counts} /></div>
  </>;
}
