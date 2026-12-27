// Good morning: the sun comes up out of the sea, one question with three words, one quiet line about the night, and what could play tonight.
import { useEffect, useRef, useState } from 'react';
import { modeById } from '../core/modes';
import { Sheet, Word } from '../ui/ocean/kit';
import { useRide } from '../ui/ride/kit';
import { everyFrame } from '../world/pace';
import { can, sleptLast, type Slept } from './bridge';
import { asked, book, lastNight, plan, rememberNight, sayTime, suggest, tell, useBook, type Answer } from './nights';
import './night.css';

/** Seconds the sun takes, and how high it climbs. */
const RISE = 14, HIGH = .52;
const ANSWERS: [Answer, string][] = [[1, 'Well'], [0, 'So so'], [-1, 'Badly']];

/** The sun is the clock in the sea. On this page it is only the sun: it comes up once and stays. */
function useSunrise() {
  const { ride } = useRide(), h = useRef(0);
  useEffect(() => {
    const from = performance.now(), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const up = (ms: number) => { const t = still ? 1 : Math.min(1, Math.max(0, (ms - from) / 1000 / RISE)); h.current = HIGH * t * (2 - t); ride.sun(h.current); if (t === 1) everyFrame.delete(up); };
    everyFrame.add(up); return () => { everyFrame.delete(up); };
  }, [ride]);
  // The clock of the ocean sets it once a second. This runs right after it, so it is never seen.
  useEffect(() => { ride.sun(h.current); });
}

export function Morning() {
  const { close } = useRide(), b = useBook(), [now] = useState(Date.now), note = lastNight(b.notes, now), [slept, setSlept] = useState<Slept | null>(null), [tapped, setTapped] = useState(false);
  useSunrise();
  useEffect(() => { asked(); void sleptLast().then(setSlept); }, []);
  const tonight = suggest(b.notes), said = note?.answer, chosen = b.plan;
  return <Sheet title="Good morning">
    <div className="morning">
      {note && <>
        <p className="morning-asks">How did you sleep?</p>
        <div className="morning-says" role="group" aria-label="How did you sleep?">{ANSWERS.map(([a, label]) => <Word key={label} on={said === a} onClick={() => { rememberNight(a); navigator.vibrate?.(8); }}>{label}</Word>)}</div>
        <p className="morning-tells">{tell(note, slept)}</p>
        {can.health && !slept && !tapped && <button type="button" className="morning-more" onClick={() => { setTapped(true); void sleptLast(true).then(setSlept); }}>Ask Health how long you slept</button>}
      </>}
      {(said !== undefined || !note) && <div className="morning-tonight">
        <Word on={!!chosen} onClick={() => { if (chosen) plan(null); else { plan(tonight); window.setTimeout(() => { if (book.get().plan) close(); }, 1600); } }}
          small={chosen ? `${modeById(chosen.song).name} will be ready this evening` : `${modeById(tonight.song).name}, for ${sayTime(tonight.minutes)}`}>Tonight</Word>
      </div>}
    </div>
  </Sheet>;
}
