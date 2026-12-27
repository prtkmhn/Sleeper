import { setTimer, toggle, useSession } from '../../../state/session';
import { settings, useSettings } from '../../../state/store';
import { useRide } from '../../ride/kit';
import { lengthAt, nextLength, partOf, REST, WORK } from '../../ride/pages/Focus';
import { Sheet } from '../kit';
import { Main, Note, Pick, Soft, StepBow } from '../parts';
import { shortClock } from './clock';

export const ROUNDS = [2, 4, 6, 0];

/** Work and rest by turns. Two numbers with a thin bow under each, and it begins. */
export function Focus() {
  const { say, close } = useRide(), s = useSession(), { focusWork: work, focusBreak: rest, focusRounds: rounds } = useSettings();
  const runs = s.timerKind === 'intervals' && s.playing && s.phaseEndsAt > 0, left = Math.max(1, Math.ceil((s.phaseEndsAt - Date.now()) / 60000)), last = rounds > 0 && s.round >= rounds;
  const start = () => {
    if (runs) { setTimer('none'); say('The music plays on.'); return; }
    if (!s.playing && !s.starting) toggle();
    setTimer('intervals'); say(`${work} minutes of work. It has begun.`); close();
  };
  const all = rounds * work + (rounds - 1) * rest;
  const part = (name: string, list: readonly number[], now: number, key: 'focusWork' | 'focusBreak') => <div className="part">
    <p className="big-time" aria-hidden="true">{now}</p><span className="part-name">{name}</span>
    <StepBow name={name + ', minutes'} value={partOf(list, now)} says={now + ' minutes'} wide={148} onChange={(v) => { const next = lengthAt(list, v); if (next !== settings.get()[key]) { navigator.vibrate?.(4); settings.set({ [key]: next }, true); } }} onNudge={(by) => settings.set({ [key]: nextLength(list, now, by) })} />
  </div>;
  return <Sheet title="Focus" door="time">
    <div className="middle focus-page">
      {runs ? <><p className="big-time" aria-hidden="true">{left} min</p>
        <p className="time-line" role="status"><Soft>{`${s.onBreak ? 'Rest' : 'Work'} until ${shortClock(s.phaseEndsAt)}`}</Soft></p>
        <Note>{(rounds ? `Round ${s.round} of ${rounds}. ` : s.round > 1 ? `Round ${s.round}. ` : '') + (s.onBreak ? `Then ${work} minutes of work.` : last ? 'Then the music plays on.' : `Then ${rest} minutes of rest.`)}</Note></>
        : <><div className="parts">{part('minutes of work', WORK, work, 'focusWork')}{part('minutes of rest', REST, rest, 'focusBreak')}</div>
        <Pick name="Rounds" show now={rounds} list={ROUNDS.map((n) => [n, n ? String(n) : 'No end', n ? `${n} rounds` : 'As many rounds as you like'] as const)} onPick={(focusRounds) => settings.set({ focusRounds })} />
        <Note>{rounds ? `Done at ${shortClock(Date.now() + all * 60000)}. Three soft notes mark each change.` : 'Again and again. Three soft notes mark each change.'}</Note></>}
      <Main onClick={start} name={runs ? 'Stop work and rest by turns' : 'Start'}>{runs ? 'Stop' : 'Start'}</Main>
    </div>
  </Sheet>;
}
