import { useEffect, useRef } from 'react';
import type { OceanView } from '../../world/ocean/view';
import { everyFrame } from '../../world/pace';
import { guess } from '../ride/kit';
import { BowLine } from './kit';

/** What a finger holds: an animal, and the one it is led to; or a thing of the sea. */
export type Holds = { who: number; band: number; to?: number; level: number } | { id: string; level: number };
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Its name beside it, and a thin bow that says how much. It goes where the picture goes, and stands on the side where there is room. */
export function Held({ ride, held }: { ride: OceanView; held: Holds }) {
  const tag = useRef<HTMLDivElement>(null), now = useRef(held), side = useRef(''); now.current = held;
  useEffect(() => {
    const put = () => {
      const h = now.current, w = innerWidth, high = innerHeight, x1 = guess().x1, thing = 'id' in h ? ride.things?.find((t) => t.id === h.id) : undefined, p = 'who' in h ? ride.where(h.who) : thing && [thing.x, thing.y] as const, el = tag.current;
      if (!p || !el) return;
      const x = (1 + p[0]) * w / 2, to = x > x1 * (side.current === 'left' ? .40 : .54) ? 'left' : 'right'; if (to !== side.current) el.dataset.side = side.current = to;
      el.style.transform = `translate(${clamp(x, to === 'left' ? 200 : 6, to === 'left' ? x1 - 6 : x1 - 200).toFixed(1)}px,${clamp((1 - p[1]) * high / 2, 76, high - 150).toFixed(1)}px)`;
    };
    put(); everyFrame.add(put); return () => { everyFrame.delete(put); };
  }, [ride]);
  const name = 'who' in held ? ride.heard[held.band]?.name : ride.things?.find((t) => t.id === held.id)?.name, met = 'who' in held && held.to !== undefined ? ride.heard[ride.bandOf(held.to)]?.name : undefined;
  return <div ref={tag} className="ocean-tag" data-side="right" role="status">{name && <b>{name}{met && ` and ${met.toLowerCase()}`}</b>}<span className="bow-line"><BowLine value={held.level / 2} rest={.5} live wide={132} /></span>{held.level < .04 && <small>silent</small>}</div>;
}
