import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { player } from '../../audio/player';
import { Breath } from '../../core/breath';
import { thin, type Stroke } from '../../core/shapes';
import { getSession, toggle } from '../../state/session';
import { settings, useSettings } from '../../state/store';
import type { World } from '../../world';
import { everyFrame } from '../../world/pace';
import { want } from '../water/tide';
import { letters } from './letters';
import './wonder.css';

export type WonderId = 'breathe' | 'letgo' | 'draw';
type Lights = NonNullable<World['lights']>;
interface Props { lights: Lights; onClose(word?: string): void; /** On the ride: above the clouds instead of in the sea. */ sky?: boolean }

/** Three things that happen in the sea itself. Nothing is in front of it but a few words. */
export function Wonder({ id, ...props }: Props & { id: WonderId }) {
  const root = useRef<HTMLDivElement>(null);
  const close = useRef(props.onClose); close.current = props.onClose;
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null, html = document.documentElement;
    want.away = true; html.dataset.wonder = id;
    root.current!.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); close.current(); } };
    window.addEventListener('keydown', key);
    return () => { want.away = false; delete html.dataset.wonder; window.removeEventListener('keydown', key); back?.focus?.({ preventScroll: true }); };
  }, [id]);
  const Page = id === 'breathe' ? Breathe : Write;
  return <div ref={root} className="wonder" role="dialog" aria-modal="true" aria-label={NAME[id]} tabIndex={-1}><Page {...props} draw={id === 'draw'} /></div>;
}
const NAME: Record<WonderId, string> = { breathe: 'Breathe', letgo: 'Let go', draw: 'Draw' };

const onControl = (e: PointerEvent) => !!(e.target as Element).closest('button,input,form');

function Breathe({ lights, onClose, sky }: Props) {
  const [phase, setPhase] = useState('Breathe in'), [hint, setHint] = useState(true), [bare, setBare] = useState(false);
  const breath = useRef<Breath>(), pad = useRef<HTMLDivElement>(null), touched = useRef(performance.now());
  useEffect(() => {
    const b = breath.current = new Breath(sky ? 1.2 : undefined), full = settings.get().volume;
    if (!getSession().playing && !getSession().starting) toggle();
    let last = performance.now(), was: string = '', said = '', heard = -1, rested = false;
    touched.current = last;
    const run = (now: number) => {
      const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now;
      const k = b.step(dt);
      lights.breathe(k);
      const word = sky && b.resting ? b.phase === 'in' ? 'Hold' : 'Rest' : b.phase === 'in' ? 'Breathe in' : 'Breathe out';
      if (word !== said) { said = word; setPhase(word); }
      if (b.phase !== was) { was = b.phase; navigator.vibrate?.(b.phase === 'in' ? 14 : 7); }
      // The music breathes too, never louder than you set it.
      const v = full * (.7 + .3 * k);
      if (Math.abs(v - heard) > .004) { heard = v; player.setVolume(v); }
      if (b.count >= 3) setHint(false);
      const idle = now - touched.current > 14000;
      if (idle !== rested) { rested = idle; setBare(idle); }
    };
    everyFrame.add(run);
    return () => { everyFrame.delete(run); lights.breathe(null); player.setVolume(settings.get().volume); };
  }, [lights, sky]);
  const down = () => { touched.current = performance.now(); breath.current?.press(); }, up = () => { breath.current?.release(); };
  useEffect(() => {
    const press = (e: KeyboardEvent) => { if (e.key === ' ' && !(e.target as Element).closest('button')) { e.preventDefault(); if (e.type === 'keyup') up(); else if (!e.repeat) down(); } };
    window.addEventListener('keydown', press); window.addEventListener('keyup', press); window.addEventListener('blur', up);
    return () => { window.removeEventListener('keydown', press); window.removeEventListener('keyup', press); window.removeEventListener('blur', up); };
  }, []);
  const done = () => { const n = breath.current?.count ?? 0; onClose(n > 1 ? `${n} breaths, together` : undefined); };
  return <div ref={pad} className={bare ? 'wonder-pad bare' : 'wonder-pad'} onPointerMove={() => { touched.current = performance.now(); }}
    onPointerDown={(e) => { if (onControl(e)) return; e.currentTarget.setPointerCapture(e.pointerId); down(); }} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()}>
    <div className="wonder-low">
      <p className="wonder-word" key={phase} aria-live="off">{phase}</p>
      <p className="wonder-hint" data-off={!hint || undefined}>Follow it. Or hold the screen as you breathe in, let go as you breathe out, and it follows you.</p>
      <div className="wonder-row"><button type="button" className="wonder-go" onClick={done}>Done</button></div>
    </div>
  </div>;
}

/** A line of the finger that is long enough to be a shoal of its own. */
const SHOAL = 15;
function Write({ lights, onClose, draw, sky }: Props & { draw: boolean }) {
  const [stage, setStage] = useState<'empty' | 'some' | 'going' | 'gone'>('empty'), [word, setWord] = useState('');
  const strokes = useRef<Stroke[]>([]), line = useRef<Stroke | null>(null), lit = useRef(0), end = useRef<[number, number] | null>(null), timers = useRef<number[]>([]);
  const { drawn } = useSettings();
  const later = (s: number, f: () => void) => { timers.current.push(window.setTimeout(f, s * 1000)); };
  useEffect(() => { lights.wipe(); return () => { timers.current.forEach(clearTimeout); lights.wipe(); }; }, [lights]);

  const at = (e: { clientX: number; clientY: number }): [number, number] => [e.clientX / innerWidth * 2 - 1, (innerHeight / 2 - e.clientY) / (innerWidth / 2)];
  const spot = (u: number, v: number) => lights.put(u, v, Math.floor(lit.current++ / SHOAL));
  // On a wide screen the glass is wide, and a light is still a light.
  const gap = 8.5 / Math.max(195, innerWidth / 2);
  const reach = (u: number, v: number) => {
    const l = line.current!, [x, y] = end.current!, d = Math.hypot(u - x, v - y);
    l.push(u, v);
    const n = Math.floor(d / gap);
    for (let i = 1; i <= n; i++) spot(x + (u - x) * i * gap / d, y + (v - y) * i * gap / d);
    if (n) end.current = [x + (u - x) * n * gap / d, y + (v - y) * n * gap / d];
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (onControl(e) || line.current || stage === 'going' || stage === 'gone') return;
    (document.activeElement as HTMLElement | null)?.blur?.();
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = at(e); line.current = [...p]; end.current = p; strokes.current.push(line.current); spot(...p);
    setStage('some');
  };
  const move = (e: PointerEvent) => { if (line.current) for (const q of e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]) reach(...at(q)); };
  const up = () => { line.current = null; };
  const again = () => { timers.current.forEach(clearTimeout); lights.wipe(); strokes.current = []; line.current = null; lit.current = 0; setWord(''); setStage('empty'); };

  const release = useCallback(() => {
    let last = 0;
    lights.letGo((n, u, v) => {
      if (n < 0) { setStage('gone'); return; }
      // Each shoal goes with one soft low note, never two at once.
      const now = performance.now(); if (now - last < 330) return; last = now;
      player.conduct({ kind: 'accent', x: Math.max(-1, Math.min(1, u)), y: Math.max(-.8, Math.min(.1, v * .4 - .3)) });
    });
  }, [lights]);
  const letGo = () => {
    const typed = word.trim();
    (document.activeElement as HTMLElement | null)?.blur?.();
    setStage('going');
    if (!typed) { later(.3, release); return; }
    // Typed words are written in the water first, and stay a moment to be read.
    const at = letters(typed, innerHeight / innerWidth), from = strokes.current.length ? Math.floor(lit.current / SHOAL) + 1 : 0;
    for (const [u, v, n, wait] of at) lights.put(u, v, from + n, wait);
    later(sky ? 3.2 : 5.2, release);
  };
  const wake = () => {
    const kept = thin(strokes.current);
    if (!lights.wake(kept, true)) { again(); return; }
    settings.set((s) => ({ drawn: [...s.drawn, kept].slice(-3) }));
    navigator.vibrate?.(20);
    player.conduct({ kind: 'accent', x: 0, y: -.2 });
    setStage('going');
    later(3.4, () => player.conduct({ kind: 'gather' }));
    later(7.5, () => onClose('It lives here now. Tap it.'));
  };
  const some = stage === 'some' || !!word.trim();
  const says = stage === 'going' ? (draw ? 'It is alive' : 'Watch it go') : stage === 'gone' ? sky ? 'It is gone' : 'It belongs to the sea now' : draw ? 'Draw an animal' : 'What do you want to let go?';
  return <div className="wonder-pad pen" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()}>
    <div className="wonder-top" data-off={stage === 'some' || undefined}>
      <p className="wonder-word" key={says} role="status">{says}</p>
      {stage === 'empty' && <p className="wonder-hint">{draw ? 'With your finger, on the water. Any animal, any way you like.' : `Write it on the ${sky ? 'sky' : 'water'} with your finger. Nobody sees it, and it is not kept.`}</p>}
    </div>
    <div className="wonder-low">
      {(stage === 'empty' || stage === 'some') && <>
        {!draw && stage === 'empty' && <form onSubmit={(e) => { e.preventDefault(); if (word.trim()) letGo(); }}>
          <input className="wonder-type" value={word} maxLength={60} autoComplete="off" enterKeyHint="go" aria-label="Or type it" placeholder="or type it here" onChange={(e) => setWord(e.target.value)} /></form>}
        <div className="wonder-row">
          <button type="button" className="wonder-quiet" onClick={stage === 'some' ? again : () => onClose()}>{stage === 'some' ? 'Start over' : 'Back'}</button>
          {some && <button type="button" className="wonder-go" onClick={draw ? wake : letGo}>{draw ? 'Wake it up' : 'Let it go'}</button>}
          {draw && stage === 'empty' && drawn.length > 0 && <button type="button" className="wonder-quiet" onClick={() => { lights.free(); settings.set({ drawn: [] }); onClose('They swim free'); }}>Set mine free</button>}
        </div>
      </>}
      {stage === 'gone' && <div className="wonder-row"><button type="button" className="wonder-quiet" onClick={again}>One more</button><button type="button" className="wonder-go" onClick={() => onClose()}>Done</button></div>}
    </div>
  </div>;
}
