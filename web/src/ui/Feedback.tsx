import { useEffect, useRef, useState } from 'react';
import { feedbackText, keepFeedback, keepNotes, nameOf, readFeedback, readNotes, VOTES, withReview, type Vote } from '../core/auditions';
import { stageFor } from '../core/stage';
import { player } from '../audio/player';
import { FACE, SendIcon } from './icons';
import { Sheet } from './Sheet';

const MEANS: Record<Vote, string> = { Love: 'You will hear it more often.', Like: 'It stays.', Pass: 'It never plays again. Another one comes in.' };

/** What the text can be handed to: the phone's own share menu, else the clipboard. False when neither works. */
export async function hand(text: string): Promise<'shared' | 'copied' | 'left' | false> {
  if (navigator.share && matchMedia('(pointer:coarse)').matches) {
    try { await navigator.share({ text }); return 'shared'; } catch (e) { if ((e as Error).name === 'AbortError') return 'left'; }
  }
  try { await navigator.clipboard.writeText(text); return 'copied'; } catch { return false; }
}

/** Love it, like it or hate it: the music, the animals, the picture, the whole song. And your own words. */
export function FeedbackSheet({ song, onClose }: { song: string; onClose(): void }) {
  const [votes, setVotes] = useState(readFeedback), [notes, setNotes] = useState(readNotes);
  const [text, setText] = useState(''), [told, setTold] = useState(''), [plain, setPlain] = useState('');
  // What played when you opened this stays on the list, also after you sent it away.
  const [piece, setPiece] = useState(() => player.beds.current);
  useEffect(() => {
    if (piece) return;
    const wait = window.setInterval(() => setPiece(player.beds.current), 500);
    return () => window.clearInterval(wait);
  }, [piece]);

  const name = stageFor(song)?.name ?? song, about = piece ? nameOf(piece) : name;
  const withDraft = () => text.trim() ? [...notes, { at: Date.now(), about, text: text.trim() }] : notes;
  const keep = () => {
    const all = withDraft();
    if (all === notes) return all;
    if (keepNotes(all)) { setNotes(all); setText(''); setTold('Kept.'); } else setTold('This browser cannot keep notes. Send it now.');
    return all;
  };
  // Words you typed are never lost, however you leave.
  const draft = useRef(withDraft);
  draft.current = withDraft;
  useEffect(() => () => { const all = draft.current(); if (all.length > readNotes().length) keepNotes(all); }, []);

  const vote = (id: string, v: Vote) => {
    const next = withReview(votes, id, v), on = next.get(id)?.vote;
    setVotes(next);
    const kept = keepFeedback(next);
    if (id === piece) player.beds.judge();
    setTold(!kept ? 'This browser cannot keep your votes.' : !on ? 'Taken back.' : id !== piece ? 'Noted.' : v === 'Pass' && player.beds.allHated ? 'You hate every piece of this song, so they all stay. Try another song.' : MEANS[v]);
  };
  const send = async () => {
    const words = feedbackText(votes, keep()), how = await hand(words);
    setPlain(how ? '' : words);
    setTold(how === 'shared' ? 'Sent.' : how === 'copied' ? 'Copied. Paste it to Claude.' : how ? '' : 'Copy the text below.');
  };
  const rows: [string, string, string][] = [
    ...(piece ? [[piece, 'This music', nameOf(piece)] as [string, string, string]] : []),
    ['animals:' + song, 'The animals', 'their notes and how they move'],
    ['look:' + song, 'The picture', 'the sea of ' + name],
    ['engine:' + song, 'All of it', name],
  ];
  return <Sheet title="How is it?" onClose={onClose} right={{ label: 'Send', name: 'Send what I think', icon: <SendIcon />, onClick: () => void send() }}>
    <ul className="feel">
      {rows.map(([id, what, more]) => <li key={id} role="group" aria-label={what}>
        <span><b>{what}</b><i>{more}</i></span>
        {VOTES.map(([v, word]) => {
          const on = votes.get(id)?.vote === v, Icon = FACE[v];
          return <button key={v} type="button" className={'feel-drop ' + v} aria-pressed={on} aria-label={`${word}: ${what}`} onClick={() => vote(id, v)}>
            <span><Icon on={on} /></span><small>{word}</small></button>;
        })}
      </li>)}
    </ul>
    <p className="hint feel-told" role="status">{told || 'Music you hate stops playing. Music you love comes back more.'}</p>
    <textarea className="feel-words" aria-label="In your own words" placeholder="In your own words…" rows={2} maxLength={600} value={text} onChange={(e) => setText(e.target.value)} />
    {text.trim() && <button type="button" className="water-action" onClick={keep}>Keep this note</button>}
    {plain && <textarea className="feel-words" aria-label="Everything you said" readOnly rows={6} value={plain} onFocus={(e) => e.target.select()} />}
    {notes.length > 0 && <ul className="feel-notes">{notes.map((n, i) => <li key={n.at + '-' + i}><span>{n.text}<i>{n.about}</i></span>
      <button type="button" aria-label={'Throw away: ' + n.text} onClick={() => { const left = notes.filter((x) => x !== n); setNotes(left); keepNotes(left); }}>×</button></li>).reverse()}</ul>}
  </Sheet>;
}
