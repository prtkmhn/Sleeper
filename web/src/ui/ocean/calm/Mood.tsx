import { useEffect, useRef, useState } from 'react';
import { startPrompt } from '../../../state/session';
import { settings } from '../../../state/store';
import { useRide } from '../../ride/kit';
import { heard, MOODS, takeWords } from '../../ride/pages/music';
import { Sheet, Word } from '../kit';
import { Main, Pick, Step } from '../parts';

/** So long the words of what was chosen stand there before you swim there. */
const READ = 1500;
export const TRY = ['Rainy evening, 30 min', 'Deep work', 'Brown noise', 'Baby sleep'];
export const LINES: Record<string, string> = { tired: 'Sleep, for 90 minutes', stressed: 'Slow and soft', happy: 'Bright and full', calm: 'Soft and warm' };

/** How you feel, in one word or in your own. The music changes, and you swim to where it lives. */
export function Mood() {
  const { say, close, back } = useRide(), [asked] = useState(takeWords), [words, setWords] = useState(asked), [text, setText] = useState(''), [mine, setMine] = useState(''), field = useRef<HTMLInputElement>(null), timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const done = (said: string) => { say(said); clearTimeout(timer.current); timer.current = window.setTimeout(close, READ); };
  const tell = (wish = text) => { if (!wish.trim()) { field.current?.focus(); return; } field.current?.blur(); setMine('words'); void startPrompt(wish); done(heard(wish)); };
  if (words) return <Step back={() => { if (asked) back(); else setWords(false); }}><Sheet title="Say it in words" door="calm"><form className="middle tell" onSubmit={(e) => { e.preventDefault(); tell(); }}>
    <input ref={field} type="text" className="line-field" aria-label="Say how you feel, or what you need" placeholder="How do you feel?" value={text} maxLength={240} enterKeyHint="go" autoComplete="off" autoFocus onChange={(e) => { setText(e.target.value); setMine(''); }} />
    <Pick name="For example" now={mine ? text : undefined} list={TRY.map((w) => [w, w] as const)} onPick={(w) => { setText(w); tell(w); }} />
    <Main onClick={() => tell()}>Play</Main>
  </form></Sheet></Step>;
  return <Sheet title="How do you feel?" door="calm" more={[{ label: 'Say it in words', onClick: () => setWords(true) }]}><div className="four" role="group" aria-label="How do you feel?">
    {MOODS.map((m) => <Word key={m.id} on={mine === m.id} small={LINES[m.id]} onClick={() => { setMine(m.id); settings.set({ tide: m.tide }); void startPrompt(m.ask); done(m.said); }}>{m.name}</Word>)}
  </div></Sheet>;
}
