import { lazy, Suspense, useState } from 'react';
import { minutesOf, READINGS, readingById, SPEAKERS, type Reading, type Who } from '../../../voice/lines';
import { setLoud, setWho, speak, stopVoice, useVoice } from '../../../voice/voice';
import { useRide } from '../../ride/kit';
import { Sheet } from '../kit';
import { clamp, Line, Lines, Main, Note, StepBow, useVeil } from '../parts';
import './voice.css';

/** What needs the phone's own voice comes only when somebody opens it. */
const OwnWords = lazy(() => import('./OwnWords'));
export const nameOf = (who: Who) => SPEAKERS.find(([w]) => w === who)![1];
export const titleOf = (id: string) => readingById(id)?.name ?? 'Your own words';
const GROUPS = [['set', 'Kind words, again and again'], ['guide', 'Somebody leads you']] as const;
/** How loud, in words. */
export const sayLoud = (v: number) => v < .2 ? 'Barely there' : v < .4 ? 'Quiet' : v < .62 ? 'Beside you' : v < .85 ? 'Clear' : 'Close';

/** A calm voice over the music. You choose what it says and who says it, and then the sea is alone with you again. */
export function Voice() {
  const { say, close } = useRide(), v = useVoice(), [page, setPage] = useState<'now' | 'list' | 'own'>(v.on ? 'now' : 'list'), here = v.on || page !== 'now' ? page : 'list';
  useVeil(here === 'now' ? .1 : .6);
  const who = nameOf(v.who), choose = (r: Reading) => { speak(r.id); say(r.kind === 'guide' ? `${r.name}. ${who} begins in a moment.` : `${who} is with you.`); close(); };
  if (here === 'own') return <Suspense fallback={<Sheet title="Your own words" door="calm" />}><OwnWords back={() => setPage('list')} /></Suspense>;
  const speakers = SPEAKERS.map(([id, name]) => ({ label: name, on: v.who === id, onClick: () => setWho(id) }));
  if (here === 'now') return <Sheet title={titleOf(v.on!)} door="calm" more={[...v.on === 'own' ? [] : speakers, { label: 'Something else', onClick: () => setPage('list') }]}><div className="middle voice-now">
    <Loud />
    <Main onClick={() => { stopVoice(); say('The music plays on.'); close(); }} name="Stop the voice">Stop</Main>
    <Note>{v.coming ? 'One moment.' : readingById(v.on!)?.kind === 'guide' ? 'It ends by itself. The music stays.' : 'It goes on until you stop it.'}</Note>
  </div></Sheet>;
  return <Sheet title="Voice" door="calm" scroll more={speakers}>
    {v.trouble && <Note>{v.trouble}</Note>}
    {GROUPS.map(([g, word]) => <section key={g}><h3 className="group-word">{word}</h3><Lines name={word}>
      {READINGS.filter((r) => r.kind === g).map((r) => <Line key={r.id} on={(v.on ?? v.last) === r.id} value={r.kind === 'guide' ? `${minutesOf(r, v.who)} min` : ''} small={r.say} onClick={() => choose(r)}>{r.name}</Line>)}
    </Lines></section>)}
    <section><h3 className="group-word">Or say it yourself</h3><Lines><Line on={(v.on ?? v.last) === 'own'} small={`Write a few lines, and ${who} says them`} onClick={() => setPage('own')}>Your own words</Line></Lines></section>
  </Sheet>;
}

/** The bow of the voice: in the middle it stands clearly but softly above the music. */
export function Loud() {
  const { loud } = useVoice(), nudge = (by: number) => setLoud(clamp(loud + by * .1));
  return <div className="voice-loud"><StepBow name="How loud the voice is" value={loud} rest={.5} wide={220} says={sayLoud(loud)} onNudge={nudge} onChange={setLoud} /><small aria-hidden="true">{sayLoud(loud)}</small></div>;
}

/** On the open sea: only while a voice speaks, and only when you have called the words up. */
export function HushVoice({ off }: { off: boolean }) {
  const { on } = useVoice();
  return on ? <button type="button" className="hush-voice" data-on={!off || undefined} tabIndex={off ? -1 : 0} aria-hidden={off || undefined} onClick={stopVoice}>Stop the voice</button> : null;
}
