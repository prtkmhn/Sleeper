import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cancel, fetchVoice, forgetVoice, LONGEST, linesOf, look, MEGABYTES, MOST, prepare, ready, setText, speakOwn, useOwn } from '../../../voice/own';
import { SPEAKERS } from '../../../voice/lines';
import { setWho, useVoice } from '../../../voice/voice';
import { useRide } from '../../ride/kit';
import { Sheet } from '../kit';
import { Main, Note, Step, useKeys } from '../parts';

/** You write a few lines, and the phone says them by itself. The voice for that is fetched once, and only after you said yes. */
export default function OwnWords({ back }: { back(): void }) {
  const { say, close } = useRide(), v = useVoice(), o = useOwn(), [ask, setAsk] = useState<'fetch' | 'forget' | null>(null), [set, setSet] = useState(false), covered = useKeys(), field = useRef<HTMLTextAreaElement>(null), gone = useRef(false);
  const who = SPEAKERS.find(([w]) => w === v.who)![1], lines = linesOf(o.text), some = lines.length > 0;
  useEffect(() => { gone.current = false; void look(); return () => { gone.current = true; }; }, []);
  useEffect(() => { let on = true; void ready(v.who).then((r) => { if (on) setSet(r); }); return () => { on = false; }; }, [o.text, v.who, o.making, o.voice]);
  useLayoutEffect(() => { const f = field.current; if (f) { f.style.height = '0'; f.style.height = f.scrollHeight + 'px'; } }, [o.text, ask, o.voice, o.making]);
  const begin = () => { if (gone.current) return; speakOwn(); say(`${who} is with you.`); close(); };
  // Once the words are ready a touch starts them: a phone lets nothing sound that nobody touched. While the music plays it already may.
  const go = async () => {
    if (!some) { field.current?.focus(); return; } field.current?.blur();
    if (set) { begin(); return; }
    if (o.voice !== 'here') { setAsk('fetch'); return; }
    if (await prepare()) setSet(true);
  };
  const fetchIt = async () => { setAsk(null); if (await fetchVoice() && linesOf(o.text).length && await prepare()) setSet(true); };
  const page = (inner: React.ReactNode, more?: { label: string; onClick(): void; on?: boolean }[]) => <Step back={ask ? () => setAsk(null) : back}><Sheet title="Your own words" door="calm" more={more}><div className="middle voice-own" style={covered ? { paddingBottom: covered } : undefined}>{inner}</div></Sheet></Step>;

  if (o.voice === 'unable') return page(<><Note>This phone cannot speak your own words. Everything else on the Voice page works as always.</Note><Main onClick={back}>Back</Main></>);
  if (o.voice === 'fetching') return page(<><p className="big-time" role="status">{Math.floor(o.got * 100)}<small> %</small></p><Note>The voice is on its way. You can go on listening.</Note><button type="button" className="quiet-word-2" onClick={cancel}>Cancel</button></>);
  if (o.making) return page(<><p className="big-time" role="status">{o.making.done}<small> of {o.making.all}</small></p><Note>{who} learns your words. Each line is made only once.</Note><button type="button" className="quiet-word-2" onClick={cancel}>Cancel</button></>);
  if (ask === 'fetch') return page(<><Note>For your own words the voice has to come to this phone: {MEGABYTES} MB, once. After that it works without internet, and your words never leave this phone.</Note><Main onClick={() => void fetchIt()}>Get the voice</Main><button type="button" className="quiet-word-2" onClick={() => setAsk(null)}>Not now</button></>);
  if (ask === 'forget') return page(<><Note>The voice goes and gives back {MEGABYTES} MB. Lines that are ready stay.</Note><Main onClick={() => { void forgetVoice(); setAsk(null); }}>Remove it</Main><button type="button" className="quiet-word-2" onClick={() => setAsk(null)}>Keep it</button></>);
  return page(<>
    <textarea ref={field} className="line-field" rows={3} value={o.text} maxLength={MOST * LONGEST / 2} aria-label="Your own words, one thought on each line" placeholder={'I am proud of today.\nI can rest now.'} onChange={(e) => setText(e.target.value)} spellCheck={false} />
    <Note>{o.trouble || (some ? set ? 'They are ready.' : `${lines.length} ${lines.length === 1 ? 'line' : 'lines'}. Nothing you write leaves this phone.` : 'One thought on each line, in English.')}</Note>
    <Main onClick={() => void go()}>{!some ? 'Write' : set ? 'Listen' : `Let ${who} say it`}</Main>
  </>, [...SPEAKERS.map(([id, name]) => ({ label: name, on: v.who === id, onClick: () => setWho(id) })), ...o.voice === 'here' ? [{ label: 'Remove the voice', onClick: () => setAsk('forget') }] : []]);
}
