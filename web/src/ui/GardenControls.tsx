import { Pause, Play, Sliders } from './icons';

export function Dock({ playing, starting, onSounds, onToggle, onTools }: {
  playing: boolean; starting: boolean;
  onSounds: () => void; onToggle: () => void; onTools: () => void;
}) {
  return (
    <nav className="dock" aria-label="Listening controls">
      <button onClick={onSounds}>
        <svg viewBox="0 0 24 24"><path d="M3 9v6m4-10v14m5-16v18m5-14v10m4-8v6" /></svg>
        Sounds
      </button>
      <button className="transport" aria-label={starting ? 'Cancel start' : playing ? 'Pause' : 'Play'} onClick={onToggle}>
        {starting ? '…' : playing ? <Pause /> : <Play />}
      </button>
      <button onClick={onTools}><Sliders />Tools</button>
    </nav>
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
