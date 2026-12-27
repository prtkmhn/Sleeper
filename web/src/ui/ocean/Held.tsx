import { INSTRUMENTS } from '../../world/ocean/ensemble';
import { useLayoutEffect, useRef } from 'react';
import type { OceanView } from '../../world/ocean/view';
import { everyFrame } from '../../world/pace';
import { guess } from '../ride/kit';
import { Glyph } from '../ride/glyphs';
import './held.css';

export type Holds = { who: number; band: number; to?: number; level: number } | { id: string; level: number };
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Keep the bar in reach when its animal swims up to the edge of the view. */
export function Held({ ride, held }: { ride: OceanView; held: Holds }) {
  const tag = useRef<HTMLDivElement>(null), now = useRef(held);
  now.current = held;
  useLayoutEffect(() => {
    const put = () => {
      const h = now.current, el = tag.current;
      if (!el) return;
      const thing = 'id' in h ? ride.things?.find(t => t.id === h.id) : undefined;
      const p = 'who' in h ? ride.where(h.who) : thing && [thing.x, thing.y];
      el.hidden = !p;
      if (!p) return;
      const w = guess().x1, x = (1 + p[0]) * innerWidth / 2, y = (1 - p[1]) * innerHeight / 2;
      const left = x > w * (el.dataset.side === 'left' ? .42 : .58);
      el.dataset.side = left ? 'left' : 'right';
      const beside = x + (left ? -67 : 67);
      const x0 = clamp(Math.abs(beside - w / 2) < 57 ? w / 2 + (x < w / 2 ? -57 : 57) : beside, 62, w - 62);
      el.style.transform = `translate(${x0}px,${clamp(y, 154, innerHeight - 125)}px)`;
    };
    const subject = now.current;
    const who = 'who' in subject ? subject.who : ride.things?.find(t => t.id === subject.id)?.who ?? null;
    ride.highlight?.(who);
    put(); everyFrame.add(put); return () => { ride.highlight?.(null); everyFrame.delete(put); };
  }, [ride, 'who' in held ? held.who : held.id]);
  const name = 'who' in held ? INSTRUMENTS[held.band] : ride.things?.find(t => t.id === held.id)?.name;
  const other = 'who' in held && held.to !== undefined ? INSTRUMENTS[ride.bandOf(held.to)] : undefined;
  return <div ref={tag} className="ocean-level" role="status">
    <b>{name}{other && ` + ${other}`}</b>
    <svg viewBox="0 0 28 138" width="28" height="138" aria-hidden="true">
      <path d="M9 10l5-5 5 5M9 128l5 5 5-5" />
      <path opacity=".43" d="M14 22V116" />
      <path stroke="var(--on,#ffd98a)" d={`M14 116V${116 - held.level * 47}`} />
      <circle fill="#fff4cd" stroke="none" cx="14" cy={116 - held.level * 47} r="4.5" />
    </svg>
    {held.level < .04 && <small>Silent</small>}
  </div>;
}

const dots = Array.from({ length: 54 }, (_, i) => {
  const t = i / 53;
  return { x: 24 + Math.sin(t * 7 * Math.PI) * (2 + 12 * t), y: 184 - 176 * t, t };
});
const sky = new Set(['move', 'wake', 'ocean', 'skipping']);

/** Small refractions in water, soft cloud in air, facets in ice and sparks at the vents. */
export function TideThread({ ride, value, show, teach }: { ride: OceanView; value: number; show: boolean; teach: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!show) return;
    const put = () => {
      const el = root.current;
      if (!el) return;
      const w = guess().x1, h = innerHeight, { x, y } = ride.lantern;
      const left = x > (el.dataset.side === 'left' ? -.35 : .35);
      el.dataset.side = left ? 'left' : 'right';
      const cx = clamp((1 + x) * innerWidth / 2 + (left ? -1 : 1) * Math.min(112, w * .29), 49, w - 49);
      const cy = clamp((1 - y) * h / 2, h < 510 ? 86 : 140, h - Math.min(240, h * .37));
      el.style.transform = `translate(${cx}px,${cy}px)`;
    };
    put(); everyFrame.add(put); return () => { everyFrame.delete(put); };
  }, [ride, show]);
  const air = sky.has(ride.at), ice = ride.at === 'ice', fire = ride.at === 'fire';
  const y = 184 - value * 176;
  const cx = 24 + Math.sin(value * 7 * Math.PI) * (2 + 12 * value);
  return <div ref={root} className="tide-thread" aria-hidden="true" data-show={show || undefined}>
    <b>Full</b>
    <svg width="48" height="192" viewBox="0 0 48 192">
      {dots.map(({ x, y, t }, i) => <g key={i} opacity={t <= value ? 1 : .52} fill={fire ? '#ffb56e' : air ? '#fff8ed' : '#c5edff'}>
        <g className={t <= value ? 'tide-live' : ''} style={{ animationDelay: `${-i * .082}s` }}>
          {ice ? <path d={`M${x} ${y-3}l2 3-2 3-2-3Z`} /> :
            <ellipse cx={x} cy={y} rx={air ? 5 : 1.45 + .55 * Math.sin(i)} ry={fire ? 2.9 : 1.9} />}
        </g>
      </g>)}
      <circle className="tide-light" cx={cx} cy={y} r="5" fill="#fff1b4" />
    </svg>
    <b>Calm</b>
    {teach && <i><Glyph name="pointer" size={32} /></i>}
  </div>;
}
