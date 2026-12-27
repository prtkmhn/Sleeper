import { useEffect, useRef, useState } from 'react';
import { sessionById } from '../../../core/sessions';
import { endSession, useSession } from '../../../state/session';
import { useSettings } from '../../../state/store';
import { nightAt } from '../../../world/ride/realms';
import { heightOf, sayMinutes } from '../../../world/ride/sky';
import { useRide, type Box } from '../../ride/kit';
import { sayClock } from '../../ride/pages/Alarm';
import { fadeWords } from '../../ride/pages/time';
import { stepTime } from '../../ride/pages/Timer';
import { Sheet } from '../kit';
import { arcIn, Below, lightFor, onSide, pointAt, Soft, SunWay } from '../parts';
import { highOf, minutesOn, placeOf, sayLong, setTime, shortClock } from './clock';

/** The times that stand beside the way, where the sun is with so many minutes left. */
export const QUICK = [60, 45, 30, 15];
/** Spread the shortcuts along the outside of the solar arc. A short
 * screen can project two 15-minute steps just 20 points apart. */
export function shortcuts(box: Box) {
  const p = arcIn(box, true);
  p.rx = Math.min(p.rx, (onSide(box) ? box.w*.54 : box.w) - p.x - 56);
  const line = QUICK.map(n => pointAt(p, placeOf(n)));
  const middle = (line[0][1] + line[3][1]) / 2;
  const gap = Math.max(46, (line[3][1] - line[0][1])/3);
  const first = Math.max(28, Math.min(middle - gap*1.5, box.y1 - 24 - 3*gap));
  const keys = line.map((_, i) => {
    const y = first + gap * i;
    const cos = Math.max(0, Math.min(1, (p.foot-y) / (p.foot-p.top)));
    const x = p.x + p.rx * Math.sqrt(1-cos*cos) + 4;
    return { n: QUICK[i], x: Math.max(p.x+52, x), y };
  });
  return { p, keys: [{ n: 0, x: p.x, y: p.top }, ...keys] };
}
/** So long it says that it is set. */
const SAID = 7000;

/** How long the music still plays: that is how high the sun stands. You pull it down, let go, and it is set. */
export function Time() {
  const { go, say } = useRide(), s = useSession(), { alarm, focusWork } = useSettings();
  const [held, setHeld] = useState<number | null>(null), [told, setTold] = useState(false), saying = useRef(0), seen = useRef(-1);
  useEffect(() => () => clearTimeout(saying.current), []);
  const plays = s.playing || s.starting, turns = s.timerKind === 'intervals', ends = turns ? s.phaseEndsAt : s.timerKind === 'fixed' ? s.timerEndsAt : 0, runs = s.playing && ends > 0;
  const left = runs ? Math.max(.05, (ends - Date.now()) / 60000) : s.timerKind === 'fixed' ? s.timerMinutes : turns ? focusWork : 0;
  const m = held !== null ? minutesOn(held) : runs ? Math.max(1, Math.ceil(left)) : left, at = held ?? (left ? 1 - heightOf(left) : 0);
  const pick = (minutes: number) => { setTime(minutes); setHeld(null); setTold(true); clearTimeout(saying.current); saying.current = window.setTimeout(() => setTold(false), SAID); navigator.vibrate?.(14); };
  const guided = s.playing && s.sessionId ? sessionById(s.sessionId) : undefined, body = nightAt(s.modeId) ? 'moon' : 'sun';
  const end = shortClock(held === null && runs ? ends : Date.now() + m * 60000), fresh = told && held === null;
  const line = s.endingAt ? 'The music fades out' : !m ? fresh ? 'Set. It plays until you stop it.' : `Pull the ${body} down`
    : held !== null ? `Ends at ${end}`
    : turns ? `${s.onBreak ? 'Rest' : 'Work'} until ${end}`
    : !plays ? `${fresh ? 'Set. It' : 'It'} starts when you press Play`
    : `${fresh ? 'Set. It ends' : 'Ends'} at ${end}`;
  return <Sheet title="Time" door="time" bare more={[
    { label: alarm.on ? `Alarm ${sayClock(alarm.hour * 60 + alarm.minute)}` : 'Alarm', on: alarm.on, onClick: () => go('alarm') },
    { label: 'Focus', on: turns, onClick: () => go('focus') },
    { label: 'Guided', on: !!guided, onClick: () => go('guided') },
  ]}>{(box) => {
    const { p, keys } = shortcuts(box);
    return <>
      <SunWay place={p} at={at} half light={(a) => lightFor(highOf(a))} name="How long it plays" says={!m ? 'No end' : sayMinutes(m) + (runs && held === null ? ' left' : '')} now={m} max={480}
        onPull={(a) => { const next = minutesOn(a); if (next !== seen.current) { if (seen.current >= 0) navigator.vibrate?.(4); seen.current = next; } setTold(false); setHeld(a); }}
        onDrop={(a) => pick(minutesOn(a))} onNudge={(by) => pick(stepTime(m, by))}>
        {keys.map(({ n, x, y }) => <button key={n} type="button" className="way-word" data-end={!n || undefined}
          data-near={!n && at < .12 || undefined} aria-pressed={m === n} aria-label={n ? sayMinutes(n) : 'No end'}
          style={{ left:x, top:y }} onPointerDown={e => e.stopPropagation()} onClick={() => pick(n)}>{n || 'No end'}</button>)}
      </SunWay>
      <Below box={box} place={p} aside>
        <p className="big-time" aria-hidden="true">{s.endingAt ? 'Good night' : sayLong(m)}</p>
        <p className="time-line" role="status"><Soft now={held !== null}>{line}</Soft></p>
        <p className="quiet-note time-fade" data-off={!(fresh && m && plays && !turns) || undefined}>{m ? fadeWords(s.modeId, m, s.sessionId === 'journey') : ''}</p>
        {guided && !guided.journey && held === null && <button type="button" className="quiet-word-2" onClick={() => { endSession(); say('The music plays on.'); }}>{`End ${guided.name}, keep playing`}</button>}
      </Below>
    </>;
  }}</Sheet>;
}
