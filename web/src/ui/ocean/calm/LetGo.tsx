import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { player } from '../../../audio/player';
import { useRide } from '../../ride/kit';
import { pen } from '../../wonder/pen';
import { Sheet } from '../kit';
import { clamp, Main, Note, stillness, useKeys } from '../parts';
import { pointsOf, turnOf, type Letter } from './ink';

/** Everything goes in so many gusts, so a long thought is gone as soon as a short one. */
export const GROUPS = 5, GUST = .15;
/** From the press until the last letter is gone, in seconds; the last lights have left just after. */
export const GONE = 1.9, SWEPT = 2.9;
/** So long "It is gone" stands there before the water is empty again. */
const REST = 2600, SHOAL = 15;
/** The more there is to say, the smaller the letters: it always fits the water above you. In units of the drawing. */
export const sizeFor = (text: string) => { const n = text.length, word = Math.max(0, ...text.split(/\s+/).map((w) => w.length)); return Math.min(n < 24 ? 48 : n < 48 ? 40 : n < 90 ? 33 : 27, Math.max(20, 330 / Math.max(1, word * .5))); };

type Stage = 'empty' | 'some' | 'going' | 'gone';
/** What is on your mind, in large letters on the water. You let go, and it breaks into light. Nothing of it is kept or sent. */
export function LetGo() {
  const { world } = useRide(), lights = world.lights, calm = useMemo(stillness, []), covered = useKeys();
  const [stage, setStage] = useState<Stage>('empty'), [text, setText] = useState(''), typed = text.trim();
  const field = useRef<HTMLTextAreaElement>(null), shown = useRef<HTMLParagraphElement>(null), trail = useRef<SVGPathElement>(null), way = useRef(''), timers = useRef<number[]>([]), writing = useRef(false), start = useRef<{ clientX: number; clientY: number } | null>(null), wrote = useRef(false);
  const hand = useMemo(() => lights && pen(lights, (n) => Math.floor(n / SHOAL) % GROUPS), [lights]);
  const later = (ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, ms)); };
  const clean = useCallback(() => { timers.current.forEach(clearTimeout); timers.current = []; hand?.wipe(); writing.current = false; way.current = ''; trail.current?.setAttribute('d', ''); }, [hand]);
  useEffect(() => { clean(); return clean; }, [clean]);
  // The keyboard waits until somebody touches the words.
  useEffect(() => field.current?.blur(), []);
  // The field is as high as what stands in it.
  useLayoutEffect(() => { const f = field.current; if (f) { f.style.height = '0'; f.style.height = f.scrollHeight + 'px'; } }, [text, stage]);

  const ink = (x: number, y: number, first?: boolean) => { way.current += `${first ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`; if (first) way.current += `l.1 0`; trail.current?.setAttribute('d', way.current); };
  // A finger that moves writes. One that only taps wants the keyboard.
  const down = (e: PointerEvent<HTMLDivElement>) => {
    wrote.current = false; if (e.button !== 0 || writing.current || stage === 'going' || stage === 'gone') return;
    e.currentTarget.setPointerCapture(e.pointerId); start.current = { clientX: e.clientX, clientY: e.clientY };
  };
  const move = (e: PointerEvent) => {
    const from = start.current;
    if (from && hand && Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) > 6) { start.current = null; field.current?.blur(); writing.current = wrote.current = true; hand.down(from); ink(from.clientX, from.clientY, true); setStage('some'); }
    if (writing.current) for (const q of e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]) { hand!.move(q); ink(q.clientX, q.clientY); }
  };
  const up = () => { start.current = null; writing.current = false; hand?.up(); };
  const again = () => { clean(); setText(''); setStage('empty'); };

  const some = (stage !== 'empty' && stage !== 'gone') || !!typed, letGo = () => {
    if (!some) { field.current?.focus(); return; }
    field.current?.blur(); up(); setStage('going'); navigator.vibrate?.(10);
  };
  // The words lie still for one more picture, now letter by letter; then their light is sown exactly where they are.
  useLayoutEffect(() => {
    if (stage !== 'going') return;
    const p = shown.current;
    if (p && typed) {
      const style = getComputedStyle(p), size = parseFloat(style.fontSize), font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`, spans = [...p.querySelectorAll<HTMLElement>('i')], g = document.createElement('canvas').getContext('2d'); if (g) g.font = font;
      const m = g?.measureText('M'), over = m?.fontBoundingBoxAscent ?? size * .95, under = m?.fontBoundingBoxDescent ?? size * .3;
      // A letter stands in the middle of its line, whose height is not that of the font.
      const found: Letter[] = spans.map((e) => { const r = e.getBoundingClientRect(); return { ch: e.textContent!, x: r.left, y: r.top + (r.height - over - under) / 2 + over }; });
      const from = Math.min(...found.map((l) => l.x)), to = Math.max(...found.map((l) => l.x + size * .4));
      spans.forEach((e, i) => { e.style.setProperty('--turn', String(turnOf(found[i].x, from, to, GROUPS))); e.style.setProperty('--n', String((i * 7919) % 11 / 10)); });
      const half = innerWidth / 2; for (const [x, y] of pointsOf(found, font, size, 760)) lights?.put(x / half - 1, (innerHeight / 2 - y) / half, turnOf(x, from, to, GROUPS));
    }
    let heard = 0;
    lights?.letGo((n, u, v) => {
      // They go with a few soft low notes, never two at once.
      const now = performance.now(); if (n < 0 || now - heard < 330) return; heard = now;
      player.conduct({ kind: 'accent', x: clamp(u, -1, 1), y: clamp(v * .4 - .3, -.8, .1) });
    });
    later(GONE * 1000, () => { setText(''); setStage('gone'); }); later(SWEPT * 1000, () => hand?.wipe()); later(GONE * 1000 + REST, again);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  const going = stage === 'going', drawn = stage === 'some' && !typed;
  return <Sheet title="Let go" bare five={false}>
    <div className="pad" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={() => { if (!wrote.current) field.current?.focus(); }} onContextMenu={(e) => e.preventDefault()} />
    <svg className="trail" aria-hidden="true" data-going={going || stage === 'gone' || undefined}><path ref={trail} /></svg>
    <div className="mind" style={{ '--size': sizeFor(text) } as CSSProperties} data-calm={calm || undefined} data-light={!!lights || undefined}>
      {going ? typed && <p ref={shown} aria-hidden="true">{typed.split(/(\s+)/).map((w, k) => /\s/.test(w) ? w.includes('\n') ? <br key={k} /> : ' ' : <span key={k}>{[...w].map((ch, i) => <i key={i}>{ch}</i>)}</span>)}</p>
        : stage !== 'gone' && !drawn && <textarea ref={field} value={text} rows={1} maxLength={140} autoComplete="off" spellCheck={false} enterKeyHint="go" aria-label="What is on your mind?" placeholder="What is on your mind?"
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (typed) letGo(); } }} />}
      {stage === 'gone' && <p className="is-gone">It is gone</p>}
    </div>
    <div className="low" data-quiet={going || stage === 'gone' || undefined} style={covered ? { bottom: covered + 6 } : undefined}>
      {!some && <Note>Type it, or write it with your finger. Nothing is kept or sent.</Note>}
      <Main onClick={letGo}>{some ? 'Let go' : 'Write'}</Main>
      {some && <button type="button" className="quiet-word-2" onClick={again}>Start over</button>}
    </div>
    <p className="picker-sr-only" role="status">{stage === 'gone' ? 'It is gone' : going ? 'Watch it go' : ''}</p>
  </Sheet>;
}
