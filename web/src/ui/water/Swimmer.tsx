import { useEffect, useRef } from 'react';
import { everyFrame } from '../../world/pace';
import { ANIMALS } from './animals';

type Way = 'wave' | 'flap' | 'pulse';
const loops = new Map<string, number[][]>();
const read = (text: string): number[][] => {
  let l = loops.get(text);
  if (!l) loops.set(text, l = text ? text.split('|').map((part) => part.split(' ').map((v) => +v / 1000)) : []);
  return l;
};

/** Where a point of the body is at time t: a stroke runs down a whale, wings beat, a bell opens and shuts. */
function pose(way: Way, x: number, y: number, t: number): [number, number] {
  if (way === 'flap') {
    const out = Math.abs(y - .5), wing = Math.min(1, Math.max(0, (out - .1) / .26));
    const beat = .5 + .5 * Math.sin(t * 2.3 - out * 3.4);
    return [x + wing * .035 * Math.cos(t * 2.3 - out * 3.4), .5 + (y - .5) * (1 - .26 * wing * beat) + .012 * Math.sin(t * 2.3)];
  }
  if (way === 'pulse') {
    const beat = Math.sin(t * 2.1 - y * 1.9);
    return [.5 + (x - .5) * (1 + .1 * beat * (1 - y * .5)) + .035 * y * Math.sin(5 * y - t * 1.7), y - .025 * Math.sin(t * 2.1 + .6)];
  }
  const back = 1 - x;
  return [x, y + (.012 + .078 * back * back) * Math.sin(3.9 * back - t * 2.7)];
}

/** The animal of a song, as it swims in the sea of that song. Only the one that plays moves. */
export function Swimmer({ id, size, moving, body = '#8fc3cf', back = '#f1fbf7' }: { id: string; size: number; moving: boolean; body?: string; back?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const animal = ANIMALS[id], el = ref.current!, g = el.getContext('2d');
    if (!animal || !g) return;
    const px = Math.round(size * Math.min(3, devicePixelRatio || 1));
    el.width = el.height = px;
    const phase = [...id].reduce((s, c) => s + c.charCodeAt(0), 0) % 7;
    const draw = (ms: number) => {
      g.clearRect(0, 0, px, px);
      for (const [part, colour] of [[animal.body, body], [animal.top, back]]) {
        g.beginPath();
        for (const l of read(part)) {
          for (let i = 0; i < l.length; i += 2) {
            const [x, y] = pose(animal.way, l[i], l[i + 1], phase + ms / 1000);
            if (i) g.lineTo((.04 + x * .92) * px, (.04 + y * .92) * px); else g.moveTo((.04 + x * .92) * px, (.04 + y * .92) * px);
          }
          g.closePath();
        }
        g.fillStyle = colour; g.fill();
      }
    };
    draw(0);
    if (!moving || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    everyFrame.add(draw);
    return () => { everyFrame.delete(draw); };
  }, [id, size, moving, body, back]);
  return <canvas ref={ref} className="swimmer" style={{ width: size, height: size }} aria-hidden="true" />;
}
