import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { player } from '../../audio/player';
import { Breath } from '../../core/breath';
import { getSession, toggle } from '../../state/session';
import { settings } from '../../state/store';
import type { World } from '../../world';
import type { RideView } from '../../world/ride';
import { everyFrame } from '../../world/pace';
import { want } from '../water/tide';
import { letters } from './letters';
import './wonder.css';

export type WonderId = 'breathe' | 'letgo';
type Lights = NonNullable<World['lights']>;
interface Props { lights: Lights; onClose(word?: string): void; /** On the ride: above the clouds instead of in the sea. */ sky?: boolean; ride?: RideView }

/** Two things that happen in the sea itself. Nothing is in front of it but a few words. */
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
  return <div ref={root} className="wonder" role="dialog" aria-modal="true" aria-label={NAME[id]} tabIndex={-1}><Page {...props} /></div>;
}
const NAME: Record<WonderId, string> = { breathe: 'Breathe', letgo: 'Let go' };

const onControl = (e: PointerEvent) => !!(e.target as Element).closest('button,input,form');

function Breathe({ lights, onClose, sky, ride }: Props) {
  const ring = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState('Breathe in'), [hint, setHint] = useState(true), [bare, setBare] = useState(false);
  const breath = useRef<Breath>(), pad = useRef<HTMLDivElement>(null), touched = useRef(performance.now());
  useEffect(() => {
    const b = breath.current = new Breath(sky ? 1.7 : undefined), full = settings.get().volume;
    if (!getSession().playing && !getSession().starting) toggle();
    let at: number[] | undefined, last = performance.now(), was: string = '', said = '', heard = -1, rested = false;
    touched.current = last;
    const run = (now: number) => {
      const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now;
      const k = b.step(dt);
      lights.breathe(k);
      // A ring of light around the animal opens and closes with the breath, and rests when the breath rests.
      if (ring.current && ride) {
        const { x, y } = ride.lantern, to = [(1 + x) * innerWidth / 2, (1 - y) * innerHeight / 2 + Math.min(innerHeight * .14, 130)];
        at ??= to; at = at.map((v, i) => v + (to[i] - v) * Math.min(1, dt * 1.5));
        ring.current.style.transform = `translate(${at[0].toFixed(1)}px,${at[1].toFixed(1)}px)`;
        ring.current.style.setProperty('--b', k.toFixed(4));
      }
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
  }, [lights, sky, ride]);
  const down = () => { touched.current = performance.now(); breath.current?.press(); }, up = () => { breath.current?.release(); };
  useEffect(() => {
    const press = (e: KeyboardEvent) => { if (e.key === ' ' && !(e.target as Element).closest('button')) { e.preventDefault(); if (e.type === 'keyup') up(); else if (!e.repeat) down(); } };
    window.addEventListener('keydown', press); window.addEventListener('keyup', press); window.addEventListener('blur', up);
    return () => { window.removeEventListener('keydown', press); window.removeEventListener('keyup', press); window.removeEventListener('blur', up); };
  }, []);
  const done = () => { const n = breath.current?.count ?? 0; onClose(n > 1 ? `${n} breaths, together` : undefined); };
  return <div ref={pad} className={bare ? 'wonder-pad bare' : 'wonder-pad'} onPointerMove={() => { touched.current = performance.now(); }}
    onPointerDown={(e) => { if (onControl(e)) return; e.currentTarget.setPointerCapture(e.pointerId); down(); }} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()}>
    {ride && <div ref={ring} className="breath-ring" aria-hidden="true"><i /><b /></div>}
    <div className="wonder-low">
      <p className="wonder-word" key={phase} aria-live="off">{phase}</p>
      <p className="wonder-hint" data-off={!hint || undefined}>{ride ? 'Grow with the light, and rest when it rests. Or hold the screen to breathe in, let go to breathe out.' : 'Follow it. Or hold the screen as you breathe in, let go as you breathe out, and it follows you.'}</p>
      <div className="wonder-row"><button type="button" className="wonder-go" onClick={done}>Done</button></div>
    </div>
  </div>;
}

/** A line of the finger that is long enough to be a shoal of its own. */
const SHOAL = 15;
function Write({ lights, onClose, sky }: Props) {
  const [stage, setStage] = useState<'empty' | 'some' | 'going' | 'gone'>('empty'), [word, setWord] = useState('');
  const writing = useRef(false), lit = useRef(0), end = useRef<[number, number] | null>(null), timers = useRef<number[]>([]);
  const later = (s: number, f: () => void) => { timers.current.push(window.setTimeout(f, s * 1000)); };
  useEffect(() => { lights.wipe(); return () => { timers.current.forEach(clearTimeout); lights.wipe(); }; }, [lights]);

  const at = (e: { clientX: number; clientY: number }): [number, number] => [e.clientX / innerWidth * 2 - 1, (innerHeight / 2 - e.clientY) / (innerWidth / 2)];
  const spot = (u: number, v: number) => lights.put(u, v, Math.floor(lit.current++ / SHOAL));
  // On a wide screen the glass is wide, and a light is still a light.
  const gap = 8.5 / Math.max(195, innerWidth / 2);
  const reach = (u: number, v: number) => {
    const [x, y] = end.current!, d = Math.hypot(u - x, v - y);
    const n = Math.floor(d / gap);
    for (let i = 1; i <= n; i++) spot(x + (u - x) * i * gap / d, y + (v - y) * i * gap / d);
    if (n) end.current = [x + (u - x) * n * gap / d, y + (v - y) * n * gap / d];
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (onControl(e) || writing.current || stage === 'going' || stage === 'gone') return;
    (document.activeElement as HTMLElement | null)?.blur?.();
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = at(e); writing.current = true; end.current = p; spot(...p);
    setStage('some');
  };
  const move = (e: PointerEvent) => { if (writing.current) for (const q of e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent]) reach(...at(q)); };
  const up = () => { writing.current = false; };
  const again = () => { timers.current.forEach(clearTimeout); lights.wipe(); writing.current = false; lit.current = 0; setWord(''); setStage('empty'); };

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
    const at = letters(typed, innerHeight / innerWidth), from = lit.current ? Math.floor(lit.current / SHOAL) + 1 : 0;
    for (const [u, v, n, wait] of at) lights.put(u, v, from + n, wait);
    // Up here it goes as soon as it can be read.
    later(sky ? .9 + Math.max(0, ...at.map((p) => p[3])) : 5.2, release);
  };
  const some = stage === 'some' || !!word.trim();
  const says = stage === 'going' ? 'Watch it go' : stage === 'gone' ? sky ? 'It is gone' : 'It belongs to the sea now' : 'What do you want to let go?';
  return <div className="wonder-pad pen" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()}>
    <div className="wonder-top" data-off={stage === 'some' || undefined}>
      <p className="wonder-word" key={says} role="status">{says}</p>
      {stage === 'empty' && <p className="wonder-hint">{sky ? 'Write it with your finger, right on the picture. Nobody sees it, and it is not kept.' : 'Write it on the water with your finger. Nobody sees it, and it is not kept.'}</p>}
    </div>
    <div className="wonder-low">
      {(stage === 'empty' || stage === 'some') && <>
        {stage === 'empty' && <form onSubmit={(e) => { e.preventDefault(); if (word.trim()) letGo(); }}>
          <input className="wonder-type" value={word} maxLength={60} autoComplete="off" enterKeyHint="go" aria-label="Or type it" placeholder="or type it here" onChange={(e) => setWord(e.target.value)} /></form>}
        <div className="wonder-row">
          <button type="button" className="wonder-quiet" onClick={stage === 'some' ? again : () => onClose()}>{stage === 'some' ? 'Start over' : 'Back'}</button>
          {some && <button type="button" className="wonder-go" onClick={letGo}>Let it go</button>}
        </div>
      </>}
      {stage === 'gone' && <div className="wonder-row"><button type="button" className="wonder-quiet" onClick={again}>One more</button><button type="button" className="wonder-go" onClick={() => onClose()}>Done</button></div>}
    </div>
  </div>;
}
