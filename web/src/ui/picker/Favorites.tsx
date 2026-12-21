import { useRef, type MouseEvent } from 'react';
import { useSession } from '../../state/session';
import { toggleFavorite, useSettings } from '../../state/store';
import { Heart } from '../icons';
import { Sheet } from '../Sheet';
import { publicStage, savedStages } from '../sounds';

interface Props { onClose: () => void; onBack: () => void; onChoose: (id: string) => void }

export function Favorites({ onClose, onBack, onChoose }: Props) {
  const { modeId } = useSession();
  const { favorites } = useSettings();
  const current = publicStage(modeId);
  const stages = savedStages(favorites);
  const currentSaved = favorites.includes(`m:${modeId}`);
  const currentAction = useRef<HTMLButtonElement>(null);

  function remove(id: string, event: MouseEvent<HTMLButtonElement>) {
    const item = event.currentTarget.closest('li');
    const adjacent = item?.nextElementSibling ?? item?.previousElementSibling;
    if (event.currentTarget === document.activeElement) {
      (adjacent?.querySelector('button') ?? currentAction.current)?.focus();
    }
    toggleFavorite(`m:${id}`);
  }

  return (
    <Sheet title="Favorites" onClose={onClose} onBack={onBack} backLabel="Back to Sounds">
      {current && (
        <button type="button" className="picker-favorite-current" ref={currentAction} aria-pressed={currentSaved}
          onClick={() => toggleFavorite(`m:${current.id}`)}>
          <span aria-hidden="true"><Heart on={currentSaved} /></span>
          <span>Favorite {current.name}</span>
          {currentSaved && <span className="picker-saved-state" aria-hidden="true">Saved</span>}
        </button>
      )}
      {!stages.length && <p className="hint">Saved sounds will appear here.</p>}
      <ul className="picker-favorite-list">
        {stages.map((stage) => (
          <li key={stage.id}>
            <button type="button" onClick={() => onChoose(stage.id)} className="picker-favorite-play">
              <i aria-hidden="true" style={{ background: `linear-gradient(135deg, ${stage.look.palette.join(', ')})` }} />
              {stage.name}
            </button>
            <button type="button" className="icon-btn" aria-label={`Remove ${stage.name} from favorites`}
              onClick={(event) => remove(stage.id, event)}><Heart on /></button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
