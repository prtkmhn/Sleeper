import { STAGES, STAGE_WORLDS, stagesIn, WORLD_NAME, type Stage } from '../../core/stage';
import { autoPick, useSession } from '../../state/session';
import { useSettings } from '../../state/store';
import { Sheet } from '../Sheet';
import { useRef, useState, type CSSProperties } from 'react';
import { Spark } from '../icons';
import { publicStage } from '../sounds';

function paletteStyle(stage: Stage): CSSProperties {
  const [deep, mid, top, accent] = stage.look.palette;
  return { '--stage-deep': deep, '--stage-mid': mid, '--stage-top': top, '--stage-accent': accent } as CSSProperties;
}

function tempoLabel({ start, end }: Stage['tempo']): string {
  return end === undefined ? `${start} BPM` : `${start} → ${end} BPM`;
}

interface Props {
  onChoose: (id: string) => void;
  onClose: () => void;
  onNavigate: (page: 'favorites' | 'energy' | 'settings') => void;
  /** Let the day choose. */
  onAuto: () => void;
  /** What someone typed: a mood, a length, a noise colour or a guided session. */
  onAsk: (words: string) => void;
  focusMood?: boolean;
}

export function SoundPicker({ onChoose, onClose, onNavigate, onAuto, onAsk, focusMood = false }: Props) {
  const session = useSession(), { modeId } = session;
  const { auto } = useSettings();
  const pick = autoPick(session);
  const current = publicStage(modeId);
  const currentTile = useRef<HTMLButtonElement>(null);
  const [mood, setMood] = useState('');
  const leave = (to: string) => { onClose(); window.dispatchEvent(new Event(to)); };
  return (
    <Sheet title="Sounds" onClose={onClose} variant="library" initialFocus={focusMood ? '#sound-mood' : undefined}
      headerAction={current && (
        <button type="button" className="sound-current" aria-label={`Go to current sound, ${current.name}`}
          onClick={() => currentTile.current?.focus()} style={paletteStyle(current)}>
          <span className="sound-swatch" aria-hidden="true" />
          <span>{current.name}</span>
        </button>
      )}
      left={<button type="button" className="water-action" onClick={() => leave('lull-map')}>World map</button>}
      right={<button type="button" className="water-action" onClick={() => leave('lull-tools')}>Tools</button>}>
      <button className="water-action sheet-map" onClick={() => leave('lull-map')}>World map</button>
      <div className="sound-picker-tools">
        <form className="sound-mood" onSubmit={(event) => {
          event.preventDefault();
          if (mood.trim()) onAsk(mood);
        }}>
          <span aria-hidden="true"><Spark /></span>
          <label className="picker-sr-only" htmlFor="sound-mood">Describe a mood</label>
          <input id="sound-mood" value={mood} onChange={(event) => setMood(event.target.value)}
            placeholder="Rainy evening, 30 min" enterKeyHint="go" maxLength={240} />
          <button type="submit" disabled={!mood.trim()}>Find sound</button>
        </form>
        <nav className="sound-nav" aria-label="Listening tools">
          <button type="button" onClick={() => onNavigate('favorites')}>Favorites</button>
          <button type="button" onClick={() => onNavigate('energy')}>Energy</button>
          <button type="button" onClick={() => onNavigate('settings')}>Settings</button>
        </nav>
      </div>
      <button type="button" className="sound-auto" aria-pressed={auto} onClick={onAuto}>
        <b>Auto</b>
        <span>{pick.why} · {publicStage(pick.mode)?.name}</span>
      </button>
      <div className="sound-worlds">
        {STAGE_WORLDS.map((world) => {
          const stages = stagesIn(world).map((id) => STAGES[id]);
          return (
            <section key={world} className="sound-world" style={paletteStyle(stages[0])} aria-labelledby={`world-${world}`}>
              <h3 id={`world-${world}`}>{WORLD_NAME[world]}</h3>
              <div className="sound-grid">
                {stages.map((stage) => (
                  <button
                    type="button"
                    key={stage.id}
                    className="sound-tile"
                    ref={modeId === stage.id ? currentTile : undefined}
                    style={paletteStyle(stage)}
                    aria-pressed={modeId === stage.id}
                    aria-labelledby={`sound-${stage.id}`}
                    aria-describedby={`sound-${stage.id}-line sound-${stage.id}-tempo`}
                    onClick={() => onChoose(stage.id)}
                  >
                    <span className="sound-tile-meta">
                      <span className="sound-swatch" aria-hidden="true" />
                      <span id={`sound-${stage.id}-tempo`}>{tempoLabel(stage.tempo)}</span>
                    </span>
                    <span id={`sound-${stage.id}`} className="sound-name">{stage.name}</span>
                    <span id={`sound-${stage.id}-line`} className="sound-line">{stage.line}</span>
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </Sheet>
  );
}
