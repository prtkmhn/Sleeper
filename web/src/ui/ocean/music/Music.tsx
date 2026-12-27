import { useEffect, useRef } from 'react';
import { followPlaces, isFollowing, useSession } from '../../../state/session';
import { isOcean } from '../../../world/ocean/view';
import { useRide } from '../../ride/kit';
import { Sheet } from '../kit';
import { Names } from './Names';

/** The whole ocean, seen from far, and every song where it lives. Touch one: you swim there while it already plays. */
export function Music() {
  const { world, ride, song, step, close, go, say } = useRide(), session = useSession(), { modeId } = session, sea = isOcean(ride) ? ride : undefined, two = useRef(new Map<number, [number, number]>()), from = useRef(0);
  useEffect(() => { world.reach?.(1); return () => { world.reach?.(0); }; }, [world]);
  const swim = (id: string) => { navigator.vibrate?.(8); if (id === modeId) ride.go(id); song(id); close(); };
  const span = () => { const [a, b] = [...two.current.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  return <Sheet title="Music" bare door="music" more={[...(sea && !isFollowing(session) ? [{ label: 'Songs of the places', onClick: () => { followPlaces(true, sea.at); say('Every place plays its own song again.'); close(); } }] : []), { label: 'Next', onClick: () => { step(1); close(); } }, { label: 'All music', onClick: () => go('all') }, { label: 'Loved', onClick: () => go('loved') }, { label: 'Ready mixes', onClick: () => go('ready') }, { label: 'More songs', onClick: () => go('worlds') }]}>{(box) => <>
    {/* Open water between the names: a touch, or two fingers apart, and you are back where you were. */}
    <div className="music-water" aria-hidden="true" onClick={(e) => { if (e.detail) close(); }} onPointerDown={(e) => { two.current.set(e.pointerId, [e.clientX, e.clientY]); if (two.current.size === 2) from.current = span(); }}
      onPointerMove={(e) => { if (!two.current.has(e.pointerId)) return; two.current.set(e.pointerId, [e.clientX, e.clientY]); if (two.current.size === 2 && span() > from.current + 50) { two.current.clear(); close(); } }} onPointerUp={(e) => two.current.delete(e.pointerId)} onPointerCancel={(e) => two.current.delete(e.pointerId)} />
    {sea && <Names ride={sea} now={modeId} room={{ x0: 10, x1: box.w - 10, y0: (box.h < 480 ? 8 : 50) * box.u, y1: box.y1 - 6 }} back={{ id: '', x: 34, y: box.h < 480 ? 32 : 80 * box.u, w: 30, h: 28 }} onSong={swim} />}
  </>}</Sheet>;
}
