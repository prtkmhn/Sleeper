import { useEffect, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { settings } from '../../state/store';
import { Play } from '../icons';
import { Glyph } from '../ride/glyphs';
import { stay } from '../Sheet';
import { useDrop } from './Controls';
import { followers, push, surface, want } from './tide';

/** "lull", written without lifting the pen: it starts and ends on the line of the water. */
const WORD = 'M-26,0C6,0 48,-52 50,-101C51,-130 27,-132 25,-98C23,-58 21,-1 42,-1C58,-1 74,-24 80,-46C76,-22 74,-1 90,-1C106,-1 117,-22 121,-46C118,-22 116,-1 132,-1C154,-1 184,-56 185,-101C186,-130 162,-132 160,-98C158,-58 156,-1 177,-1C203,-1 229,-54 230,-101C231,-130 207,-132 205,-98C203,-58 201,0 224,0C240,0 258,0 280,0';
const N = 240, WIDE = 254;
let points: [number, number][] | undefined;
/** The line of the word as points, evenly along it, with its middle at 0. */
function word(): [number, number][] {
  if (points) return points;
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', WORD);
  const long = p.getTotalLength();
  return points = Array.from({ length: N }, (_, i) => { const q = p.getPointAtLength(long * i / (N - 1)); return [q.x - WIDE / 2, q.y]; });
}

interface Props { onStart(): void; onDone(): void }
/** The first screen, in the world where Lull opens. */
export function Start(props: Props) {
  const [{ look, whole }] = useState(settings.get);
  if (look === 'ride' && whole) return <Already onDone={props.onDone} />;
  return look === 'ride' ? <StartRide {...props} /> : <StartSea {...props} />;
}

/** In the ocean there is no first screen: you are already there, and it greets you itself. */
function Already({ onDone }: Pick<Props, 'onDone'>) { const done = useRef(onDone); done.current = onDone; useEffect(() => done.current(), []); return null; }
/** The ocean greets you by the hour. */
export const hello = (hour: number) => hour < 5 || hour >= 22 ? 'Good night' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
/** 7:10, as clocks here write it; morning or evening is already said. */
const hourOf = (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s*[AP]\.?M\.?$/i, '');
/** What it says while nothing has sounded yet: a greeting, the song it picked for this minute, and what to do. A touch anywhere begins; the line itself is a button for the keys and for a voice. */
export function StartOcean({ song, picked, why, now, onBegin, words }: { song: string; /** It chose the song itself. */ picked: boolean; why?: string; now: number; onBegin(): void; words: Ref<HTMLDivElement> }) {
  const d = new Date(now);
  return <section className="ocean-open" aria-label="Lull"><div ref={words} className="ocean-hello"><h1>{hello(d.getHours())}</h1><p>{song}{picked ? `, picked for ${hourOf(d)}` : ''}</p>{picked && why && <p className="ocean-why">{why}</p>}</div>
    <button type="button" className="ocean-begin" onClick={onBegin}>Touch to begin</button></section>;
}

/** On the ride: its name, one line, one button where the middle button will always be. The picture is all the rest. */
export function StartRide({ onStart, onDone }: Props) {
  const root = useRef<HTMLDialogElement>(null), [gone, setGone] = useState(false), done = useRef(onDone);
  done.current = onDone;
  useLayoutEffect(() => {
    const el = root.current!, { dataset } = document.documentElement;
    el.showModal(); el.focus(); dataset.sheet = 'start';
    return () => { el.close(); delete dataset.sheet; };
  }, []);
  const go = () => {
    if (gone) return;
    onStart(); setGone(true); navigator.vibrate?.(12);
    window.setTimeout(() => done.current(), 900);
  };
  return <dialog ref={root} className={'start-ride' + (gone ? ' gone' : '')} aria-label="Lull" tabIndex={-1} onCancel={(e) => e.preventDefault()} onClose={stay}>
    <h1>Lull</h1>
    <p>Calm music that carries you</p>
    <button type="button" className="orb" onClick={go}><Glyph name="play" size={38} /><span>Begin</span></button>
    <small>Best with headphones</small>
  </dialog>;
}

/** In the sea the word stands on the water, and a tap lets go of it. */
function StartSea({ onStart, onDone }: Props) {
  const root = useRef<HTMLDialogElement>(null), line = useRef<SVGPathElement>(null), glow = useRef<SVGGElement>(null);
  const [gone, setGone] = useState(false), left = useRef(0);
  const [, again] = useState(false);
  useDrop(0); const drop = useDrop(1); useDrop(2);
  const done = useRef(onDone);
  done.current = onDone;

  useLayoutEffect(() => {
    const el = root.current!, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const stand = () => { if (!left.current) want.menu = Math.round(innerHeight * .46); };
    el.showModal(); el.focus();
    document.documentElement.dataset.sheet = 'start';
    stand(); again(true);
    const born = performance.now(), ink = word();
    const draw = () => {
      const now = performance.now(), size = Math.min(1.5, innerWidth / 390), W = innerWidth;
      const t = left.current ? (now - left.current) / 1000 : 0;
      const shown = calm ? N : Math.ceil(N * Math.min(1, Math.max(0, (now - born - 350) / 1700)) ** .8);
      let d = '';
      for (let i = 0; i < shown; i++) {
        const [lx, ly] = ink[i];
        // Let go, every bit of the thread swings back to the surface like a string, the middle first.
        const s = Math.max(0, t - Math.abs(i / N - .5) * .5), up = s ? Math.exp(-s * 5.2) * Math.cos(s * 9.5) : 1;
        const flat = 1 - Math.exp(-((s * 2.4) ** 2)), x = W / 2 + lx * size + (W * (i / (N - 1) * 1.1 - .55) - lx * size) * flat;
        d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + (surface(x) + ly * size * up).toFixed(1);
      }
      const show = String(Math.max(0, Math.min(1, 2.4 - t * 2)));
      for (const p of [line.current!, ...glow.current!.children]) p.setAttribute('d', d);
      glow.current!.parentElement!.style.opacity = show;
    };
    draw();
    followers.add(draw);
    addEventListener('resize', stand);
    return () => { followers.delete(draw); removeEventListener('resize', stand); el.close(); want.menu = null; delete document.documentElement.dataset.sheet; };
  }, []);

  const go = () => {
    if (left.current) return;
    left.current = performance.now();
    onStart(); setGone(true);
    push(innerWidth / 2, 520, 90);
    navigator.vibrate?.(12);
    window.setTimeout(() => { want.menu = null; }, 260);
    window.setTimeout(() => done.current(), 1350);
  };
  return <dialog ref={root} className={'sheet-backdrop start' + (gone ? ' gone' : '')} aria-label="Lull" tabIndex={-1} onCancel={(e) => e.preventDefault()} onClose={stay}>
    <h1 className="picker-sr-only">Lull</h1>
    <svg className="start-word" aria-hidden="true"><g ref={glow}><path /><path /><path /></g><path ref={line} /></svg>
    <div className="start-words">
      <p>An ocean to listen to</p>
      <button {...drop} type="button" className="drop big" aria-label="Start listening" onClick={go}><Play /></button>
      <p className="start-go" aria-hidden="true">Start listening</p>
      <p className="start-tip">Best with headphones</p>
    </div>
  </dialog>;
}
