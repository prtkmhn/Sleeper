import { STAGE_IDS, STAGES, STAGE_WORLDS, stagesIn, WORLD_NAME, type Stage } from '../../core/stage';
import { autoPick, useSession } from '../../state/session';
import { useSettings } from '../../state/store';
import { More, Sheet, sink } from '../Sheet';
import { useState, type CSSProperties } from 'react';
import { Globe, Sliders } from '../icons';
import { publicStage } from '../sounds';
import { Swimmer } from '../water/Swimmer';

function tempoLabel({ start, end }: Stage['tempo']): string {
  return end === undefined ? `${start} BPM` : `${start} → ${end} BPM`;
}

/** The light gets blue and weak on the way down, and at the bottom the animals make their own. */
const LIT: Record<string, [string, string]> = {
  coral: ['#7fc4d2', '#fbfffb'], lagoon: ['#63aec6', '#e6fbfa'], kelp: ['#4a94a8', '#c6ebe6'], abyss: ['#2f6f92', '#8fd6ee'],
};

/** What someone comes for, in one word each. */
export const EASY_SOUNDS: [string, string, string][] = [['sleep', 'Sleep', 'slow and dark'], ['relax', 'Relax', 'soft and warm'], ['focus', 'Focus', 'clear and steady'], ['wake', 'Wake up', 'bright and light']];

interface Props {
  onChoose: (id: string) => void;
  onClose: () => void;
  onNavigate: (page: 'favorites' | 'energy' | 'listen' | 'mix') => void;
  /** Let the day choose. */
  onAuto: () => void;
  /** What someone typed: a mood, a length, a noise colour or a guided session. */
  onAsk: (words: string) => void;
  focusMood?: boolean;
}

/** The whole ocean, seen from the side: from the surface down to the abyss, every song an animal at its own depth. */
export function SoundPicker({ onChoose, onClose, onNavigate, onAuto, onAsk, focusMood = false }: Props) {
  const session = useSession(), { modeId } = session;
  const { auto, favorites, easy, look } = useSettings();
  const pick = autoPick(session);
  const [mood, setMood] = useState('');
  const leave = (to: string) => sink(() => { onClose(); window.dispatchEvent(new Event(to)); });
  return (
    <Sheet title="Sounds" heading={look === 'ride' ? 'Music' : undefined} onClose={onClose} variant="library"
      about={easy ? 'Tap one to hear it.' : 'Every animal here is a song. Scroll down to go deeper, and tap one to hear it.'} initialFocus={focusMood ? '#sound-mood' : undefined}
      left={{ label: 'Ocean map', icon: <Globe />, onClick: () => leave('lull-map') }}
      right={{ label: 'Tools', icon: <Sliders />, onClick: () => leave('lull-tools') }}>
      {easy && !focusMood && <div className="easy-first">
        {EASY_SOUNDS.map(([id, name, line]) => <button type="button" key={id} className="easy-sound" aria-pressed={modeId === id} onClick={() => sink(() => onChoose(id))}>
          <Swimmer id={id} size={76} moving={modeId === id} body={modeId === id ? '#ffd684' : '#8fd0e4'} back={modeId === id ? '#fff8e2' : '#fbfffb'} />
          <span><b>{name}</b><i>{line}</i></span>
        </button>)}
        <More>All {STAGE_IDS.length} songs</More>
      </div>}
      <form className="sound-mood" onSubmit={(event) => {
        event.preventDefault();
        if (mood.trim()) sink(() => onAsk(mood));
      }}>
        <label className="picker-sr-only" htmlFor="sound-mood">Describe a mood</label>
        <input id="sound-mood" value={mood} onChange={(event) => setMood(event.target.value)}
          placeholder="Try rainy evening, 30 min" enterKeyHint="go" autoComplete="off" maxLength={240} />
        {mood.trim()
          ? <button type="submit" className="word on">Find</button>
          : <button type="button" className="word open-mix" onClick={() => onNavigate('mix')}>Mix</button>}
      </form>
      <nav className="sound-nav" aria-label="Other ways to choose">
        <button type="button" className={auto ? 'word on' : 'word'} aria-pressed={auto} onClick={() => sink(onAuto)}>
          Auto <small>{pick.why} · {publicStage(pick.mode)?.name}</small>
        </button>
        <button type="button" className="word" onClick={() => onNavigate('favorites')}>Favorites</button>
        <button type="button" className="word" onClick={() => onNavigate('energy')}>Energy</button>
        <button type="button" className="word" aria-label="Listening library" onClick={() => onNavigate('listen')}>Listen</button>
      </nav>
      <div className="column">
        {STAGE_WORLDS.map((world) => (
          <section key={world} className={'depth ' + world} aria-labelledby={`world-${world}`}>
            <h3 id={`world-${world}`}>{WORLD_NAME[world]}</h3>
            {stagesIn(world).map((id) => STAGES[id]).map((stage) => {
              const on = modeId === stage.id, [body, back] = on ? ['#ffd684', '#fff8e2'] : LIT[world];
              return <button
                type="button"
                className="sound-tile"
                key={stage.id}
                style={{ '--stage-accent': stage.look.palette[3] } as CSSProperties}
                aria-pressed={on}
                aria-labelledby={`sound-${stage.id}`}
                aria-describedby={`sound-${stage.id}-line sound-${stage.id}-tempo`}
                onClick={() => sink(() => onChoose(stage.id))}
              >
                <Swimmer id={stage.id} size={66} moving={on} body={body} back={back} />
                <span id={`sound-${stage.id}`} className="sound-name">{stage.name}</span>
                {favorites?.includes(`m:${stage.id}`) && <b className="saved" aria-label="Favorite" />}
                <span id={`sound-${stage.id}-line`} className="picker-sr-only">{stage.line}</span>
                <span id={`sound-${stage.id}-tempo`} className="picker-sr-only">{tempoLabel(stage.tempo)}</span>
              </button>;
            })}
          </section>
        ))}
      </div>
    </Sheet>
  );
}
