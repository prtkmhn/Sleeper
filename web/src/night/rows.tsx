// Lines about the night and about playing without internet, for the ocean's Settings and Sound output. Each is complete in itself and needs nothing.
// A line that this device cannot use says why, or is not there.
import { useEffect, useState } from 'react';
import { Line, Note, OnOff } from '../ui/ocean/parts';
import { canHold } from './awake';
import { can } from './bridge';
import { getSession } from '../state/session';
import { hush, listen, listening, useListening, where } from './listen';
import { modeById } from '../core/modes';
import { book, clockOf, useBook, weekOf, WORDS } from './nights';
import { canKeep, forget, keep, megabytes, rest, resume, useKept } from './offline';
import './night.css';

/** Snoring beside you, covered by soft noise. The microphone opens only after a yes, and only while music plays. */
export function SnoreRow() {
  const { snore } = useBook(), now = useListening(), at = where();
  if (!at) return <OnOff on={false} disabled small="Only in the iPhone app. In a phone’s browser the open microphone would spoil the music">Cover snoring</OnOff>;
  const turn = async (on: boolean) => {
    book.set({ snore: on }); if (!on) return;
    // The question for the microphone belongs to this touch. Without music there is nothing to listen for yet.
    await listen(); if (listening() === 'on' && !(book.get().snore && getSession().playing)) hush();
  };
  return <><OnOff on={snore} onChange={(on) => void turn(on)} small="When somebody snores, soft noise comes up for ten minutes">Cover snoring</OnOff>
    {snore && <Note>{now === 'no' ? 'Lull may not use the microphone. You can allow it in the settings of this device.'
      : `Lull listens only while music plays. It counts, it records nothing, and nothing leaves this ${at === 'app' ? 'phone. The orange dot at the top shows that the microphone is on.' : 'computer.'}`}</Note>}</>;
}

/** The music stays in the room while your head turns. Only the iPhone app with AirPods knows how it turns. */
export function HeadRow() {
  const { head } = useBook(); if (!can.head) return null;
  return <OnOff on={head} onChange={(head) => book.set({ head })} small="With AirPods the music stays in the room when you turn">Turn with my head</OnOff>;
}

/** The screen stays on while you swim. */
export function AwakeRow() {
  const { stay } = useBook(); if (!canHold()) return null;
  return <OnOff on={stay} onChange={(stay) => book.set({ stay })} small="While you swim. When you fall asleep it goes dark">Keep the screen on</OnOff>;
}

/** The question in the morning. */
export function MorningRow() {
  const { ask } = useBook();
  return <OnOff on={ask} onChange={(ask) => book.set({ ask })} small="Once, after a night with Lull">Ask how I slept</OnOff>;
}

/** How you slept this week, for the page of the week: the evening, your word for it, and what played. It lies only on this device. */
export function SleptRow() {
  const notes = weekOf(useBook().notes, Date.now()); if (!notes.length) return null;
  return <><h3 className="group-word">How you slept</h3><ul className="heard-week slept-week">{notes.map((n) => <li key={n.night}><span>{new Date(n.night + 'T12:00').toLocaleDateString(undefined, { weekday: 'long' })}</span><em>{WORDS.find(([a]) => a === n.answer)?.[1] ?? '–'}</em>
    <small>{modeById(n.song).name} until {clockOf(n.until)}{n.covers ? ', snoring covered' : ''}</small></li>)}</ul></>;
}

const device = () => matchMedia('(pointer:coarse)').matches ? 'phone' : 'computer';
/** All the music without internet. */
export function OfflineRow() {
  const k = useKept(), [sure, setSure] = useState(false), here = device(), part = `${megabytes(k.here).replace(' MB', '')} of ${megabytes(k.all)}`;
  useEffect(() => { if (!can.inside) void resume(); }, []);
  if (can.inside) return <div className="say-line still"><b>All songs are inside</b><small>They play without internet</small></div>;
  if (!canKeep()) return <OnOff on={false} disabled small="This browser cannot keep songs">Keep all songs</OnOff>;
  const all = k.want === 'all', loved = k.sizes.loved > 0 && k.sizes.loved < k.sizes.all * .98, name = all ? 'all songs' : 'the songs you love', begun = k.state !== 'none' && k.state !== 'done';
  const says = {
    none: '', going: `${part} are here`, stopped: `${part} are here. It has stopped`, done: `${megabytes(k.all)}. They play without internet`,
    asking: `${part} are here. This may be mobile data`, off: `${part} are here. No internet now, it goes on by itself`,
    full: `Not enough space: ${megabytes(k.all - k.here)} are missing${k.free !== undefined ? `, ${megabytes(k.free)} are free` : ''}`,
  }[k.state];
  return <>
    {k.state === 'none' ? <>
      {/* Nothing is fetched before this touch, and the size stands on it. */}
      <Line onClick={() => void keep('all')} value={k.ready ? megabytes(k.sizes.all) : undefined} small={`On this ${here}. They then play without internet. Best with Wi-Fi`}>Keep all songs</Line>
      {loved && <Line onClick={() => void keep('loved')} value={megabytes(k.sizes.loved)} small="And no others">Keep the songs I love</Line>}</>
      : <div className="say-line still" role="status"><b>{k.state === 'done' ? `${name[0].toUpperCase()}${name.slice(1)} are on this ${here}` : `Keeping ${name}`}</b>
        {begun && k.all > 0 && <span className="night-tide" role="progressbar" aria-label={`Keeping ${name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(k.here / k.all * 100)}><i style={{ transform: `scaleX(${k.here / k.all})` }} /></span>}
        <small>{says}</small></div>}
    <div className="pick night-says">
      {k.state === 'going' && <button type="button" onClick={rest}>Stop</button>}
      {(k.state === 'stopped' || k.state === 'off' || k.state === 'full') && <button type="button" onClick={() => void keep(k.want)}>Go on</button>}
      {k.state === 'asking' && <button type="button" onClick={() => void keep(k.want, { asked: true })}>Go on anyway</button>}
      {k.state === 'done' && !all && <button type="button" onClick={() => void keep('all')}>All songs, {megabytes(k.sizes.all)}</button>}
      {k.state !== 'going' && k.here > 1e5 && (sure ? <><button type="button" onClick={() => { setSure(false); void forget(); }}>Yes, remove them</button><button type="button" onClick={() => setSure(false)}>No, keep them</button></>
        : <button type="button" onClick={() => setSure(true)}>{begun || k.state === 'done' ? 'Remove them' : `Remove the ${megabytes(k.here)} already here`}</button>)}
    </div>
  </>;
}
