import { useState } from 'react';
import { useSettings } from '../../state/store';
import { Sheet, sink } from '../Sheet';
import { tiltSupported } from '../tilt';
import type { ToolId } from '../Tools';
import { TOOL_NAMES } from '../Tools';
import { buttons, closeMoves, EXTRA, inHand, seaMoves, stroke, TOOL_ABOUT, touching, tour, type Lesson, type Move, type Stop } from './lessons';

const FROM: Partial<Record<Move, [number, number, number, number]>> = {
  drag: [12, 32, 32, 14], meet: [9, 26, 35, 18], off: [14, 22, 41, 22], side: [8, 22, 36, 22], swipe: [37, 22, 7, 22], down: [22, 6, 22, 38], flick: [22, 35, 22, 8], draw: [6, 22, 0, 0],
};
/** The move itself, small: the light goes where the finger goes. */
function Glyph({ move }: { move: Move }) {
  const [ax, ay, bx, by] = FROM[move] ?? [22, 22, 22, 22], N = 24, wide = ['circle', 'pinch', 'spread', 'rest'].includes(move) ? .24 : 1;
  const frames = Array.from({ length: N + 1 }, (_, i) => stroke(move, i / N, { x: ax, y: ay }, { x: bx, y: by }, move === 'draw' ? 68 : 400));
  const put = (v: number, c: number) => (c + (v - c) * wide * (move === 'draw' ? .8 : 1)).toFixed(1);
  const lines = frames[0].tips.map((_, t) => frames.map((f) => [put(f.tips[t].x, 22), move === 'draw' ? (22 + (f.tips[t].y - 22) * .3).toFixed(1) : put(f.tips[t].y, 22)]));
  const press = frames.map((f) => f.down ? '1' : '.3').join(';'), size = frames.map((f) => f.down ? 4.6 : 6.4).join(';');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return <svg className="how-glyph" viewBox="0 0 44 44" aria-hidden="true">
    {lines.map((l, i) => <g key={i}>
      <path d={'M' + l.map((p) => p.join(' ')).join('L')} />
      <circle cx={l[N / 2][0]} cy={l[N / 2][1]} r="5">
        {!still && <>
          <animate attributeName="cx" dur="2.6s" repeatCount="indefinite" values={l.map((p) => p[0]).join(';')} />
          <animate attributeName="cy" dur="2.6s" repeatCount="indefinite" values={l.map((p) => p[1]).join(';')} />
          <animate attributeName="opacity" dur="2.6s" repeatCount="indefinite" values={press} />
          <animate attributeName="r" dur="2.6s" repeatCount="indefinite" values={size} />
        </>}
      </circle>
    </g>)}
  </svg>;
}

const PAGES = ['The sea', 'Up close', 'Buttons', 'Tools'] as const;
/** Everything Lull can do, in plain words. Every line shows itself: a move on the real sea, a button where it is, a tool by opening it. */
export function HowTo({ onClose, onShow, onTool, tools }: { onClose(): void; onShow(stops: Stop[]): void; onTool(id: ToolId): void; tools: ToolId[] }) {
  const { tried, touch: version, easy } = useSettings(), touch = touching();
  const [page, setPage] = useState<(typeof PAGES)[number]>('The sea');
  const show = (stops: Stop[]) => sink(() => onShow(stops));
  const moves = (page === 'Up close' ? closeMoves(version) : seaMoves(version)).flatMap((l) => inHand(l, touch) ?? []);
  const known = moves.filter((l) => tried.includes(l.id)).length;
  const later = (l: Lesson) => version === 2 && page === 'Up close' && EXTRA.includes(l.id);
  const row = (l: Lesson) => <button type="button" key={l.id} className={tried.includes(l.id) ? 'how known' : 'how'} onClick={() => show([l])}>
    <Glyph move={l.move === 'meet' && l.near ? 'tap' : l.move} /><span><b>{l.title}</b><em>{l.text}</em></span><i>{tried.includes(l.id) ? 'done' : 'show me'}</i></button>;
  return <Sheet title="How to play" onClose={onClose}>
    <div className="mix-groups" role="tablist">
      {PAGES.filter((p) => touch || p !== 'Up close').map((p) => <button key={p} role="tab" aria-selected={p === page} className={p === page ? 'word on' : 'word'} onClick={() => setPage(p)}>{p}</button>)}
    </div>
    <div className="hows" key={page}>
      {page === 'The sea' && <p className="hint">Every animal plays a part of the music, and you can touch all of it. {known} of {moves.length} moves done.</p>}
      {page === 'Up close' && <p className="hint">Tap an animal and it swims up to you. Then it can do more. {known} of {moves.length} moves done.</p>}
      {page === 'Buttons' && <p className="hint">Tap a line to see where the button is.</p>}
      {page === 'Tools' && <p className="hint">Tap a line to open it.</p>}
      {(page === 'The sea' || page === 'Up close') && moves.filter((l) => !later(l)).map(row)}
      {page === 'Up close' && moves.some(later) && <><h3>More, if you like</h3>{moves.filter(later).map(row)}</>}
      {page === 'Buttons' && buttons(easy).map((b) => <button type="button" className="how" key={b.title} onClick={() => show([b])}><span><b>{b.title}</b><em>{b.text}</em></span><i>show me</i></button>)}
      {page === 'Tools' && tools.filter((t) => t !== 'help' && t !== 'favorite' && (t !== 'tilt' || tiltSupported())).map((t) => <button type="button" className="how" key={t} onClick={() => onTool(t)}><span><b>{TOOL_NAMES[t]}</b><em>{TOOL_ABOUT[t]}</em></span><i>open</i></button>)}
      {page === 'The sea' && <button type="button" className="word how-tour" onClick={() => show(tour(touch))}>Take the tour again</button>}
    </div>
  </Sheet>;
}
