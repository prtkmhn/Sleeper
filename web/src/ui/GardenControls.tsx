import { useEffect, useState } from 'react';
import { BAND_FEEL, BANDS, type Band } from '../core/garden';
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
      {b('prev', 'Previous sound in this world', onPrev, <svg viewBox="0 0 24 24">{ICON.prev}</svg>)}
      {b('timer', timerText ? `Timer, ${timerText} left` : 'Set a timer', onTimer, (
        <svg viewBox="0 0 36 36" className="tring">
          <circle cx="18" cy="18" r="15" className="track" />
          {timerFrac > 0 && <circle cx="18" cy="18" r="15" className="fill" strokeDasharray={`${C * timerFrac} ${C}`} transform="rotate(-90 18 18)" />}
          <text x="18" y="21.5">{timerText || '∞'}</text>
        </svg>
      ))}
      {b('play', playing ? 'Pause' : 'Play', onToggle, <svg viewBox="0 0 24 24">{playing ? ICON.pause : ICON.play}</svg>, true)}
      {b('mix', 'Mix', onMix, <svg viewBox="0 0 24 24">{ICON.mix}</svg>)}
      {b('next', 'Next sound in this world', onNext, <svg viewBox="0 0 24 24">{ICON.next}</svg>)}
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


const STEPS = [
  { cls: 'draw', text: 'Draw on the water to play a melody' },
  { cls: 'side', text: 'Flick sideways for another sound' },
  { cls: 'down', text: 'Flick down to sink toward sleep' },
  { cls: 'circle', text: 'Circle the glow to add five minutes' },
  { cls: 'hold', text: 'Hold still to open the menu' },
  { cls: 'up', text: 'Drag a fish up to hear more of its part' },
  { cls: 'tilt', text: 'Tilt your phone to look around' },
];
export function GhostGuide({ onDone, withTilt }: { onDone: () => void; withTilt: boolean }) {
  const steps = withTilt ? STEPS : STEPS.slice(0, -1);
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = window.setTimeout(() => (i + 1 < steps.length ? setI(i + 1) : onDone()), 2450);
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
