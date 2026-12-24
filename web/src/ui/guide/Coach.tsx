import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { World } from '../../world';
import { musician } from '../conductor/players';
import { inHand, isPoint, SEA, stroke, touching, type Lesson, type Spot, type Stop } from './lessons';

/** Someone made a move on the water: the coach listens for it. */
export const DID = 'lull-did';
const CYCLE = 2600, PRAISE = 1500, LOOK = 5200, GIVE_UP = 60000;
const BACK: Lesson = { id: 'back', move: 'tap', near: true, title: 'Now go back', text: 'Tap the arrow, or pinch in.' };
const LOWER = /^./;

/** Shows one move at a time on the real animals and buttons, and waits until you have done it yourself. */
export function Coach({ api, near, stops, onEnd }: {
  api: World | null; near: boolean; stops: Stop[]; onEnd(how: 'done' | 'skip' | 'asleep'): void;
}) {
  const [at, setAt] = useState(0), [yes, setYes] = useState(''), [who, setWho] = useState('');
  const layer = useRef<HTMLDivElement>(null), end = useRef(onEnd), pick = useRef(-1), sound = useRef('');
  end.current = onEnd;
  const stop = stops[at];
  // A move for one animal needs one up close, and a move for the sea needs the whole sea. That step comes first.
  const step: Stop = isPoint(stop) || stop.near === undefined || stop.near === near ? stop
    : near ? BACK : { ...inHand(SEA[0], touching())!, text: 'It swims up close. Then you can do more with it.' };
  const own = step === stop;
  const on = () => { setYes(''); if (at + 1 < stops.length) setAt(at + 1); else end.current('done'); };
  const next = useRef(on); next.current = on;

  useEffect(() => {
    if (isPoint(step)) { const t = window.setTimeout(() => next.current(), LOOK); return () => clearTimeout(t); }
    if (!own) return;
    const did = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== step.id) return;
      setYes(step.id === 'tap' && sound.current ? `That was the ${sound.current}.` : step.yes ?? 'That’s it.');
    };
    window.addEventListener(DID, did);
    return () => window.removeEventListener(DID, did);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, own]);
  useEffect(() => {
    if (!yes) return;
    const t = window.setTimeout(() => next.current(), PRAISE);
    return () => clearTimeout(t);
  }, [yes]);
  // Nobody there: the coach leaves and the music goes on.
  useEffect(() => {
    let t = 0;
    const awake = () => { clearTimeout(t); t = window.setTimeout(() => end.current('asleep'), GIVE_UP); };
    awake();
    window.addEventListener('pointerdown', awake, true);
    return () => { clearTimeout(t); window.removeEventListener('pointerdown', awake, true); };
  }, [at]);

  // The hand follows the real thing. It steps aside while a real one is on the glass.
  useEffect(() => {
    const el = layer.current!, tips = Array.from(el.querySelectorAll<HTMLElement>('.coach-tip')), ring = el.querySelector<HTMLElement>('.coach-ring')!;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches, born = performance.now();
    let raf = 0, hands = 0, said = '';
    const down = () => { hands++; }, up = () => { hands = Math.max(0, hands - 1); };
    const place = (i: number): Spot | null => {
      const g = api?.groupScreen(i);
      return g && Math.abs(g.x) < .84 && g.y > -.16 && g.y < .74 ? { x: (1 + g.x) * innerWidth / 2, y: (1 - g.y) * innerHeight / 2 } : null;
    };
    /** The one the hand points at: it stays the same for as long as it can be reached. */
    const animal = (): Spot | null => {
      if (!api) return null;
      const close = api.close ?? -1;
      if (close >= 0) { pick.current = close; return place(close) ?? { x: innerWidth / 2, y: innerHeight * .42 }; }
      const kept = place(pick.current);
      if (kept) return kept;
      let best = -1, most = 0;
      api.groups.forEach((_, i) => { if (musician(api, i).scenery || !place(i)) return; const r = api.groupScreen(i)!.r; if (r > most) { most = r; best = i; } });
      pick.current = best;
      return place(best);
    };
    /** The emptiest water in reach. */
    const open = (): Spot => {
      const all = (api?.groups ?? []).flatMap((_, i) => place(i) ?? []), w = innerWidth, h = innerHeight;
      let best = { x: w * .4, y: h * .4 }, far = -1;
      for (const y of [.28, .36, .44, .52]) for (const x of [.24, .42, .6]) {
        const p = { x: x * w, y: y * h }, d = Math.min(400, ...all.map((q) => Math.hypot(q.x - p.x, q.y - p.y)));
        if (d > far) { far = d; best = p; }
      }
      return best;
    };
    let water = open();
    const ends = (l: Lesson): [Spot, Spot] | null => {
      const w = innerWidth, h = innerHeight;
      if (l === BACK) { const r = document.querySelector('.sea-back')?.getBoundingClientRect(); return r ? [{ x: r.left + r.width / 2, y: r.top + r.height / 2 }, { x: 0, y: 0 }] : null; }
      if (l.move === 'side') { const r = document.querySelector('.line')?.getBoundingClientRect(); return r ? [{ x: w * .3, y: r.top + r.height / 2 }, { x: w * .72, y: r.top + r.height / 2 }] : null; }
      if (l.move === 'swipe') return [{ x: w * .76, y: h * .46 }, { x: w * .26, y: h * .46 }];
      if (l.move === 'pinch' || l.move === 'spread' || l.move === 'rest') return [{ x: w * .5, y: h * .4 }, water];
      if (l.near === false && (l.move === 'hold' || l.move === 'draw' || l.move === 'double')) return [water, water];
      const a = animal();
      if (!a) return null;
      if (l.move === 'down') return [{ x: a.x, y: Math.max(90, a.y - 110) }, { x: a.x, y: a.y + 100 }];
      if (l.move === 'flick') return [a, { x: a.x, y: Math.max(60, a.y - 150) }];
      if (l.move === 'off') return [a, { x: a.x < w / 2 ? 10 : w - 10, y: a.y }];
      if (l.move === 'meet') {
        const n = api!.groups.length, i = pick.current;
        const other = l.near ? place((i + 1) % n) : api!.groups.map((_, j) => j === i ? null : place(j)).find(Boolean);
        return l.near ? other ? [other, other] : null : [a, other ?? { x: w - a.x, y: a.y }];
      }
      return [a, { x: a.x < w / 2 ? a.x + w * .24 : a.x - w * .24, y: a.y > h * .36 ? a.y - h * .13 : a.y + h * .13 }];
    };
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      let show = 0, shown = 0;
      if (isPoint(step)) {
        const r = document.querySelector(step.at)?.getBoundingClientRect();
        if (r) { const wide = Math.max(44, r.width + 14), high = Math.max(44, r.height + 14); ring.style.transform = `translate(${r.left + (r.width - wide) / 2}px,${r.top + (r.height - high) / 2}px)`; ring.style.width = wide + 'px'; ring.style.height = high + 'px'; }
        ring.style.opacity = r ? '1' : '0';
      } else {
        ring.style.opacity = '0';
        const spots = yes ? null : ends(step), k = still ? .45 : (now - born) % CYCLE / CYCLE;
        if (k < .02) water = open();
        if (spots) {
          const s = stroke(step.move === 'meet' && step.near ? 'tap' : step.move, k, spots[0], spots[1], innerWidth);
          shown = s.tips.length;
          show = hands ? 0 : still ? 1 : Math.min(1, k * 9, (1 - k) * 9);
          s.tips.forEach((p, i) => { tips[i].style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`; tips[i].classList.toggle('down', s.down); });
        }
        const m = api && pick.current >= 0 && step !== BACK && !['side', 'swipe', 'pinch', 'spread', 'rest'].includes(step.move) ? musician(api, pick.current).label : '';
        if (m !== said) { said = m; setWho(m); if (m) sound.current = m.split(' · ')[1] ?? ''; }
      }
      tips.forEach((t, i) => { t.style.opacity = i < shown ? String(show) : '0'; });
      el.classList.toggle('two', shown > 1);
    };
    raf = requestAnimationFrame(draw);
    window.addEventListener('pointerdown', down, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('pointerdown', down, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, at, own, near, yes]);

  // The animal under the hand is called by its name.
  const name = who.split(' · ')[0].replace(LOWER, (c) => c.toLowerCase());
  const title = !isPoint(step) && step.id === 'tap' && name ? step.title.replace('an animal', `the ${name}`)
    : !isPoint(step) && step.id === 'lead' && !step.near && name ? step.title.replace('an animal', `the ${name}`) : step.title;
  return <>
    <section className="coach" aria-live="polite" aria-label="How to play">
      <div className="coach-say" key={at + (own ? '' : 'first') + (yes && 'yes')}>
        <b>{yes || title}</b>{!yes && <p>{step.text}</p>}
      </div>
      <div className="coach-foot">
        <button type="button" onClick={() => end.current('skip')}>{stops.length > 1 ? 'Skip the tour' : 'Close'}</button>
        {stops.length > 1 && <span aria-hidden="true">{stops.map((_, i) => <i key={i} className={i === at ? 'on' : i < at ? 'was' : ''} />)}</span>}
        {stops.length > 1 && <button type="button" onClick={() => next.current()}>{at + 1 < stops.length ? 'Next' : 'Done'}</button>}
      </div>
    </section>
    {createPortal(<div ref={layer} className="coach-layer" aria-hidden="true">
      <i className="coach-ring" />
      {[0, 1].map((i) => <span key={i} className="coach-tip"><i /><svg viewBox="0 0 48 60"><path d="M16 34V9a5 5 0 0 1 10 0v17c0-5.500 8.500-5.500 8.500 0v3c0-5 8-5 8 0v13c0 10-6 16-15 16-8 0-12-3-15.500-9L4.500 36.500c-2.500-4.500 3-8.500 6.500-4.500Z" /></svg></span>)}
    </div>, document.querySelector('.garden') ?? document.body)}
  </>;
}
