import { useEffect, useRef } from 'react';
import { useRest } from '../../../night/rest';
import { useSession } from '../../../state/session';
import { useRide } from '../../ride/kit';
import { useSea } from '../parts';

/** Dark, now, while the music plays on: the sea sleeps, and no word stands on it. One touch anywhere, or any key, and the light comes back slowly. */
export function Night() {
  const { close, world } = useRide(), ride = useSea(), { playing } = useSession(), was = useRef(playing);
  // Once it is dark nothing is drawn, the music plays on. When that ends, the sea sleeps by itself and needs no page.
  useRest(world, true); useEffect(() => { if (was.current && !playing) close(); was.current = playing; });
  useEffect(() => {
    ride.hold?.({ x: ride.sunAt.x, y: ride.sunAt.y, light: .12, dark: true }); document.documentElement.dataset.dusk = '';
    const key = (e: KeyboardEvent) => { e.preventDefault(); e.stopPropagation(); close(); }; addEventListener('keydown', key, true);
    return () => { removeEventListener('keydown', key, true); ride.hold?.(null); delete document.documentElement.dataset.dusk; };
  }, [ride, close]);
  return <button type="button" className="night-touch" aria-label="Wake the sea" onClick={close} />;
}
