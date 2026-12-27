// What every page of the one ocean is made of. The sea is the page: no box, no ring, no line that glows. A few large words lie on the
// water, a thin bow under a word says how much, and at the bottom stand the same five words, always in the same place.
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Glyph, type GlyphName } from '../ride/glyphs';
import { guess, usePause, usePull, useRide, type Box, type PageId } from '../ride/kit';
import './ocean-pages.css';

/** Pages only the ocean has. `music`, `sound`, `time` and `calm` are the four doors; the gear stands behind `gear`. */
export type OceanPageId = 'music' | 'sound' | 'time' | 'calm' | 'gear' | 'worlds' | 'words' | 'mounts' | 'week' | 'night' | 'morning' | 'noise' | 'loved' | 'output' | 'feel';
export type DoorId = 'music' | 'sound' | 'time' | 'calm';
const DOORS: { id: DoorId; label: string; icon: GlyphName }[] = [{ id: 'music', label: 'Music', icon: 'music' }, { id: 'sound', label: 'Sound', icon: 'waves' }, { id: 'time', label: 'Time', icon: 'moon' }, { id: 'calm', label: 'Calm', icon: 'feather' }];

/** The five words. `on`: the door you are behind; touching it again closes it. */
export function Five({ on, onDoor, onClose }: { on?: DoorId; onDoor(id: DoorId): void; onClose?(): void }) {
  const p = usePause();
  return <nav className="five" aria-label="Controls">
    <button type="button" onClick={p.onClick} aria-label={p.label}><Glyph name={p.icon} size={30} /><b>{p.label}</b></button>
    {DOORS.map((d) => <button key={d.id} type="button" aria-current={d.id === on ? 'page' : undefined} onClick={() => d.id === on && onClose ? onClose() : onDoor(d.id)}><Glyph name={d.icon} size={30} /><b>{d.label}</b></button>)}
  </nav>;
}

/** A page: one large word, whatever it is about, a row of smaller words that lead on, and the five words. */
export function Sheet({ title, door, more, children, scroll, bare, five = true, gear }: {
  title: string; /** Which of the five words this page belongs to. */ door?: DoorId;
  /** Small words above the five: what else is behind this door. */ more?: { label: string; onClick(): void; on?: boolean }[];
  children?: ReactNode | ((box: Box) => ReactNode); /** Longer than the screen: it scrolls under the title. */ scroll?: boolean;
  /** The title is only for screen readers. */ bare?: boolean; /** Nothing at the bottom: a breath, a word to let go. */ five?: boolean; /** The small gear in the corner. */ gear?: boolean;
}) {
  const { go, back, close } = useRide(), root = useRef<HTMLDivElement>(null), [box, setBox] = useState(guess);
  useLayoutEffect(() => {
    const el = root.current!, lay = () => {
      const g = guess(), head = el.querySelector<HTMLElement>('.sheet-title')!, foot = el.querySelector<HTMLElement>('.sheet-foot'), top = bare ? g.y0 : head.offsetTop + head.offsetHeight + 14 * g.u, low = foot ? foot.offsetTop - 14 * g.u : g.h - 40 * g.u;
      const next = { ...g, y0: Math.round(top), y1: Math.round(low), x0: 0, x1: g.w };
      setBox((b) => (Object.keys(next) as (keyof Box)[]).every((k) => b[k] === next[k]) ? b : next);
    };
    lay(); addEventListener('resize', lay); void document.fonts?.ready.then(lay); return () => removeEventListener('resize', lay);
  }, [bare, more?.length, five]);
  return <div ref={root} className="page-in ocean-sheet" style={{ '--u': box.u + 'px', '--y0': box.y0 + 'px', '--y1': box.h - box.y1 + 'px' } as CSSProperties}>
    <button type="button" className="sheet-back" aria-label="Back" onClick={back}><Glyph name="chevron-left" size={30} /></button>
    {gear && <button type="button" className="sheet-gear" aria-label="Settings and more" onClick={() => go('gear' as PageId)}><Glyph name="settings" size={26} /></button>}
    <h2 className={bare ? 'sheet-title picker-sr-only' : 'sheet-title'}>{title}</h2>
    <div className={scroll ? 'page-body scroll' : 'page-body'}>{typeof children === 'function' ? children(box) : children}</div>
    {(five || more) && <div className="sheet-foot">
      {more && <div className="also" role="group" aria-label={`More ${title}`}>{more.map((m) => <button key={m.label} type="button" aria-pressed={m.on} onClick={m.onClick}>{m.label}</button>)}</div>}
      {five && <Five on={door} onDoor={(id) => go(id as PageId)} onClose={close} />}
    </div>}
  </div>;
}

/** A thin bow under a word: how much. You pull it to the side, or tap it to turn it off and on again. `value` 0..1, `rest`: where it is as written. */
export function Bow({ name, value, onChange, onDone, wide = 150, says }: { name: string; value: number; onChange(v: number): void; onDone?(): void; wide?: number; says?: string }) {
  const pull = usePull({ value, dir: 'across', length: wide, set: onChange, done: onDone }), n = 24, y = (u: number) => 6 + 7 * Math.sin(Math.PI * u);
  const path = (to: number) => Array.from({ length: n + 1 }, (_, i) => { const u = to * i / n; return `${i ? 'L' : 'M'}${(8 + (wide - 16) * u).toFixed(1)} ${y(u).toFixed(1)}`; }).join('');
  return <span className="bow" data-live={pull.live || undefined} role="slider" tabIndex={0} aria-label={name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)} aria-valuetext={says} style={{ width: wide }} {...pull.on}>
    <svg viewBox={`0 0 ${wide} 22`} width={wide} height={22} aria-hidden="true"><path d={path(1)} className="bow-all" /><path d={path(Math.max(.001, value))} className="bow-is" /><circle cx={8 + (wide - 16) * value} cy={y(value)} r={pull.live ? 8.5 : 6.5} /></svg>
  </span>;
}
/** A large word on the water that you can touch. */
export const Word = ({ children, on, onClick, small, name, style }: { children: ReactNode; on?: boolean; onClick(): void; /** A quiet line under it. */ small?: ReactNode; name?: string; style?: CSSProperties }) =>
  <button type="button" className="word" aria-pressed={on} aria-label={name} onClick={onClick} style={style}><b>{children}</b>{small && <small>{small}</small>}</button>;
