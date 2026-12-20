// The precise controls that float in the water: a dock of glass bubbles, a sonar depth gauge, a timer ring you
// drag round, light cords you pull for the mix, a ghost finger that shows each gesture, and the name card that
// rises when you arrive in a new part of the sea. Nothing here looks like a web form.
import { useEffect, useRef, useState } from 'react';
import { BAND_FEEL, BANDS, type Band } from '../core/garden';
import type { LayerName } from '../core/types';

// ---------------------------------------------------------------- the bubble dock

const ICON = {
  prev: <path d="M14.5 6.5 9 12l5.5 5.5" />,
  next: <path d="M9.5 6.5 15 12l-5.5 5.5" />,
  play: <path d="M9 6.8v10.4L17.2 12Z" fill="currentColor" stroke="none" />,
  pause: <><path d="M9.2 7v10" /><path d="M14.8 7v10" /></>,
  mix: <><path d="M7 4v8" /><circle cx="7" cy="15" r="2.2" /><path d="M7 17.2V20" /><path d="M17 4v3" /><circle cx="17" cy="9.2" r="2.2" /><path d="M17 11.4V20" /></>,
};

export function Dock({ playing, timerFrac, timerText, onPrev, onToggle, onNext, onTimer, onMix }: {
  playing: boolean; timerFrac: number; timerText: string;
  onPrev: () => void; onToggle: () => void; onNext: () => void; onTimer: () => void; onMix: () => void;
}) {
  const b = (id: string, label: string, run: () => void, body: React.ReactNode, big = false) => (
    <button key={id} className={`bubble ${big ? 'big' : ''} b-${id}`} aria-label={label}
      onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); run(); }}>
      <i className="sheen" />{body}
    </button>
  );
  const C = 2 * Math.PI * 15;
  return (
    <nav className="dock" aria-label="Controls">
      {b('prev', 'Previous sound at this depth', onPrev, <svg viewBox="0 0 24 24">{ICON.prev}</svg>)}
      {b('timer', timerText ? `Timer, ${timerText} left` : 'Set a timer', onTimer, (
        <svg viewBox="0 0 36 36" className="tring">
          <circle cx="18" cy="18" r="15" className="track" />
          {timerFrac > 0 && <circle cx="18" cy="18" r="15" className="fill" strokeDasharray={`${C * timerFrac} ${C}`} transform="rotate(-90 18 18)" />}
          <text x="18" y="21.5">{timerText || '∞'}</text>
        </svg>
      ))}
      {b('play', playing ? 'Pause' : 'Play', onToggle, <svg viewBox="0 0 24 24">{playing ? ICON.pause : ICON.play}</svg>, true)}
      {b('mix', 'Mix', onMix, <svg viewBox="0 0 24 24">{ICON.mix}</svg>)}
      {b('next', 'Next sound at this depth', onNext, <svg viewBox="0 0 24 24">{ICON.next}</svg>)}
    </nav>
  );
}

// ---------------------------------------------------------------- the sonar depth gauge

export function SonarGauge({ band, realmName, onPick }: { band: Band; realmName: string; onPick: (b: Band) => void }) {
  const i = BANDS.indexOf(band);
  return (
    <nav className="sonar" aria-label="Depth">
      <div className="sonar-track">
        {BANDS.map((b, k) => (
          <button key={b} className={`sonar-mark ${k === i ? 'on' : ''}`} style={{ top: `${(k / (BANDS.length - 1)) * 100}%` }}
            aria-label={`${BAND_FEEL[b]} depth`} aria-current={k === i}
            onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onPick(b); }}>
            <span>{BAND_FEEL[b]}</span><i />
          </button>
        ))}
        <div className="sonar-sub" style={{ top: `${(i / (BANDS.length - 1)) * 100}%` }}>
          <b /><b /><b />
        </div>
      </div>
      <p className="sonar-realm">{realmName}</p>
      <p className="sonar-m">{[8, 22, 45, 80][i]} m</p>
    </nav>
  );
}

// ---------------------------------------------------------------- the timer ring

const QUICK = [15, 30, 60, 90];
const MAX = 120;

export function TimerDial({ minutes, running, onSet, onOff, onClose }: {
  minutes: number; running: boolean; onSet: (m: number) => void; onOff: () => void; onClose: () => void;
}) {
  const [m, setM] = useState(Math.max(5, Math.min(MAX, minutes || 30)));
  const ring = useRef<SVGSVGElement>(null);
  const drag = useRef(false);
  const last = useRef(m);
  const fromPointer = (e: React.PointerEvent) => {
    const r = ring.current!.getBoundingClientRect();
    const a = Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) + Math.PI / 2;
    const f = ((a / (2 * Math.PI)) % 1 + 1) % 1;
    let v = Math.max(5, Math.round((f * MAX) / 5) * 5);
    // don't jump across the top: hold at the ends
    if (last.current >= 100 && v <= 20) v = MAX;
    if (last.current <= 20 && v >= 100) v = 5;
    if (v !== last.current) navigator.vibrate?.(4);
    last.current = v;
    setM(v);
  };
  const R = 96, C = 2 * Math.PI * R, f = m / MAX;
  const knob = [120 + R * Math.sin(f * 2 * Math.PI), 120 - R * Math.cos(f * 2 * Math.PI)];
  return (
    <div className="pane" onClick={onClose} role="dialog" aria-label="Timer">
      <div className="pane-body" onClick={(e) => e.stopPropagation()}>
        <svg ref={ring} viewBox="0 0 240 240" className="dial"
          onPointerDown={(e) => { drag.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); fromPointer(e); }}
          onPointerMove={(e) => { if (drag.current) fromPointer(e); }} onPointerUp={() => { drag.current = false; }}>
          {Array.from({ length: 24 }, (_, k) => {
            const a = (k / 24) * 2 * Math.PI, long = k % 6 === 0;
            return <line key={k} x1={120 + 112 * Math.sin(a)} y1={120 - 112 * Math.cos(a)} x2={120 + (long ? 104 : 108) * Math.sin(a)} y2={120 - (long ? 104 : 108) * Math.cos(a)} className="tick" />;
          })}
          <circle cx="120" cy="120" r={R} className="track" />
          <circle cx="120" cy="120" r={R} className="fill" strokeDasharray={`${C * f} ${C}`} transform="rotate(-90 120 120)" />
          <circle cx={knob[0]} cy={knob[1]} r="13" className="knob" />
          <text x="120" y="118" className="big">{m}</text>
          <text x="120" y="146" className="small">minutes</text>
        </svg>
        <p className="pane-hint">Drag round the ring · 5 minute steps</p>
        <div className="chips">
          {QUICK.map((q) => (
            <button key={q} className={`chip ${q === m ? 'on' : ''}`} onClick={() => { setM(q); last.current = q; }}>{q}</button>
          ))}
        </div>
        <div className="pane-actions">
          <button className="glass" onClick={() => { onOff(); onClose(); }}>{running ? 'No timer' : 'Play on'}</button>
          <button className="glass primary" onClick={() => { onSet(m); onClose(); }}>Start {m} min</button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- the light cords (mix)

export interface Cord { id: string; label: string; value: number; max: number; set: (v: number) => void }

export function MixCords({ cords, colour, onMore, onClose }: { cords: Cord[]; colour: string; onMore: () => void; onClose: () => void }) {
  return (
    <div className="pane cords-pane" onClick={onClose} role="dialog" aria-label="Mix">
      <div className="cords" onClick={(e) => e.stopPropagation()} style={{ ['--glow' as string]: colour }}>
        {cords.map((c) => <LightCord key={c.id} cord={c} />)}
      </div>
      <p className="pane-hint">Pull a light down to bring it up</p>
      <div className="pane-actions" onClick={(e) => e.stopPropagation()}>
        <button className="glass" onClick={onMore}>Every layer</button>
        <button className="glass primary" onClick={onClose}>Done</button>
      </div>
    </div>
  );
}

function LightCord({ cord }: { cord: Cord }) {
  const el = useRef<HTMLDivElement>(null);
  const drag = useRef(false);
  const f = Math.max(0, Math.min(1, cord.value / cord.max));
  const fromPointer = (e: React.PointerEvent) => {
    const r = el.current!.getBoundingClientRect();
    const v = Math.max(0, Math.min(1, (e.clientY - r.top - 18) / (r.height - 36)));
    cord.set(Math.round(v * cord.max * 100) / 100);
  };
  return (
    <div className="cord" ref={el} role="slider" aria-label={cord.label} aria-valuemin={0} aria-valuemax={cord.max} aria-valuenow={cord.value} tabIndex={0}
      onKeyDown={(e) => {
        const step = cord.max / 20;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') cord.set(Math.min(cord.max, cord.value + step));
        if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') cord.set(Math.max(0, cord.value - step));
      }}
      onPointerDown={(e) => { drag.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); fromPointer(e); }}
      onPointerMove={(e) => { if (drag.current) fromPointer(e); }} onPointerUp={() => { drag.current = false; }}>
      <i className="wire" style={{ height: `calc(18px + (100% - 36px) * ${f})` }} />
      <b className="bulb" style={{ top: `calc(18px + (100% - 36px) * ${f})`, ['--f' as string]: f }} />
      <span>{cord.label}</span>
    </div>
  );
}

/** The mode's loudest layers, the ones worth a cord of their own. */
export function topLayers(layers: Partial<Record<LayerName, number>>, n = 4): LayerName[] {
  return (Object.entries(layers) as [LayerName, number][]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
}

// ---------------------------------------------------------------- the ghost finger

const STEPS: { cls: string; text: string }[] = [
  { cls: 'tap', text: 'Tap the water to play or pause' },
  { cls: 'down', text: 'Swipe down to sink deeper, toward sleep' },
  { cls: 'up', text: 'Swipe up to rise toward focus' },
  { cls: 'side', text: 'Swipe sideways for another sound at this depth' },
  { cls: 'circle', text: 'Circle the glow: each loop adds 5 minutes' },
  { cls: 'draw', text: 'Draw on the water to play notes' },
  { cls: 'up', text: 'Drag up or down on the glow for the volume' },
  { cls: 'hold', text: 'Each group of animals plays a part of the music, and lights up with its notes' },
  { cls: 'up', text: 'Drag an animal up or down: its part louder or softer' },
  { cls: 'side', text: 'Drag an animal sideways: its part higher or lower' },
  { cls: 'tap', text: 'Tap an animal to hush its part; pinch or scroll on it for busier or calmer' },
  { cls: 'hold', text: 'Hold still for everything else' },
  { cls: 'tilt', text: 'Tilt your phone to look around' },
];

export function GhostGuide({ onDone, withTilt }: { onDone: () => void; withTilt: boolean }) {
  const steps = withTilt ? STEPS : STEPS.slice(0, -1);
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = window.setTimeout(() => (i + 1 < steps.length ? setI(i + 1) : onDone()), 3200);
    return () => window.clearTimeout(t);
  }, [i, steps.length, onDone]);
  const s = steps[i];
  return (
    <div className="ghost" onClick={() => (i + 1 < steps.length ? setI(i + 1) : onDone())} role="dialog" aria-label="How to use the water">
      <div className={`ghost-stage g-${s.cls}`} key={i}>
        <i className="g-glow" />
        {s.cls === 'circle' && <svg className="g-path" viewBox="0 0 200 200"><circle cx="100" cy="100" r="62" /></svg>}
        {s.cls === 'draw' && <svg className="g-path" viewBox="0 0 200 200"><path d="M30 120 C 60 60, 90 160, 120 90 S 170 70, 180 110" /></svg>}
        {s.cls === 'tilt' ? <i className="g-phone" /> : <i className="g-finger"><b /></i>}
      </div>
      <p className="ghost-text" key={`t${i}`}>{s.text}</p>
      <div className="ghost-dots">{steps.map((_, k) => <b key={k} className={k === i ? 'on' : ''} />)}</div>
      <button className="glass" onClick={(e) => { e.stopPropagation(); onDone(); }}>Got it</button>
    </div>
  );
}

/** A small shell in the corner that plays the guide again. */
export function ShellButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="shell" aria-label="Show the gestures again" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onClick(); }}>
      <svg viewBox="0 0 24 24"><path d="M12 3.5c-4.6 0-8.2 4.1-8.2 8.6 0 2.6 1.2 4.6 2.9 5.9l1.5 2.5h7.6l1.5-2.5c1.7-1.3 2.9-3.3 2.9-5.9 0-4.5-3.6-8.6-8.2-8.6Z" /><path d="M12 3.5v16.9M8.1 5l1.6 15.3M15.9 5l-1.6 15.3M5.1 8.4l3.4 11.5M18.9 8.4l-3.4 11.5" /></svg>
    </button>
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
