import { useEffect, useRef, useState } from 'react';
import { startPrompt } from '../../../state/session';
import { settings } from '../../../state/store';
import { grid, Page, Pill, Pills, Rings, usePause, useRide, type Box, type Scene } from '../kit';
import { BIG, heard, MOODS, roomFor, takeWords } from './music';
import './music.css';

/** So long the words of what was chosen stand there before you are back on the ride. */
const READ = 1700;
const TRY = ['Rainy evening, 30 min', 'Deep work', 'Brown noise', 'Baby sleep'];

/** Four faces, each only a line. One tap and the music fits. */
export function Mood() {
  const { say, close, back } = useRide(), pause = usePause(), [asked] = useState(takeWords), [words, setWords] = useState(asked), [text, setText] = useState(''), [mine, setMine] = useState('');
  const field = useRef<HTMLInputElement>(null), timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const done = (said: string) => { say(said); clearTimeout(timer.current); timer.current = window.setTimeout(close, READ); };
  const feel = (m: typeof MOODS[number]) => { setMine(m.id); settings.set({ tide: m.tide }); void startPrompt(m.ask); done(m.said); };
  const tell = (wish = text) => { if (!wish.trim()) { field.current?.focus(); return; } field.current?.blur(); setMine('words'); void startPrompt(wish); done(heard(wish)); };

  const scene = (_t: number, box: Box): Scene => ({ over(g, t) {
    if (words) return;
    grid(roomFor(box, 62), 4, BIG).rings.forEach(({ x, y, r }, i) => {
      const { tint, face } = MOODS[i], f = g.createRadialGradient(x, y - r * .2, r * .1, x, y, r);
      f.addColorStop(0, `rgba(${tint},.05)`); f.addColorStop(.7, `rgba(${tint},.14)`); f.addColorStop(1, `rgba(${tint},.38)`);
      g.fillStyle = f; g.beginPath(); g.arc(x, y, r - 1, 0, Math.PI * 2); g.fill();
      g.beginPath();
      for (let k = 0; k <= 60; k++) { const u = k / 60; g.lineTo(x + (u - .5) * .92 * r, y - r * .22 + face(u, t) * r); }
      g.lineCap = g.lineJoin = 'round'; g.strokeStyle = `rgba(${tint},.22)`; g.lineWidth = r * .13; g.stroke(); g.strokeStyle = '#fff4d6'; g.lineWidth = r * .042; g.stroke();
    });
  } });

  if (words) return <Page title="Say it in words" main={text.trim() && !mine ? { icon: 'play', label: 'Play', onClick: () => tell() } : pause} left={{ icon: 'chevron-left', label: 'Back', onClick: () => { if (asked) back(); else setWords(false); } }}>{(box) =>
    <form className="mood-words" style={{ top: box.y0 + 16 * box.u }} onSubmit={(e) => { e.preventDefault(); tell(); }}>
      <input ref={field} className="page-field" aria-label="Say how you feel, or what you need" placeholder="How do you feel?" value={text} maxLength={240} enterKeyHint="go" autoComplete="off" autoFocus onChange={(e) => { setText(e.target.value); setMine(''); }} />
      <Pills label="For example">{TRY.map((w) => <Pill key={w} onClick={() => { setText(w); tell(w); }}>{w}</Pill>)}</Pills>
    </form>}</Page>;
  return <Page title="How do you feel?" scene={scene}>{(box) => {
    const room = roomFor(box, 62), { rings } = grid(room, 4, BIG), last = rings[3];
    return <>
      <Rings box={room} {...BIG} label="How do you feel?" items={MOODS.map((m) => ({ id: m.id, label: m.name, bare: true, on: mine === m.id, face: <span className="mood-face" />, onOpen: () => feel(m) }))} />
      <div className="mood-more" style={{ top: last.y + last.r + 20 * box.u }}><Pill onClick={() => setWords(true)}>Say it in words</Pill></div>
    </>;
  }}</Page>;
}
