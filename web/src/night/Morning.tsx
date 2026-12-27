// Good morning: the sun comes up out of the sea, one question with three words, one quiet line about the night, and what could play tonight.
import { useEffect, useRef, useState } from 'react';
import { getSession, selectMode } from '../state/session';
import { modeById } from '../core/modes';
import { Sheet, Word } from '../ui/ocean/kit';
import { clamp, stillness, useSea } from '../ui/ocean/parts';
import { useRide } from '../ui/ride/kit';
import { PLACES } from '../world/ocean/layers';
import { everyFrame } from '../world/pace';
import { can, sleptLast, type Slept } from './bridge';
import { asked, book, lastNight, plan, rememberNight, sayTime, suggest, tell, useBook, WORDS } from './nights';
import './night.css';

/** Seconds the sun takes, and the light it brings. */
const RISE = 14, LIGHT = .56;

/** You are above the clouds, where the song of the morning lives, and the sun comes up in front of you. Music that still plays keeps you where you are,
 *  and when the alarm has woken you its own slow sunrise goes on (rest.ts). */
function useSunrise() {
  const ride = useSea(), [asked] = useState(() => getSession().playing);
  useEffect(() => {
    if (getSession().sessionId === 'wakeup') return;
    if (!asked) { selectMode('wake'); const { x, z, y } = PLACES.wake; ride.put?.({ x, y, z, way: .4, far: 0 }); }
    const from = performance.now(), still = stillness(), side = innerWidth > innerHeight && innerHeight < 480;
    const up = (ms: number) => { const t = still ? 1 : clamp((ms - from) / 1000 / RISE), k = t * (2 - t); ride.hold?.({ x: side ? .55 : 0, y: .12 + .30 * k, light: .12 + (LIGHT - .12) * k }); if (t === 1) everyFrame.delete(up); };
    up(from); everyFrame.add(up); return () => { everyFrame.delete(up); ride.hold?.(null); };
  }, [ride, asked]);
}

export function Morning() {
  const { close } = useRide(), b = useBook(), [now] = useState(Date.now), note = lastNight(b.notes, now), [slept, setSlept] = useState<Slept | null>(null), [tapped, setTapped] = useState(false);
  useSunrise();
  useEffect(() => { asked(); void sleptLast().then(setSlept); }, []);
  const tonight = suggest(b.notes), said = note?.answer, chosen = b.plan, first = useRef<HTMLParagraphElement>(null);
  // It opened by itself: the keys and a voice that reads begin at the question, and no frame stands around the arrow.
  useEffect(() => { first.current?.focus({ preventScroll: true }); }, []);
  return <Sheet title="Good morning">
    <div className="morning">
      {note && <p className="morning-tells">{tell(note, slept)}{can.health && !slept && !tapped && <button type="button" className="morning-more" onClick={() => { setTapped(true); void sleptLast(true).then(setSlept); }}>Ask Health how long you slept</button>}</p>}
      <div className="morning-low">
        {note && <><p ref={first} tabIndex={-1} className="morning-asks">How did you sleep?</p>
          <div className="morning-says" role="group" aria-label="How did you sleep?">{WORDS.map(([a, label]) => <Word key={label} on={said === a} onClick={() => { rememberNight(a); navigator.vibrate?.(8); }}>{label}</Word>)}</div></>}
        {/* Its place is kept from the beginning, so nothing moves under a finger when it comes. */}
        <div className="morning-tonight" data-on={said !== undefined || !note || undefined} {...(said === undefined && note ? { inert: '' } : {})}>
          <Word on={!!chosen} onClick={() => { if (chosen) plan(null); else { plan(tonight); window.setTimeout(() => { if (book.get().plan) close(); }, 1800); } }}
            small={chosen ? `${modeById(chosen.song).name} will be ready this evening` : `${modeById(tonight.song).name}, for ${sayTime(tonight.minutes)}`}>Tonight</Word>
        </div>
      </div>
    </div>
  </Sheet>;
}
