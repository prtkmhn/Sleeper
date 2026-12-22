import { everyFrame } from '../world/pace';
import { useEffect, useRef, useState } from 'react';

export function Dock({ playing, timerText, onToggle, onTimer, onSounds, onTools }: {
  playing: boolean; timerText: string; onToggle(): void; onTimer(): void; onSounds(): void; onTools(): void;
}) {
  const [long, setLong] = useState(0);
  useEffect(() => () => clearTimeout(long), [long]);
  return <nav className="dock" aria-label="Controls">
    <button className="bubble" title="Hold for tools" aria-label="Sounds" onClick={onSounds}
      onPointerDown={() => setLong(window.setTimeout(onTools, 600))}
      onPointerUp={() => setLong(0)} onPointerCancel={() => setLong(0)} onPointerLeave={() => setLong(0)}
      onContextMenu={e => e.preventDefault()}>
      <svg viewBox="0 0 24 24" aria-hidden="true">{Array.from({length:9}, (_,i) =>
        <circle key={i} cx={5+7*(i%3)} cy={5+7*Math.floor(i/3)} r="1.65" fill="currentColor" stroke="none"/>)}</svg>
      Sounds
    </button>
    <button className="bubble big" aria-label={playing ? 'Pause' : 'Play'} onClick={onToggle}>
      <svg viewBox="0 0 24 24" aria-hidden="true">{playing
        ? <path d="M8.5 5v14m7-14v14" strokeWidth="3.3"/>
        : <path fill="currentColor" d="M6.5 4v16L20 12Z"/>}</svg>
    </button>
    <button className="bubble" onClick={onTimer} aria-label={timerText ? 'Timer, '+timerText : 'Timer'}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2.5a9.5 9.5 0 1 0 8.5 13A9 9 0 0 1 13 2.5Z"/></svg>
      {timerText || 'Timer'}
    </button>
  </nav>;
}

/** The whole instrument, in the order it is taught. The water suggests the first one you have not used yet. */
export const STEPS = [
  { id:'tap', cls:'tap', text:'Tap an animal. It plays for you.' },
  { id:'lead', cls:'draw', text:'Hold and slide. It follows you.' },
  { id:'tide', cls:'side', text:'Slide the glowing line: calm to full.' },
  { id:'swipe', cls:'flick', text:'Swipe for the next song.' },
] as const;
export type Step = (typeof STEPS)[number]['id'];

const TIDE_W = 400;
/** The water line at x: still on the calm side, rolling on the full side. */
const tideY = (x: number, t: number) => 22 - (1.2 + 9 * (x / TIDE_W) ** 1.4) * Math.sin(x * .052 - t * .0011) - 1.2 * Math.sin(x * .021 + t * .0007);

/** One thin line of water with a drop of light on it. Slide it from calm to full. */
export function Tide({ value, onChange }: { value: number; onChange(v: number): void }) {
  const root = useRef<HTMLDivElement>(null), line = useRef<SVGPathElement>(null), lit = useRef<SVGPathElement>(null), drop = useRef<SVGGElement>(null);
  const goal = useRef(value), shown = useRef(value);
  goal.current = value;
  useEffect(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    let last = 0;
    const draw = (now: number) => {
      const t = still.matches ? 0 : now;
      shown.current += (goal.current - shown.current) * (1 - Math.exp(-Math.min(100, now - last) / 90)); last = now;
      const at = 14 + shown.current * (TIDE_W - 28);
      const to = (end: number) => {
        let d = 'M0 ' + tideY(0, t).toFixed(1);
        for (let x = 8; x < end; x += 8) d += 'L' + x + ' ' + tideY(x, t).toFixed(1);
        return d + 'L' + end.toFixed(1) + ' ' + tideY(end, t).toFixed(1);
      };
      line.current?.setAttribute('d', to(TIDE_W));
      lit.current?.setAttribute('d', to(at));
      drop.current?.setAttribute('transform', `translate(${at.toFixed(1)} ${tideY(at, t).toFixed(1)})`);
    };
    draw(0);
    everyFrame.add(draw);
    return () => { everyFrame.delete(draw); };
  }, []);
  const set = (v: number) => onChange(Math.max(0, Math.min(1, v)));
  const slide = (e: React.PointerEvent) => {
    const r = root.current!.getBoundingClientRect(), pad = 14 * r.width / TIDE_W;
    set((e.clientX - r.left - pad) / (r.width - 2 * pad));
  };
  // A thumb pushes the drop from wherever it lands, a little further than it moves itself, so both ends are in reach.
  const thumb = useRef<{ x: number; from: number; moved: boolean }>();
  return <div ref={root} className="tide" role="slider" tabIndex={0} aria-label="Tide, calm to full"
    aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}
    onPointerDown={(e) => {
      e.currentTarget.setPointerCapture(e.pointerId);
      thumb.current = e.pointerType === 'mouse' ? undefined : { x: e.clientX, from: value, moved: false };
      if (!thumb.current) slide(e);
    }}
    onPointerMove={(e) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
      const t = thumb.current;
      if (!t) { slide(e); return; }
      t.moved ||= Math.abs(e.clientX - t.x) > 6;
      if (t.moved) set(t.from + 1.25 * (e.clientX - t.x) / root.current!.clientWidth);
    }}
    onPointerUp={(e) => { if (thumb.current && !thumb.current.moved) slide(e); }}
    onKeyDown={(e) => {
      const by = { ArrowRight: .05, ArrowUp: .05, ArrowLeft: -.05, ArrowDown: -.05 }[e.key];
      if (!by) return;
      e.preventDefault(); e.stopPropagation();
      set(value + by);
    }}>
    <svg viewBox={`0 0 ${TIDE_W} 44`} aria-hidden="true">
      <path ref={line} className="tide-line" /><path ref={lit} className="tide-lit" />
      <g ref={drop}><circle r="13" className="tide-halo" /><circle r="5.5" className="tide-drop" /></g>
    </svg>
    <span>calm</span><span>full</span>
  </div>;
}
export function GhostGuide({ onDone }: { onDone: () => void }) {
  const steps = STEPS;
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = window.setTimeout(() => (i + 1 < steps.length ? setI(i + 1) : onDone()), 2450);
    return () => window.clearTimeout(t);
  }, [i, steps.length, onDone]);
  const s = steps[i];
  return (
    <div className="ghost" onClick={() => (i + 1 < steps.length ? setI(i + 1) : onDone())} role="dialog" aria-label="How to use the water">
      <div className={`ghost-stage g-${s.cls}`} key={i}>
        {s.cls === 'draw' && <svg className="g-path" viewBox="0 0 200 200"><path d="M30 120 C 60 60, 90 160, 120 90 S 170 70, 180 110" /></svg>}
        <i className="g-finger"><b /></i>
      </div>
      <p className="ghost-text" key={`t${i}`}>{s.text}</p>
      <div className="ghost-dots">{steps.map((_, k) => <b key={k} className={k === i ? 'on' : ''} />)}</div>
      <button className="glass" onClick={(e) => { e.stopPropagation(); onDone(); }}>Got it</button>
    </div>
  );
}
// ---------------------------------------------------------------- the name card

export function ZoneCard({ name, feel, line, stamp }: { name: string; feel: string; line?: string; stamp: number }) {
  if (!stamp) return null;
  return (
    <div className={`zone ${line ? 'era' : ''}`} key={stamp} aria-live="polite">
      <i />
      <h2>{name}</h2>
      <p>{feel}</p>
      {line && <blockquote>{line}</blockquote>}
    </div>
  );
}

/** A world picked on the ocean map: every song that lives there and why, and a way to grow another from them. */
export function WorldCard({ name, songs, current, onPick, onGrow, onDive, onClose }: {
  name: string; songs: { id: string; name: string; why: string }[]; current: string;
  onPick: (id: string) => void; onGrow: () => void; onDive: () => void; onClose: () => void;
}) {
  return (
    <section className="world-card" aria-label={`${name}: ${songs.length} soundscapes`}>
      <header>
        <h2>{name}</h2>
        <p>{songs.length} soundscapes live here</p>
        <button type="button" className="wc-x" aria-label="Close" onClick={onClose}>×</button>
      </header>
      <ol>
        {songs.map((s) => (
          <li key={s.id}>
            <button type="button" className={s.id === current ? 'on' : ''} onClick={() => onPick(s.id)}>
              <b>{s.name}</b><span>{s.why}</span>
            </button>
          </li>
        ))}
      </ol>
      <footer>
        <button type="button" onClick={onGrow}>Grow another from these</button>
        <button type="button" className="go" onClick={onDive}>Dive in</button>
      </footer>
    </section>
  );
}
