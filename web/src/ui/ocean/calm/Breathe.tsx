import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { player } from '../../../audio/player';
import { getSession, toggle, useSession } from '../../../state/session';
import { settings, useSettings } from '../../../state/store';
import { restAt } from '../../../world/ride/sky';
import { useRide } from '../../ride/kit';
import { PACES, paceOf } from '../../ride/pages/Breathe';
import { Sheet } from '../kit';
import { Main, Note, Pick, stillness, useBedtime, useSea } from '../parts';
import { breathing, LASTS, WORDS } from './beat';

/** Left alone this long, only the word and its number stay. */
const QUIET = 12000;
/** A thumb that stays this long sets the pace. A tap only wakes the page. */
const MEANT = 180;
/** So long the last words stand there before you are back in the sea. */
const AFTER = 5200;

/** The whole sea breathes with you: it swells and grows light, stays, sinks, and rests. The sun or the moon goes up and down with it. */
export function Breathe() {
  const { world, close, say } = useRide(), ride = useSea(), s = useSession(), st = useSettings(), lights = world.lights, calm = useMemo(stillness, []);
  const id = PACES[st.pace] ? st.pace : 'calm', pace = paceOf(id), [part, setPart] = useState(0), [count, setCount] = useState(0), [quiet, setQuiet] = useState(false), [after, setAfter] = useState(0);
  useBedtime();
  const beat = useRef<ReturnType<typeof breathing>>(), full = useRef(0), breaths = useRef(0), touched = useRef(0), held = useRef(0), words = useRef<HTMLDivElement>(null);
  const on = s.playing || s.starting, going = useRef(on); going.current = on && !after;
  beat.current ??= breathing(pace, st.breathFor);
  useEffect(() => { if (!getSession().playing && !getSession().starting) toggle(); }, []);
  // Another pace, or another end, goes on from where the sea stands now.
  const change = (next: { pace?: string; breathFor?: number }) => { settings.set(next); const now = settings.get(); beat.current = breathing(paceOf(now.pace), now.breathFor, full.current); touched.current = performance.now(); };

  useEffect(() => {
    let raf = 0, last = performance.now(), was = -1, n = -1, heard = -1, idle = false, light = 0, before = 0;
    // As bright as the hour and the timer have it: whoever is on the way to sleep gets no day in the eyes.
    const bright = () => Math.min(restAt(new Date().getHours()), ride.clock ?? 1); light = bright();
    touched.current = last;
    const run = (now: number) => {
      raf = requestAnimationFrame(run);
      const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now;
      const rests = now - touched.current > QUIET && going.current; if (rests !== idle) { idle = rests; setQuiet(rests); }
      // The music rests: so does the sea, right where it is.
      if (!going.current) return;
      const b = beat.current!.step(dt), k = full.current = b.full;
      // The sea opens its own light with the breath. The hour hardly moves with it, and at night it stays night.
      lights?.breathe(k); ride.hold?.(getSession().endingAt ? null : { x: 0, y: .62 + .17 * k, light: Math.max(0, light * .92 - .01) + (.012 + .10 * light) * k });
      if (words.current && !calm) words.current.style.transform = `translateY(${(-16 * k).toFixed(1)}px) scale(${(1 + .07 * k).toFixed(4)})`;
      if (b.part !== was) { if (b.part === 0 || b.part === 2) navigator.vibrate?.(b.part ? 7 : 14); was = b.part; setPart(b.part); }
      if (b.count !== n) { n = b.count; setCount(n); }
      if (b.breaths !== before) { before = b.breaths; breaths.current++; light = bright(); }
      if (b.done) { setAfter(breaths.current + 1); return; }
      // The music breathes too, never louder than you set it. When the timer lets it fade, it is left alone.
      if (!getSession().playing || getSession().endingAt) return;
      const v = settings.get().volume * (.7 + .3 * k); if (Math.abs(v - heard) > .004) { heard = v; player.setVolume(v); }
    };
    raf = requestAnimationFrame(run);
    return () => { cancelAnimationFrame(raf); lights?.breathe(null); ride.hold?.(null); if (!getSession().endingAt) player.setVolume(settings.get().volume); };
  }, [lights, ride, calm]);
  // It is over by itself: the sea goes back to its own waves, the music to its own loudness, and then you are back.
  useEffect(() => {
    if (!after) return;
    lights?.breathe(null); ride.hold?.(null); if (!getSession().endingAt) player.setVolume(settings.get().volume);
    const t = setTimeout(close, AFTER); return () => clearTimeout(t);
  }, [after, close, lights, ride]);
  const ended = useRef(0); ended.current = after;
  useEffect(() => () => { if (!ended.current && breaths.current > 1) say(`${breaths.current} breaths, together`); }, [say]);

  const awake = useCallback(() => { touched.current = performance.now(); }, []);
  const [down, up] = useMemo(() => [
    () => { awake(); clearTimeout(held.current); held.current = window.setTimeout(() => beat.current!.press(), MEANT); },
    () => { clearTimeout(held.current); beat.current!.release(); },
  ], [awake]);
  useEffect(() => {
    const press = (e: KeyboardEvent) => { awake(); if (e.key !== ' ' || (e.target as Element).closest('button')) return; e.preventDefault(); if (e.type === 'keyup') up(); else if (!e.repeat) down(); };
    addEventListener('keydown', press); addEventListener('keyup', press); addEventListener('blur', up);
    return () => { up(); removeEventListener('keydown', press); removeEventListener('keyup', press); removeEventListener('blur', up); };
  }, [awake, down, up]);

  const word = after ? 'It is still' : on ? WORDS[part] : 'Paused', shown = [...WORDS, 'Paused', 'It is still'];
  return <Sheet title="Breathe" bare five={false}>
    <div className="pad" onPointerMove={awake} onPointerDown={(e: PointerEvent) => { if (e.button !== 0) return; if (after) { close(); return; } e.currentTarget.setPointerCapture(e.pointerId); down(); }} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()} />
    <div ref={words} className="breath" aria-hidden="true">
      <p className="breath-word">{shown.map((w) => <span key={w} data-on={w === word || undefined}>{w}</span>)}</p>
      <p className="breath-count" data-off={!on || !st.breathGuide && !after || undefined}>{after ? `${after} breaths, together` : count || ''}</p>
    </div>
    <p className="picker-sr-only" role="status">{after ? 'It is still' : on ? '' : 'Paused'}</p>
    <div className="low" data-quiet={quiet && on || !!after || undefined} onPointerDown={awake} onFocus={awake}>
      {!on && <Main onClick={toggle}>Play</Main>}
      {st.breathGuide && <Note>Hold the sea to breathe at your own pace</Note>}
      <Pick name="Pace" now={id} list={Object.entries(PACES).map(([key, p]) => [key, p.name, `${p.name}: ${p.says}`] as const)} onPick={(next) => change({ pace: next })} />
      <p className="quiet-note" aria-hidden="true">{pace.says}</p>
      <Pick name="Minutes" now={st.breathFor} list={LASTS.map((m) => [m, m ? `${m} min` : 'No end', m ? `${m} minutes` : 'Until I stop'] as const)} onPick={(breathFor) => change({ breathFor })} />
    </div>
  </Sheet>;
}
