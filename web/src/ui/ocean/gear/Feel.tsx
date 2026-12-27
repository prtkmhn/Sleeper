import { useEffect, useRef, useState } from 'react';
import { player } from '../../../audio/player';
import { feedbackText, keepFeedback, keepNotes, nameOf, readFeedback, readNotes, VOTES, withReview, type Vote } from '../../../core/auditions';
import { modeById } from '../../../core/modes';
import { stageFor } from '../../../core/stage';
import { nextSong, useSession } from '../../../state/session';
import { hand } from '../../Feedback';
import { Sheet } from '../kit';
import { Main, Note, Pick } from '../parts';

const MEANS: Record<Vote, string> = { Love: 'You will hear it more often.', Like: 'It stays.', Pass: 'It never plays again. Another one comes in.' };

/** Love it, like it or hate it, and your own words. What it does is the same as on the old page (ui/Feedback.tsx). */
export function Feel() {
  const { modeId } = useSession(), [song] = useState(modeId), name = stageFor(song)?.name ?? modeById(song).name, [votes, setVotes] = useState(readFeedback), [notes, setNotes] = useState(readNotes), [text, setText] = useState(''), [told, setTold] = useState(''), [plain, setPlain] = useState('');
  // What played when you opened this stays on the list, also after you sent it away.
  const [piece, setPiece] = useState(() => player.beds.current);
  useEffect(() => { if (piece) return; const t = window.setInterval(() => setPiece(player.beds.current), 500); return () => clearInterval(t); }, [piece]);
  const about = piece ? nameOf(piece) : name, withDraft = () => text.trim() ? [...notes, { at: Date.now(), about, text: text.trim() }] : notes;
  const keep = () => { const all = withDraft(); if (all === notes) return all; if (keepNotes(all)) { setNotes(all); setText(''); setTold('Kept.'); } else setTold('This browser cannot keep notes. Send it now.'); return all; };
  // Words you typed are never lost, however you leave.
  const draft = useRef(withDraft); draft.current = withDraft;
  useEffect(() => () => { const all = draft.current(); if (all.length > readNotes().length) keepNotes(all); }, []);
  const vote = (id: string, v: Vote) => {
    const next = withReview(votes, id, v), on = next.get(id)?.vote, kept = keepFeedback(next); setVotes(next); if (id === piece) player.beds.judge(); if (id === 'engine:' + modeId && on === 'Pass') nextSong();
    setTold(!kept ? 'This browser cannot keep your votes.' : !on ? 'Taken back.' : id !== piece ? id.startsWith('engine:') && v !== 'Like' ? MEANS[v] : 'Noted.' : v === 'Pass' && player.beds.allHated ? 'You hate every piece of this song, so they all stay. Try another song.' : MEANS[v]);
  };
  const send = async () => { const words = feedbackText(votes, keep()), how = await hand(words); setPlain(how ? '' : words); setTold(how === 'shared' ? 'Sent.' : how === 'copied' ? 'Copied. Paste it to Claude.' : how ? '' : 'Copy the text below.'); };
  const rows: [string, string, string][] = [...(piece ? [[piece, 'This music', nameOf(piece)] as [string, string, string]] : []), ['animals:' + song, 'The animals', 'Their notes and how they move'], ['look:' + song, 'The picture', 'The sea of ' + name], ['engine:' + song, 'All of it', name]];
  return <Sheet title="How is it?" door="calm" scroll more={[{ label: 'Send what I think', onClick: () => void send() }]}>
    <Note><span role="status">{told || 'Music you hate stops playing. Music you love comes back more.'}</span></Note>
    <div className="say-lines">{rows.map(([id, what, line]) => <div key={id} className="say-line still"><b>{what}</b><small>{line}</small><Pick name={what} now={votes.get(id)?.vote} list={VOTES.map(([v, word]) => [v, word, `${word}: ${what}`] as const)} onPick={(v) => vote(id, v)} /></div>)}
      <textarea className="line-field" aria-label="In your own words" placeholder="In your own words…" rows={2} maxLength={600} value={text} onChange={(e) => setText(e.target.value)} />
      {text.trim() && <Main onClick={keep}>Keep it</Main>}
      {plain && <textarea className="line-field small" aria-label="Everything you said" readOnly rows={6} value={plain} onFocus={(e) => e.target.select()} />}
      {notes.map((n) => <div key={n.at + n.text} className="say-line still"><small>{n.text}<br />{n.about}</small><button type="button" className="quiet-word-2" aria-label={'Throw away: ' + n.text} onClick={() => { const left = notes.filter((x) => x !== n); setNotes(left); keepNotes(left); }}>Throw away</button></div>).reverse()}</div>
  </Sheet>;
}
