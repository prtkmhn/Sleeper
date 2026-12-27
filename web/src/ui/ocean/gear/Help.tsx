import { useCallback, useEffect, useRef, useState } from 'react';
import { settings } from '../../../state/store';
import { say as fill } from '../../ride/hand';
import { useRide } from '../../ride/kit';
import { OCEAN_MOVES, type OceanMove } from '../../ride/ocean-hand';
import { Sheet } from '../kit';
import { Line, Lines, Main, Note, Step, useSea, useVeil } from '../parts';
import { find, SHOWS } from './shows';

/** Every move of the hand, in words. You touch one, and the sea shows it. */
export function Help({ open }: { open?: OceanMove }) {
  const ride = useSea(), [id, setId] = useState(open), back = useCallback(() => setId(undefined), []); useVeil(id ? 0 : .6);
  if (id) return <Step back={back}><Shown id={id} /></Step>;
  return <Sheet title="How to play" door="calm" scroll><Note>Touch a line, and the sea shows it to you.</Note><Lines>
    {OCEAN_MOVES.map((m) => <Line key={m.id} small={fill(m.does, ride.place)} onClick={() => setId(m.id)}>{fill(m.move, ride.place)}</Line>)}
  </Lines></Sheet>;
}

function Shown({ id }: { id: OceanMove }) {
  const { world, close } = useRide(), ride = useSea(), move = OCEAN_MOVES.find((m) => m.id === id)!, [turn, setTurn] = useState(0), [plays, setPlays] = useState(true), dots = useRef<(HTMLElement | null)[]>([]);
  useEffect(() => {
    const show = SHOWS[id], sea = { ride, world, tide: settings.get().tide }, [who, at] = find(ride, show.on); let raf = 0, t = 0, last = performance.now();
    setPlays(true); show.start?.(sea, who, at);
    const run = (now: number) => {
      t += Math.min(.1, (now - last) / 1000); last = now; const k = t / show.long;
      const tips = k < 1 ? show.tips(k, at) : []; dots.current.forEach((d, i) => { if (!d) return; const p = tips[i]; d.style.opacity = p ? '1' : '0'; if (p) d.style.transform = `translate(${((1 + p[0]) * innerWidth / 2).toFixed(1)}px,${((1 - p[1]) * innerHeight / 2).toFixed(1)}px)`; });
      if (k >= 1) { setPlays(false); return; }
      show.run?.(sea, k, who, at); raf = requestAnimationFrame(run);
    };
    raf = requestAnimationFrame(run);
    return () => { cancelAnimationFrame(raf); show.end?.(sea, who); };
  }, [id, turn, ride, world]);
  return <Sheet title={fill(move.move, ride.place)} five={false}>
    {[0, 1].map((i) => <i key={i} ref={(e) => { dots.current[i] = e; }} className="tip-light" aria-hidden="true" />)}
    <div className="low"><Note>{fill(move.does, ride.place)}</Note><div className="two-words"><button type="button" className="quiet-word-2" disabled={plays} onClick={() => setTurn((n) => n + 1)}>Once more</button><Main onClick={close}>Try it</Main></div></div>
  </Sheet>;
}
