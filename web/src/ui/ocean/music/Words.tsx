import { useEffect, useRef, useState } from 'react';
import { Glyph } from '../../ride/glyphs';
import { useRide } from '../../ride/kit';
import { Sheet } from '../kit';
import { songFromWords } from './worlds';

export const WISHES = ['Rain on a wooden boat', 'Slow piano for a tired evening', 'Bright and quick, for a morning run', 'A lullaby under the ice'];
/** A new song from your words. It is made here on the device, then it plays, and it stays under More songs. */
export function Words() {
  const { song, say } = useRide(), [text, setText] = useState(''), [made, setMade] = useState<{ id: string; name: string }>(), [busy, setBusy] = useState(false), field = useRef<HTMLInputElement>(null), here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const wish = async (words = text) => {
    const w = words.trim(); if (!w) { field.current?.focus(); return; } if (busy) return;
    field.current?.blur(); setBusy(true); setMade(undefined);
    try { const s = await songFromWords(w); if (here.current) { setMade(s); song(s.id); } } catch { if (here.current) say('That did not work. Try other words.'); } finally { if (here.current) setBusy(false); }
  };
  return <Sheet title="Your words, a song" door="music" scroll>
    <form className="wish" onSubmit={(e) => { e.preventDefault(); void wish(); }}>
      <div><input ref={field} className="page-field" aria-label="What should the song be like?" placeholder="What should it be like?" value={text} maxLength={240} enterKeyHint="go" autoComplete="off" onChange={(e) => setText(e.target.value)} />{text.trim() && <button type="submit" aria-label="Make the song"><Glyph name="play" size={26} /></button>}</div>
      <p className="page-note" role="status">{busy ? 'One moment' : made ? <>It plays now: <b>{made.name}</b></> : 'Or touch one of these:'}</p>
      <div className="wishes" role="group" aria-label="For example">{WISHES.map((w) => <button key={w} type="button" className="word" onClick={() => { setText(w); void wish(w); }}><b>{w}</b></button>)}</div>
    </form></Sheet>;
}
