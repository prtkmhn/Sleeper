import { useRef, useState } from 'react';
import { modeById } from '../../../core/modes';
import { OCEAN_SONGS, stageFor } from '../../../core/stage';
import { onPhone } from '../../../state/phone';
import { setAlarm } from '../../../state/session';
import { settings, useSettings } from '../../../state/store';
import { DAY, five, partOfDay, sayClock, sunOf, timeOf } from '../../ride/pages/Alarm';
import { Sheet } from '../kit';
import { arcIn, Below, lightFor, Line, Lines, Note, Soft, Step, SunWay, useSea, useVeil } from '../parts';

const early = (m: number) => sayClock((m - 20 + DAY) % DAY);

/** The sun comes up out of the sea at the hour you wake. You turn it with the thumb; over the right foot it comes up again on the left,
 *  so every hour of the day can be had. */
export function Alarm({ open = false }: { open?: boolean }) {
  const ride = useSea(), st = useSettings(), a = st.alarm, [m, setM] = useState(a.hour * 60 + a.minute), [at, setAt] = useState<number | null>(null), [songs, setSongs] = useState(open), near = useRef(m), wheel = useRef<HTMLInputElement>(null);
  useVeil(songs ? .6 : 0);
  const keep = (time: number, on: boolean) => setAlarm({ on, hour: Math.floor(time / 60), minute: time % 60 });
  // Who turns the time wants to wake then: it is on, without a button that could be forgotten.
  const take = (time: number) => { setAt(null); setM(time); near.current = time; keep(time, true); navigator.vibrate?.(14); };
  const turn = (to: number) => {
    // Over the foot into the next part of the day, or back into the last one.
    const q = (to + 1) / 2, was = sunOf(near.current); if (Math.abs(q - was) > .5) near.current = (near.current + (q < was ? 1 : -1) * 480 + DAY) % DAY;
    near.current = timeOf(Math.min(q, .9999), near.current); return five(near.current);
  };
  const song = stageFor(st.wakeSong)?.name ?? 'Wake Up';
  if (songs) return <Step back={() => setSongs(false)}><Sheet title="Wake me with" door="time" scroll><Lines name="The song that wakes you">
    {['', ...OCEAN_SONGS.filter((id) => id !== 'wake')].map((id) => <Line key={id} on={st.wakeSong === id} small={modeById(id || 'wake').tagline} onClick={() => { settings.set({ wakeSong: id }); setSongs(false); }}>{id ? stageFor(id)!.name : 'Wake Up'}</Line>)}
  </Lines></Sheet></Step>;
  return <Sheet title="Alarm" door="time" bare more={[
    { label: a.on ? 'On' : 'Off', on: a.on, onClick: () => { keep(m, !a.on); navigator.vibrate?.(14); } },
    { label: `Sound: ${song}`, onClick: () => setSongs(true) },
  ]}>{(box) => {
    const p = arcIn(box, true);
    return <>
      <SunWay place={p} at={at ?? sunOf(m) * 2 - 1} round light={(v) => Math.min(lightFor(.26 + .6 * (1 - Math.abs(v))), Math.max(.3, ride.clock ?? 1))} name="Wake-up time" says={`${sayClock(m)} ${partOfDay(m)}`} now={m} max={DAY - 5}
        onPull={(v) => { const next = turn(v); if (next !== m) navigator.vibrate?.(4); setAt(v); setM(next); }} onDrop={(v) => take(turn(v))}
        onNudge={(by) => { if (Math.abs(by) < 99) take(five(m + (Math.abs(by) === 4 ? by * 15 : by * 5))); }} />
      <Below box={box} place={p} aside>
        <label className="big-time" data-live="" data-off={!a.on || undefined} onClick={() => { try { wheel.current?.showPicker?.(); } catch { /* it opens by itself, or takes typed numbers */ } }}>{sayClock(m)}
          <input ref={wheel} type="time" aria-label="Type the time" value={`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`} onChange={(e) => { const [h, min] = e.target.value.split(':').map(Number); if (!isNaN(h)) take(h * 60 + (min || 0)); }} /></label>
        <p className="time-line" role="status"><Soft now={at !== null}>{partOfDay(m) + (at !== null ? '' : a.on ? '. The alarm is on.' : '. The alarm is off.')}</Soft></p>
        <Note>{!a.on ? 'Pull the sun to the hour you want to wake.' : onPhone
          ? `Soft music from ${early(m)}, while Lull runs. On iOS 26 it also rings at ${sayClock(m)}, even if Lull is closed.`
          : `Soft music starts at ${early(m)}. Keep this tab open.`}</Note>
      </Below>
    </>;
  }}</Sheet>;
}
