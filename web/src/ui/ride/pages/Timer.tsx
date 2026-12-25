import { useCallback, useState } from 'react';
import { sessionById } from '../../../core/sessions';
import { endSession, setTimer, toggle, useSession } from '../../../state/session';
import { useSettings } from '../../../state/store';
import { heightOf, minutesAt, sayMinutes } from '../../../world/ride/sky';
import { Page, Pill, Pills, useRide, type Box } from '../kit';
import { bigMinutes, clamp, clockIn, clockOf, fadeWords, Hill, hillIn, hillScene, Quiet, Under, useGlide } from './time';

export const SHORT = [15, 30, 45, 60];
/** The height of the hill for so many minutes: the same as the sun on the ride. At the very top there is no end. */
export const hillOf = (m: number) => m ? heightOf(m) : 1;
/** One step on the arrow keys, from any time to the next one a person would say. */
export function stepTime(m: number, by: number): number {
  if (Math.abs(by) === 99) return by > 0 ? 0 : 5;
  let h = hillOf(m), left = Math.abs(by), now = m;
  while (left && h > 0 && h < 1 || left && Math.sign(by) !== (h ? 1 : -1)) { h = clamp(h + Math.sign(by) * .004); const next = minutesAt(h); if (next !== now) { now = next; left--; } }
  return now;
}
const room = (b: Box) => 98 + (Math.max(44, 42 * b.u) + 44) / b.u;

/** One hill. Its height is how long the music still plays. */
export function Timer() {
  const { go, close, say } = useRide(), s = useSession(), a = useSettings().alarm, glide = useGlide();
  const [pick, setPick] = useState<number | null>(null), [held, setHeld] = useState<number | null>(null), [live, setLive] = useState(false), onLive = useCallback((on: boolean) => setLive(on), []);
  const plays = s.playing || s.starting, runs = s.timerKind === 'fixed' && s.playing && s.timerEndsAt > 0, left = runs ? Math.max(1, Math.ceil((s.timerEndsAt - Date.now()) / 60000)) : 0;
  const m = pick ?? (runs ? left : s.timerMinutes), asIs = runs && pick === null, sp = s.playing && s.sessionId ? sessionById(s.sessionId) : undefined;
  const [big, word] = m ? bigMinutes(m) : ['No end', ''];
  const end = asIs ? clockOf(new Date(s.timerEndsAt)) : clockIn(m), text = !m ? ['It plays until you stop it.'] : [`${asIs ? 'Ends' : 'It will end'} at ${end}.`, fadeWords(s.modeId, asIs ? s.timerMinutes : m, s.sessionId === 'journey')];
  const start = () => {
    if (!asIs) { if (!plays) toggle(); if (m) setTimer('fixed', m); else setTimer('none'); }   // after toggle: a fresh start would forget it
    close();
  };
  const value = held ?? hillOf(m);
  return <Page title="Stop after" live={live} main={{ icon: plays ? 'check' : 'play', label: plays ? 'Set' : 'Start', onClick: start }}
    right={{ icon: 'alarm-clock', label: a.on ? clockOf(new Date(2000, 0, 1, a.hour, a.minute)) : 'Alarm', name: a.on ? 'Wake-up alarm, it is on' : 'Wake-up alarm', onClick: () => go('alarm') }}
    scene={(t, box) => hillScene(box, hillIn(box, room(box)), glide([value], t, live)[0], t)}>{(box) => {
    const place = hillIn(box, room(box));
    return <>
      <Hill box={box} place={place} value={value} name="Stop after" max={480} now={m} says={sayMinutes(m) + (asIs ? ' left' : '')} big={big} word={word && word + (asIs ? ' left' : '')} onLive={onLive}
        set={(h) => { const next = minutesAt(h); if (next !== m) navigator.vibrate?.(4); setHeld(h); setPick(next); }} done={() => setHeld(null)} nudge={(by) => setPick(stepTime(m, by))} />
      <Under box={box} place={place}>
        <p className="page-note st-two" role="status">{text.map((x) => <span key={x}>{x} </span>)}</p>
        <Pills label="Stop after">{SHORT.map((n) => <Pill key={n} on={m === n} name={sayMinutes(n)} onClick={() => setPick(n)}>{n}</Pill>)}<Pill on={!m} onClick={() => setPick(0)}>No end</Pill></Pills>
        <div className="st-quiets">{sp && !sp.journey ? <Quiet end onClick={() => { endSession(); say('The music plays on.'); }}>{`End ${sp.name}, keep playing`}</Quiet>
          : <><Quiet onClick={() => go('guided')}>Guided</Quiet><Quiet onClick={() => go('focus')}>Focus</Quiet></>}</div>
      </Under>
    </>;
  }}</Page>;
}
