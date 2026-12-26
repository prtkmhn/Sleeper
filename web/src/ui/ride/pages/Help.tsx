import { useRef } from 'react';
import { MOVES, say } from '../hand';
import { Page, useRide, type Box, type Scene } from '../kit';
import { curve } from '../strand';
import { List } from './List';

/** All you need to know. The rest is for those who read on. */
const MAIN = [['Touch', 'the buttons come'], ['Lift the line', 'louder and fuller'], ['Slide', 'you steer'], ['Swim into a ring', 'it opens'], ['Touch a fish', 'it plays with you'], ['Hold a ring', 'listen first']] as const;

/** How to play: the few big moves first, every other one below. The line on top shows the first by itself. */
export function Help() {
  const { ride, close } = useRide(), at = ride.place, list = useRef<HTMLDivElement>(null), rest = useRef<HTMLHeadingElement>(null);
  const more = () => list.current?.scrollTo({ top: rest.current!.offsetTop - 26, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  const room = (b: Box) => (b.h < 480 ? 44 : 84) * b.u;
  const scene = (t: number, box: Box): Scene => {
    const { u, w, x1, y0 } = box, low = y0 + room(box) - 12 * u, k = .5 - .5 * Math.cos(t * 1.15), up = (room(box) - 26 * u) * k * k * (3 - 2 * k), m = x1 / 2, top = low - up;
    return { lines: [{ p: curve([[-20, low], [m - 110 * u, low - 1], [m - 48 * u, low - up * .3], [m, top], [m + 48 * u, low - up * .3], [m + 110 * u, low - 1], [w + 20, low]], 18), look: { plain: true, size: u } }], grips: [[m, top, 11 * u]] };
  };
  return <Page title="How to play" scene={scene} main={{ icon: 'play', label: 'Try it', onClick: close }} right={{ icon: 'ellipsis', label: 'More', name: 'More moves', onClick: more }}>{(box) =>
    <List box={box} top={box.y0 + room(box)} name="All moves" inner={list}><div className="how-to">
      <ul className="how-main">{MAIN.map(([a, b]) => <li key={a}><b>{a}</b><span>{b}</span></li>)}</ul>
      <h3 ref={rest}>More to find</h3>
      <ul className="how-more">{MOVES.filter((m) => m.id !== 'ride-line').map((m) => <li key={m.id}><b>{say(m.move, at)}</b><span>{say(m.does, at)}</span></li>)}</ul>
    </div></List>}</Page>;
}
