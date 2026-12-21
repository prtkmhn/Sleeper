import { STAGES, STAGE_WORLDS, stagesIn, WORLD_NAME, type Stage } from '../../core/stage';
import { useSession } from '../../state/session';
import { Sheet } from '../Sheet';
import type { CSSProperties } from 'react';

function paletteStyle(stage: Stage): CSSProperties {
  const [deep, mid, top, accent] = stage.look.palette;
  return { '--stage-deep': deep, '--stage-mid': mid, '--stage-top': top, '--stage-accent': accent } as CSSProperties;
}

function tempoLabel({ start, end }: Stage['tempo']): string {
  return end === undefined ? `${start} BPM` : `${start} → ${end} BPM`;
}

export function SoundPicker({ onChoose, onClose }: { onChoose: (id: string) => void; onClose: () => void }) {
  const { modeId } = useSession();
  return (
    <Sheet title="Sounds" onClose={onClose} variant="library">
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
