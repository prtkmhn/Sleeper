import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { player } from '../../../audio/player';
import { Breath, type Pace } from '../../../core/breath';
import { getSession, toggle, useSession } from '../../../state/session';
import { settings, useSettings } from '../../../state/store';
import { Page, Pill, Pills, usePause, useRide, type Box, type Scene } from '../kit';
import { flat } from '../strand';
import './calm.css';

/** How you can breathe. Every one rests when it is full and when it is empty. */
export const PACES: Record<string, Pace & { name: string; says: string }> = {
  calm: { name: 'Calm', says: '4 in, 2 hold, 6 out', in: 4, hold: 2, out: 6, rest: 2 },
  even: { name: 'Even', says: '4 in, 4 out', in: 4, hold: 1, out: 4, rest: 1 },
  sleep: { name: 'Deep sleep', says: '4 in, 7 hold, 8 out', in: 4, hold: 7, out: 8, rest: 2 },
};
export const paceOf = (id: string) => PACES[id] ?? PACES.calm;
const PARTS = ['In', 'Hold', 'Out', 'Rest'] as const, WORDS = ['Breathe in', 'Hold', 'Breathe out', 'Rest'];
/** Which of the four parts of a breath this is. */
export const partOf = (b: Breath) => (b.phase === 'in' ? 0 : 2) + (b.resting ? 1 : 0);

/** Left alone this long, only the ring and its word stay. */
const QUIET = 14000;
/** A finger that stays this long sets the pace. A tap only wakes the page. */
const MEANT = 180;

/** Where the ring stands, and how far it opens. */
export function place({ h, u, x0, x1, y1 }: Box) {
  const side = h < 480, top = (side ? 16 : 64) * u, low = y1 - (side ? 86 : 108) * u, big = Math.min(142 * u, (low - top) / 2, (x1 - x0) / 2 - 26 * u);
  return { x: (x0 + x1) / 2, y: Math.min(top + (low - top) / 2, 340 * u + (h - 844 * u) * .4), big, small: Math.max(big * .61, 70 * u), pills: side ? 30 * u : 54 * u };
}

/** One ring on the line. It opens, rests, closes and rests, and the music goes with it. Hold the screen and it follows you. */
export function Breathe() {
  const { world, back, say } = useRide(), s = useSession(), st = useSettings(), pause = usePause();
  const lights = world.lights, id = paceOf(st.pace) === PACES[st.pace] ? st.pace : 'calm';
  const [part, setPart] = useState(0), [count, setCount] = useState(0), [choosing, setChoosing] = useState(false);
  const breath = useRef<Breath>(), open = useRef(0), held = useRef(0), touched = useRef(0), pad = useRef<HTMLDivElement>(null);
  const on = s.playing || s.starting, going = useRef(on); going.current = on;
  breath.current ??= new Breath(PACES[id]);
  useEffect(() => { if (!getSession().playing && !getSession().starting) toggle(); }, []);
  // Another pace goes on from where the ring stands now.
  const pick = (next: string) => { settings.set({ pace: next }); breath.current = new Breath(PACES[next], open.current); touched.current = performance.now(); };

  useEffect(() => {
    let raf = 0, last = performance.now(), was = -1, breaths = 0, heard = -1, idle = false;
    const host = pad.current!.closest('.pages');
    touched.current = last;
    const run = (now: number) => {
      raf = requestAnimationFrame(run);
      const dt = Math.min(.1, Math.max(0, (now - last) / 1000)), b = breath.current!; last = now;
      const rests = now - touched.current > QUIET && going.current;
      if (rests !== idle) { idle = rests; host?.toggleAttribute('data-quiet', rests); if (rests) setChoosing(false); }
      // The music rests: so does the ring, right where it is.
      if (!going.current) return;
      const k = open.current = b.step(dt), p = partOf(b);
      lights?.breathe(k);
      if (p !== was) { if (p === 0 || p === 2) navigator.vibrate?.(p ? 7 : 14); was = p; setPart(p); }
      if (b.count !== breaths) { breaths = b.count; setCount((n) => n + 1); }
      // The music breathes too, never louder than you set it. When the timer lets it fade, it is left alone.
      if (!getSession().playing || getSession().endingAt) return;
      const v = settings.get().volume * (.7 + .3 * k);
      if (Math.abs(v - heard) > .004) { heard = v; player.setVolume(v); }
    };
    raf = requestAnimationFrame(run);
    return () => { cancelAnimationFrame(raf); host?.removeAttribute('data-quiet'); lights?.breathe(null); if (!getSession().endingAt) player.setVolume(settings.get().volume); };
  }, [lights]);
  const told = useRef(0); told.current = count;
  useEffect(() => () => { if (told.current > 1) say(`${told.current} breaths, together`); }, [say]);

  const [down, up] = useMemo(() => [
    () => { touched.current = performance.now(); clearTimeout(held.current); held.current = window.setTimeout(() => breath.current!.press(), MEANT); },
    () => { clearTimeout(held.current); breath.current!.release(); },
  ], []);
  useEffect(() => {
    const press = (e: KeyboardEvent) => { touched.current = performance.now(); if (e.key !== ' ' || (e.target as Element).closest('button')) return; e.preventDefault(); if (e.type === 'keyup') up(); else if (!e.repeat) down(); };
    window.addEventListener('keydown', press); window.addEventListener('keyup', press); window.addEventListener('blur', up);
    return () => { up(); window.removeEventListener('keydown', press); window.removeEventListener('keyup', press); window.removeEventListener('blur', up); };
  }, [down, up]);

  // The waves run out from the ring as it opens and come home as it closes. While it rests, they rest too.
  const scene = (_t: number, box: Box): Scene => {
    const { x, y, big, small } = place(box), k = open.current, r = small + (big - small) * k, u = box.u, high = (2.5 + 7 * k) * u;
    return { rings: [{ x, y, r, on: true, at: 1.85 }], lines: [{ p: flat(box.w, y, (q) => { const d = Math.max(0, Math.abs(q * (box.w + 32) - 16 - x) - r), near = Math.min(1, d / (46 * u)); return high * near * near * (3 - 2 * near) * Math.sin(d / (30 * u) - 3.4 * k); }), look: { plain: true, size: u, beat: .3 } }] };
  };
  const word = on ? WORDS[part] : 'Paused', here = paceOf(id);
  const awake = () => { touched.current = performance.now(); };
  return <Page title="Breathe" bare live scene={scene} main={pause} left={{ icon: 'chevron-left', label: 'Back', onClick: back }}
    right={{ icon: 'timer', label: 'Pace', name: `Pace: ${here.name}`, on: choosing, onClick: () => { awake(); setChoosing((v) => !v); } }}>
    {(box) => { const at = place(box); return <>
      <div ref={pad} className="breathe-pad" onPointerMove={awake} onPointerDown={(e: PointerEvent) => { if (e.button !== 0) return; e.currentTarget.setPointerCapture(e.pointerId); down(); }} onPointerUp={up} onPointerCancel={up} onContextMenu={(e) => e.preventDefault()} />
      <p key={word} className="breathe-word" aria-live="off" style={{ left: at.x, top: at.y }}>{word}</p>
      <div className="breathe-low" style={{ bottom: box.h - box.y1 + at.pills }} onPointerDown={awake}>
        {choosing ? <>
          <Pills label="Pace">{Object.entries(PACES).map(([key, p]) => <Pill key={key} on={key === id} name={`${p.name}: ${p.says}`} onClick={() => pick(key)}>{p.name}</Pill>)}</Pills>
          <p className="page-note" aria-hidden="true">{here.says}</p>
        </> : st.breathGuide && <>
          <div className="tabs breathe-parts" aria-hidden="true">{PARTS.map((p, i) => <span key={p} className="tab" data-on={(on && i === part) || undefined}>{p}</span>)}</div>
          <p className="page-note" data-off={count > 1 || undefined}>Or hold the screen to set your own pace</p>
        </>}
      </div>
    </>; }}
  </Page>;
}
