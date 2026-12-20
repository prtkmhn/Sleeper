import { Close, Pause, Play, Sliders, Timer } from './icons';
import type { LayerName } from '../core/types';
import { LAYER_LABEL } from './Sheets';
import { setTrim } from '../state/session';

export function Dock({ playing, starting, timerText, onSounds, onToggle, onMore, onTimer, onMix }: {
  playing: boolean; starting: boolean; timerText: string;
  onSounds: () => void; onToggle: () => void; onMore: () => void; onTimer: () => void; onMix: () => void;
}) {
  return (
    <nav className="dock" aria-label="Listening controls">
      <button onClick={onSounds}>
        <svg viewBox="0 0 24 24"><path d="M3 9v6m4-10v14m5-16v18m5-14v10m4-8v6" /></svg>
        Sounds
      </button>
      <button onClick={onTimer} aria-label={timerText ? 'Timer, ' + timerText : 'Timer'}>
        <Timer />{timerText || 'Timer'}
      </button>
      <button className="transport" aria-label={starting ? 'Cancel start' : playing ? 'Pause' : 'Play'} onClick={onToggle}>
        {starting ? '…' : playing ? <Pause /> : <Play />}
      </button>
      <button onClick={onMix}><Sliders />Mix</button>
      <button onClick={onMore}>
        <svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></svg>
        More
      </button>
    </nav>
  );
}

export function PartControl({ layer, name, value, onClose }: {
  layer: LayerName; name: string; value: number; onClose: () => void;
}) {
  const label = LAYER_LABEL[layer].toLowerCase();
  const amount = Math.round(value * 100);
  return (
    <section className="part-control" aria-label={name + ' · ' + label}>
      <div className="part-title">
        <div aria-live="polite"><small>{name}</small><p>I am the {label}</p></div>
        <button aria-label="Close part" onClick={onClose}><Close /></button>
      </div>
      <div className="part-level">
        <button disabled={amount === 0} onClick={() => setTrim(layer, Math.max(0, amount - 10) / 100)}>Quieter</button>
        <output>{amount ? amount + '%' : 'Off'}</output>
        <button disabled={amount === 200} onClick={() => setTrim(layer, Math.min(200, amount + 10) / 100)}>Louder</button>
      </div>
    </section>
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
