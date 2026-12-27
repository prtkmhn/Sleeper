import { useState } from 'react';
import { modeById } from '../../../core/modes';
import { sessionById, SESSIONS, type SessionSpec } from '../../../core/sessions';
import { endSession, startSession, useSession } from '../../../state/session';
import { toggleFavorite, useSettings } from '../../../state/store';
import { useRide } from '../../ride/kit';
import { heightFor, minutesFor, stepOf } from '../../ride/pages/Guided';
import { Sheet } from '../kit';
import { arcIn, Below, clamp, lightFor, Line, Lines, Main, Note, Step, SunWay, useVeil } from '../parts';
import { sayLong, shortClock } from './clock';

const GROUPS = [['focus', 'To work'], ['calm', 'To be calm'], ['rest', 'To rest']] as const;
/** All of them, in the order of the list. */
export const LISTED = GROUPS.flatMap(([g]) => SESSIONS.filter((x) => x.group === g).map((x) => x.id));

/** Music with a soft beginning, a length and a soft end. `open`: the one to begin with. */
export function Guided({ open }: { open?: string }) {
  const { go, tool } = useRide(), s = useSession(), [id, setId] = useState(open), back = () => setId(undefined), x = id ? sessionById(id) : undefined;
  useVeil(x ? 0 : .6);
  if (x) return <Step back={back}><One x={x} /></Step>;
  const running = s.playing ? s.sessionId : null;
  const pick = (it: SessionSpec) => it.intervals ? go('focus') : it.journey ? tool('journey') : setId(it.id);
  return <Sheet title="Guided" door="time" scroll>{GROUPS.map(([g, word]) => <section key={g}><h3 className="group-word">{word}</h3><Lines name={word}>
    {SESSIONS.filter((it) => it.group === g).map((it) => <Line key={it.id} on={running === it.id} value={it.intervals ? '' : `${it.defaultMinutes} min`} small={it.tagline} onClick={() => pick(it)}>{it.name}</Line>)}
  </Lines></section>)}</Sheet>;
}

/** One of them: what it is, and how long. The sun says how long, as it does for the timer. */
function One({ x }: { x: SessionSpec }) {
  const { close, say } = useRide(), s = useSession(), key = 's:' + x.id, loved = useSettings().favorites.includes(key), runs = s.playing && s.sessionId === x.id;
  const [m, setM] = useState(runs ? s.sessionMinutes : x.defaultMinutes), [at, setAt] = useState<number | null>(null);
  return <Sheet title={x.name} door="time" more={[{ label: loved ? 'Loved' : 'Love it', on: loved, onClick: () => toggleFavorite(key) }, ...runs ? [{ label: 'End it, keep playing', onClick: () => { endSession(); say('The music plays on.'); } }] : []]}>{(box) => {
    const p = arcIn(box, true);
    return <>
      <SunWay place={p} at={at ?? 1 - heightFor(x, m)} half light={(a) => lightFor(.35 + .6 * (1 - a))} name="Length" says={m + ' minutes'} now={m} max={x.maxMinutes}
        onPull={(a) => { const next = minutesFor(x, 1 - a); if (next !== m) navigator.vibrate?.(4); setAt(a); setM(next); }} onDrop={(a) => { setM(minutesFor(x, 1 - a)); setAt(null); }} onNudge={(by) => setM(clamp(m + by * stepOf(x), x.minMinutes, x.maxMinutes))} />
      <Below box={box} place={p} aside>
        <p className="big-time" aria-hidden="true">{sayLong(m)}</p>
        <Note>{runs && s.timerEndsAt ? `It plays now, until ${shortClock(s.timerEndsAt)}. ` : ''}{x.tagline}. Plays {modeById(x.mode).name}{x.outroMode ? `, then ${modeById(x.outroMode).name} to finish` : ''}.{x.headphones ? ' Use headphones: each ear hears something different.' : ''}</Note>
        <Main onClick={() => { void startSession(x.id, m); close(); }}>{runs ? 'Start again' : 'Start'}</Main>
      </Below>
    </>;
  }}</Sheet>;
}
