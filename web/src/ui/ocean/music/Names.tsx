// The names of all songs over the whole ocean, each where it lives. The Music door shows them, and so do two fingers drawn together.
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { STAGE_IDS, stageFor } from '../../../core/stage';
import type { OceanView } from '../../../world/ocean/view';
import { everyFrame } from '../../../world/pace';
import { halfHigh, layNames, type NameAt, type Room } from './laying';
import './music.css';

export function Names({ ride, now, room, back, onSong }: { ride: OceanView; /** The song that plays. */ now: string; room: Room; /** The arrow back stands in the corner: no name under it. */ back?: NameAt; onSong(id: string): void }) {
  // The sixteen, and the places far out as soon as they have a song of their own.
  const [ids] = useState(() => [...STAGE_IDS, ...ride.spots.map((p) => p.song).filter((id) => !STAGE_IDS.includes(id) && stageFor(id)?.id === id)]);
  const refs = useRef(new Map<string, HTMLButtonElement>()), at = useRef({ room, back }); at.current = { room, back };
  useLayoutEffect(() => {
    const names: NameAt[] = ids.map((id) => ({ id, x: 0, y: 0, w: 0, h: 22 })), shown = new Map<string, { x: number; y: number }>(), spots = new Map<string, { x: number; y: number }>();
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    let last = 0, laid = -1e9, wide = '', there = false;
    const put = (ms: number) => {
      const w = innerWidth / 2, h = innerHeight / 2, dt = Math.min(.1, Math.max(0, (ms - last) / 1000)); last = ms;
      if (ms - laid > 120) {
        laid = ms; const { room: r, back: wall } = at.current, key = [innerWidth, innerHeight, document.fonts?.status].join();
        if (key !== wide) { wide = key; for (const n of names) n.w = (refs.current.get(n.id)?.offsetWidth ?? 120) / 2; }
        for (const n of names) n.h = halfHigh(r);
        spots.clear(); for (const p of ride.spots) if (Math.abs(p.x) < 1.4 && Math.abs(p.y) < 1.4) spots.set(p.song, { x: (1 + p.x) * w, y: (1 - p.y) * h });
        // Nor under the sun, where it can be seen: you pull it, and it is bright.
        const { x, y, r: size } = ride.sunAt, sun = { id: '', x: (1 + x) * w, y: (1 - y) * h, w: 0, h: 0 }; sun.w = sun.h = Math.min(40, size * h + 1);
        there = layNames(names, spots, r, [...(wall ? [wall] : []), ...(Math.abs(x) < 1 && Math.abs(y) < 1 ? [sun] : [])], there);
      }
      // They glide to their places and never jump, also when the picture turns under them.
      const k = still.matches ? 1 : 1 - Math.exp(-dt * 10);
      // Half pixels preserve the 44 px hit height in the browser’s transformed rectangles.
      for (const n of names) { let p = shown.get(n.id); if (!p) shown.set(n.id, p = { x: n.x, y: n.y }); p.x += (n.x - p.x) * k; p.y += (n.y - p.y) * k; const el = refs.current.get(n.id); if (el) el.style.transform = `translate(${Math.round(p.x * 2) / 2}px,${Math.round(p.y * 2) / 2}px) translate(-50%,-50%)`; }
    };
    put(performance.now()); everyFrame.add(put); return () => { everyFrame.delete(put); };
  }, [ride, ids, room.x0, room.x1, room.y0, room.y1]);
  return <div className="sea-names" role="group" aria-label="Choose a world" style={{ '--high': halfHigh(room) * 2 + 'px' } as CSSProperties}>{ids.map((id) => <button key={id} type="button" ref={(el) => { if (el) refs.current.set(id, el); else refs.current.delete(id); }} aria-pressed={id === now} onClick={() => onSong(id)}>{stageFor(id)?.name}</button>)}</div>;
}
