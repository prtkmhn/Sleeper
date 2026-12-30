// The worlds, under the thumb: they rise with the five words. One row, round pictures, the one you are in ringed in gold in the middle.
// Swipe for the others, touch one and you are there. "All worlds" opens the page where all of them stand side by side.
import { useLayoutEffect, useRef } from 'react';
import { WORLDS, worldName } from './go';
import { worldPic } from './worldPic';
import './worlds.css';

/** `open`: the shelf is up. `at`: the world you are in. */
export function WorldShelf({ open, at, onWorld, onAll }: { open: boolean; at: string; onWorld(id: string): void; onAll(): void }) {
  const row = useRef<HTMLDivElement>(null);
  // It comes up with your own world in the middle.
  useLayoutEffect(() => {
    if (!open) return;
    const el = row.current!, own = el.querySelector<HTMLElement>('[aria-current]');
    if (own) el.scrollLeft = own.offsetLeft + own.offsetWidth / 2 - el.clientWidth / 2;
  }, [open, at]);
  return <div className="world-shelf" role="group" aria-label="Worlds" aria-hidden={!open || undefined}>
    <p><span>Worlds</span><button type="button" tabIndex={open ? 0 : -1} onClick={onAll}>See all {WORLDS.length}</button></p>
    <div ref={row} className="world-row">{WORLDS.map((id) => <button key={id} type="button" tabIndex={open ? 0 : -1} className="world-orb" data-world={id}
      aria-current={id === at ? 'location' : undefined} aria-label={id === at ? `${worldName(id)}, you are here` : `Go to ${worldName(id)}`} onClick={() => onWorld(id)}>
      {open && <img src={worldPic(id)} alt="" width="58" height="58" draggable={false} />}<b>{worldName(id)}</b>
    </button>)}</div>
  </div>;
}
