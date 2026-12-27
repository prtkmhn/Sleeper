// Four lines for the pages of settings, each complete in itself: put it anywhere on a page of the ocean, it needs nothing.
// SnoreRow, HeadRow (nothing where there are no AirPods to ask), OfflineRow and AwakeRow. A line that this device cannot use says why, or is not there.
import { useEffect, useState, type ReactNode } from 'react';
import { canHold } from './awake';
import { can } from './bridge';
import { getSession } from '../state/session';
import { hush, listen, listening, useListening, where } from './listen';
import { book, useBook } from './nights';
import { canKeep, forget, keep, megabytes, rest, resume, useKept } from './offline';
import './night.css';

/** A large word that is on or off, and a quiet line about it. */
function Line({ label, on, onChange, children }: { label: string; on: boolean; onChange(on: boolean): void; children?: ReactNode }) {
  return <div className="night-line">
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => { onChange(!on); navigator.vibrate?.(6); }}><b>{label}</b><i>{on ? 'On' : 'Off'}</i></button>
    {children && <p>{children}</p>}
  </div>;
}
const Say = ({ onClick, children }: { onClick(): void; children: ReactNode }) => <button type="button" className="night-say" onClick={onClick}>{children}</button>;

/** Snoring beside you, covered by soft noise. */
export function SnoreRow() {
  const { snore } = useBook(), now = useListening(), at = where();
  if (!at) return <div className="night-line"><b>Cover snoring</b><p>The iPhone app can listen for snoring and lay soft noise over it. In a phone’s browser an open microphone would spoil the music.</p></div>;
  const turn = async (on: boolean) => {
    book.set({ snore: on }); if (!on) return;
    // The question for the microphone belongs to this touch. Without music there is nothing to listen for yet.
    await listen(); if (listening() === 'on' && !(book.get().snore && getSession().playing)) hush();
  };
  return <Line label="Cover snoring" on={snore} onChange={(on) => void turn(on)}>
    {snore && now === 'no' ? 'Lull may not use the microphone. You can allow it in the settings of this device.'
      : <>When somebody snores, soft noise comes up for ten minutes and goes again. Lull listens only while music plays. It counts, it records nothing, and nothing leaves this {at === 'app' ? 'phone' : 'computer'}.{at === 'app' && ' The orange dot at the top shows that the microphone is on.'}</>}
  </Line>;
}

/** The music stays in the room while your head turns. Only the iPhone app with AirPods knows how it turns. */
export function HeadRow() {
  const { head } = useBook(); if (!can.head) return null;
  return <Line label="Turn with my head" on={head} onChange={(on) => book.set({ head: on })}>With AirPods the music stays where it is when you turn your head, as if it were in the room.</Line>;
}

/** The screen stays on while you swim. */
export function AwakeRow() {
  const { stay } = useBook(); if (!canHold()) return null;
  return <Line label="Keep the screen on" on={stay} onChange={(on) => book.set({ stay: on })}>While you swim. A few minutes after your last touch it may go dark, and at night always.</Line>;
}

const device = () => matchMedia('(pointer:coarse)').matches ? 'phone' : 'computer';
/** All the music without internet. */
export function OfflineRow() {
  const k = useKept(), [sure, setSure] = useState(false), here = device(), part = `${megabytes(k.here).replace(' MB', '')} of ${megabytes(k.all)}`;
  useEffect(() => { if (!can.inside) void resume(); }, []);
  if (can.inside) return <div className="night-line"><b>Without internet</b><p>All songs are inside the app. They always play.</p></div>;
  if (!canKeep()) return <div className="night-line"><b>Without internet</b><p>This browser cannot keep songs.</p></div>;
  const all = k.want === 'all', loved = k.sizes.loved > 0 && k.sizes.loved < k.sizes.all * .98, name = all ? 'All songs' : 'The songs you love';
  const away = sure ? <Say onClick={() => { setSure(false); void forget(); }}>Yes, remove them</Say> : <Say onClick={() => setSure(true)}>Remove</Say>, some = k.here > 1e5;
  return <div className="night-line" role="group" aria-label="Keep songs without internet">
    <b>{k.state === 'done' ? `${name} are on this ${here}` : k.state === 'none' ? `Keep all songs on this ${here}` : `Keeping ${name[0].toLowerCase()}${name.slice(1)}`}</b>
    {k.state !== 'none' && k.state !== 'done' && k.all > 0 && <span className="night-tide" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(k.here / k.all * 100)}><span style={{ transform: `scaleX(${k.here / k.all})` }} /></span>}
    <p aria-live="polite">{k.state === 'none' ? k.ready ? `They need about ${megabytes(k.sizes.all)} and then play without internet. Best with Wi-Fi.` : 'They then play without internet.'
      : k.state === 'done' ? `${megabytes(k.all)}. They play without internet.`
      : k.state === 'going' ? `${part} are here.` : k.state === 'stopped' ? `${part} are here. It has stopped.`
      : k.state === 'asking' ? `${part} are here. This may be mobile data.` : k.state === 'full' ? `There is not enough space on this ${here}. It needs ${megabytes(k.all - k.here)}${k.free !== undefined ? `, and ${megabytes(k.free)} are free` : ''}.`
      : `${part} are here. No internet now. It goes on by itself.`}</p>
    <div className="night-says">
      {k.state === 'none' && k.ready && <Say onClick={() => void keep('all')}>Keep them all</Say>}
      {k.state === 'none' && k.ready && loved && <Say onClick={() => void keep('loved')}>Only the ones you love, {megabytes(k.sizes.loved)}</Say>}
      {k.state === 'going' && <Say onClick={rest}>Stop</Say>}
      {(k.state === 'stopped' || k.state === 'off' || k.state === 'full') && <Say onClick={() => void keep(k.want)}>Go on</Say>}
      {k.state === 'asking' && <Say onClick={() => void keep(k.want, { asked: true })}>Go on anyway</Say>}
      {k.state === 'done' && !all && <Say onClick={() => void keep('all')}>Keep all songs, {megabytes(k.sizes.all)}</Say>}
      {k.state !== 'going' && some && away}
    </div>
  </div>;
}
