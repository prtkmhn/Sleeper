import { tidePosition } from './aside';
import { guess } from '../ride/kit';
import { PLAYERS } from '../../world/ocean/ensemble';
import { useLayoutEffect, useRef } from 'react';
import type { OceanView } from '../../world/ocean/view';
import { everyFrame } from '../../world/pace';
import type { Holds } from './Held';
import './animal-names.css';

/** One label per sound, including one for a whole school. Keep the word
 * beneath a visible member and let the touched animal use its own bar. */
export function AnimalNames({ ride, held, open, always, hidden, thread, quiet }: {
  ride: OceanView; held: Holds | null; open: boolean; always: boolean; hidden: boolean; thread: boolean;
  /** Still learning the first moves: names do not all come by themselves. */ quiet?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null), state = useRef({ held, open, always, hidden, thread, quiet });
  state.current = { held, open, always, hidden, thread, quiet };
  useLayoutEffect(() => {
    const node = root.current!, spans = new Map<string, HTMLSpanElement>();
    let sea = '', until = 0, left = false;
    const draw = (ms: number) => {
      if (sea !== ride.at) {
        if (!ride.labels?.length) return;
        sea = ride.at; until = ms + 8000;
      }
      const { held, open, always, hidden, thread, quiet } = state.current;
      const wire = !hidden && thread && tidePosition(innerWidth, innerHeight, guess().x1, ride.lantern, left);
      left = wire && wire.left;
      const visible = !hidden && (!!held || open || always || (!quiet && ms < until));
      node.style.opacity = visible ? '1' : '0';
      if (!visible) return;
      const w = innerWidth, h = innerHeight, used: [number, number][] = [];
      const seen = new Set<string>();
      const lx = (1 + ride.lantern.x) * w / 2;
      const sun = ride.sunAt, sx = (1 + sun.x) * w / 2, sy = (1 - sun.y) * h / 2;
      const radius = Math.max(sun.r * h * .75, 30);
      const candidates = ride.labels ?? [];
      // First look directly under every school member. Only displace a
      // word if we found no clear space anywhere in that school.
      for (let pass = 0; pass < 2; pass++) for (const t of candidates) {
        if (seen.has(t.id)) continue;
        if (held && ('id' in held ? t.id === held.id : t.who === held.who || t.id === 'player-' + PLAYERS[held.band])) continue;
        const ax = (1 + t.x) * w / 2;
        let x = Math.max(45, Math.min(w - 45, ax));
        let y = (1 - t.y + t.r) * h / 2 + 9;
        if (y < 80 || y > h - (open ? Math.min(270, h * .45) : 72)) continue;
        const conflicts = () =>
          (Math.abs(x - lx) < 58 && y > h * .50) ||
          (wire && Math.abs(x - wire.x) < 74 && Math.abs(y + 9 - wire.y) < wire.half + 16) ||
          (Math.abs(x - sx) < radius + 42 && y > sy - radius - 20 && y < sy + radius + 28) ||
          used.some(([a,b]) => Math.abs(a-x) < 84 && Math.abs(b-y) < 21);
        if (conflicts()) {
          if (pass === 0) continue;
          const start = y;
          for (const dy of [0, 21, -21, 42, -42, -64, 64]) {
            y = start + dy;
            for (const dx of [0,-24,24,-48,48,-66,66]) {
              x = Math.max(45, Math.min(w - 45, ax + dx));
              if (!conflicts()) break;
            }
            if (!conflicts()) break;
          }
          if (conflicts() || y < 80 || y > h - (open ? Math.min(270, h * .45) : 72)) continue;
        }
        used.push([x,y]);
        let label = spans.get(t.id);
        if (!label) {
          label = document.createElement('span');
          spans.set(t.id, label);
          node.appendChild(label);
        }
        seen.add(t.id);
        if (label.textContent !== t.name) label.textContent = t.name;
        label.style.transform = 'translate(' + x + 'px,' + y + 'px) translateX(-50%)';
        label.style.opacity = '1';
      }
      for (const [id, el] of spans) if (!seen.has(id)) el.style.opacity = '0';
    };
    draw(performance.now()); everyFrame.add(draw);
    return () => { everyFrame.delete(draw); node.replaceChildren(); };
  }, [ride]);
  return <div aria-hidden="true" ref={root} className="animal-names" />;
}
