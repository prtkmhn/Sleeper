// What every page of the one ocean is made of. The sea is the page: no box, no ring, no line that glows. A few large words lie on the
// water, a thin bow under a word says how much, and at the bottom stand the same five words, always in the same place.
import { wakeForMix } from '../../state/session';
import { forwardRef, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { Glyph, type GlyphName } from '../ride/glyphs';
import { guess, usePause, usePull, useRide, type Box, type PageId } from '../ride/kit';
import './ocean-pages.css';

/** Pages only the ocean has. `music`, `sound`, `time` and `calm` are the four doors; the gear stands behind `gear`. */
export type OceanPageId = 'music' | 'sound' | 'time' | 'calm' | 'gear' | 'atlas' | 'worlds' | 'words' | 'mounts' | 'week' | 'night' | 'morning' | 'noise' | 'loved' | 'output' | 'feel' | 'voice';
export type DoorId = 'music' | 'sound' | 'time' | 'calm';
const DOORS: { id: DoorId; label: string; icon: GlyphName }[] = [{ id: 'music', label: 'Music', icon: 'music' }, { id: 'sound', label: 'Sound', icon: 'waves' }, { id: 'time', label: 'Time', icon: 'moon' }, { id: 'calm', label: 'Calm', icon: 'feather' }];

/** The five words. `on`: the door you are behind; touching it again closes it. The one you touch turns gold at once, before its page is there. */
export function Five({ on, onDoor, onClose, off }: { on?: DoorId; onDoor(id: DoorId): void; onClose?(): void; /** They are folded away: nothing to touch, nothing to read out. */ off?: boolean }) {
  const p = usePause(), [to, setTo] = useState<DoorId>(), gold = to ?? on;
  useEffect(() => { if (off) setTo(undefined); }, [off]);
  return <nav className="ocean-five-nav" aria-label="Controls" aria-hidden={off || undefined}>
    <button type="button" tabIndex={off ? -1 : 0} onClick={p.onClick} aria-label={p.label}><Glyph name={p.icon} size={30} /><b>{p.label}</b></button>
    {DOORS.map((d) => <button key={d.id} type="button" tabIndex={off ? -1 : 0} aria-current={d.id === gold ? 'page' : undefined} onClick={() => { if (d.id === on && onClose) onClose(); else { setTo(d.id); onDoor(d.id); } }}><Glyph name={d.icon} size={30} /><b>{d.label}</b></button>)}
  </nav>;
}

/** The one small light on the sea: warm, never still, never bright. It breathes by itself, and a touch makes it wider. Everything it does is moved by the graphics chip alone. */
export const Lamp = forwardRef<HTMLButtonElement, { label: string; open?: boolean; hidden?: boolean; onClick(e: MouseEvent<HTMLButtonElement>): void }>(({ label, open, hidden, onClick }, ref) =>
  <button ref={ref} type="button" className="lamp" aria-label={label} aria-expanded={open} aria-hidden={hidden || undefined} data-hidden={hidden || undefined} tabIndex={hidden ? -1 : 0} onClick={onClick}><i /><i /><i /></button>);
Lamp.displayName = 'Lamp';

/** A page: one large word, whatever it is about, a row of smaller words that lead on, and the five words. */
export function Sheet({ title, door, more, children, scroll, bare, five = true, gear, onBack }: {
  title: string; onBack?(): void; /** Which of the five words this page belongs to. */ door?: DoorId;
  /** Small words above the five: what else is behind this door. */ more?: { label: string; onClick(): void; on?: boolean }[];
  children?: ReactNode | ((box: Box) => ReactNode); /** Longer than the screen: it scrolls under the title. */ scroll?: boolean;
  /** The title is only for screen readers. */ bare?: boolean; /** Nothing at the bottom: a breath, a word to let go. */ five?: boolean; /** The small gear in the corner. */ gear?: boolean;
}) {
  const { go, back, close } = useRide(), root = useRef<HTMLDivElement>(null), [box, setBox] = useState(guess);
  useLayoutEffect(() => {
    const el = root.current!, lay = () => {
      const g = guess(), head = el.querySelector<HTMLElement>('.ocean-title')!;
      const arrow = el.querySelector<HTMLElement>('.ocean-back')!;
      const foot = el.querySelector<HTMLElement>('.ocean-foot');
      const top = bare ? g.y0 : Math.max(head.offsetTop + head.offsetHeight, arrow.offsetTop + arrow.offsetHeight) + 14*g.u;
      const low = foot ? foot.offsetTop - 14*g.u : g.h - 40*g.u;
      const next = { ...g, y0: Math.round(top), y1: Math.round(low), x0: 0, x1: g.w };
      setBox((b) => (Object.keys(next) as (keyof Box)[]).every((k) => b[k] === next[k]) ? b : next);
    };
    // A label wrapping onto a new row changes the space above the controls,
    // even if the window itself hasn't changed (fonts, settings, translations).
    const observer = new ResizeObserver(lay);
    el.querySelectorAll('.ocean-title, .ocean-foot').forEach((node) => observer.observe(node));
    lay();
    addEventListener('resize', lay);
    return () => { observer.disconnect(); removeEventListener('resize', lay); };
  }, [bare, more?.length, five]);
  return <div ref={root} className="page-in ocean-sheet" style={{ '--u': box.u + 'px', '--y0': box.y0 + 'px', '--y1': box.h - box.y1 + 'px' } as CSSProperties}>
    <button type="button" className="ocean-back" aria-label="Back" onClick={onBack ?? back}><Glyph name="chevron-left" size={30} /></button>
    {gear && <button type="button" className="ocean-gear" aria-label="Settings and more" onClick={() => go('gear' as PageId)}><Glyph name="settings" size={26} /></button>}
    <h2 id="ocean-heading" className={bare ? 'ocean-title picker-sr-only' : 'ocean-title'}>{title}</h2>
    <div className={scroll ? 'page-body scroll' : 'page-body'} {...(door === 'sound' && WAKES)}>{typeof children === 'function' ? children(box) : children}</div>
    {(five || more) && <div className="ocean-foot">
      {more && <div className="ocean-also" role="group" aria-label={`More ${title}`}>{more.map((m) => <button key={m.label} type="button" aria-pressed={m.on} onClick={m.onClick}>{m.label}</button>)}</div>}
      {five && <Five on={door} onDoor={(id) => go(id as PageId)} onClose={close} />}
    </div>}
  </div>;
}

/** Letting go of a slider is a touch the phone lets us start the music with. Moving it is not. */
const wakes = (e: { target: EventTarget }) => { if ((e.target as Element).closest?.('[role=slider],input[type=range],.level-step,.mix-more,.noise-colours')) wakeForMix(); };
const WAKES = { onPointerUp: wakes, onKeyUp: wakes };

/** Where the thread hangs: a shallow bow, like a line between two posts. */
const hang = (u: number) => 6 + 7 * Math.sin(Math.PI * u);
/** Only the picture of a bow, for something you pull elsewhere: an animal, the rain. */
export function BowLine({ value, wide = 150, rest, live }: { value: number; wide?: number; /** Where it is as written: a small mark on the thread. */ rest?: number; live?: boolean }) {
  const n = 24, at = (u: number) => 8 + (wide - 16) * u, path = (to: number) => Array.from({ length: n + 1 }, (_, i) => `${i ? 'L' : 'M'}${at(to * i / n).toFixed(1)} ${hang(to * i / n).toFixed(1)}`).join('');
  return <svg viewBox={`0 0 ${wide} 22`} width={wide} height={22} aria-hidden="true"><path d={path(1)} className="bow-all" />{rest !== undefined && rest > 0 && rest < 1 && <path d={`M${at(rest).toFixed(1)} ${(hang(rest) - 5).toFixed(1)}v10`} className="bow-rest" />}
    <path d={path(Math.max(.001, value))} className="bow-is" /><circle cx={at(value)} cy={hang(value)} r={live ? 8.5 : 6.5} /></svg>;
}
/** A thin bow under a word: how much. You pull it to the side, or tap it to turn it off and on again. `value` 0..1, `rest`: where it is as written. */
export function Bow({ name, value, onChange, onDone, wide = 150, says, rest }: { name: string; value: number; onChange(v: number): void; onDone?(): void; wide?: number; says?: string; rest?: number }) {
  // A tap turns it off, the next one brings back what it was. Close to the mark it rests on it: as written is easy to find again.
  const was = useRef(value || rest || .5); if (value > .02) was.current = value;
  const snap = (v: number) => rest !== undefined && Math.abs(v - rest) < 5 / wide ? rest : v;
  const pull = usePull({ value, dir: 'across', length: wide - 16, set: (v) => onChange(snap(v)), done: onDone, tap: () => { onChange(value > .02 ? 0 : was.current); } });
  return <span className="bow" data-live={pull.live || undefined} role="slider" tabIndex={0} aria-label={name} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)} aria-valuetext={says} style={{ width: wide }} {...pull.on}><BowLine value={value} wide={wide} rest={rest} live={pull.live} /></span>;
}
/** A large word on the water that you can touch. */
export const Word = ({ children, on, onClick, small, name, style }: { children: ReactNode; on?: boolean; onClick(): void; /** A quiet line under it. */ small?: ReactNode; name?: string; style?: CSSProperties }) =>
  <button type="button" className="ocean-word" aria-pressed={on} aria-label={name} onClick={onClick} style={style}><b>{children}</b>{small && <small>{small}</small>}</button>;
