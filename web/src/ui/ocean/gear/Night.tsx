import { useEffect } from 'react';
import { useRide } from '../../ride/kit';
import { useSea } from '../parts';

/** Dark, now, while the music plays on: the sea sleeps, and no word stands on it. One touch anywhere, or any key, and the light comes back slowly. */
export function Night() {
  const { close } = useRide(), ride = useSea();
  useEffect(() => {
    ride.hold?.({ x: ride.sunAt.x, y: ride.sunAt.y, light: .12, dark: true }); document.documentElement.dataset.dusk = '';
    const key = (e: KeyboardEvent) => { e.preventDefault(); e.stopPropagation(); close(); }; addEventListener('keydown', key, true);
    return () => { removeEventListener('keydown', key, true); ride.hold?.(null); delete document.documentElement.dataset.dusk; };
  }, [ride, close]);
  return <button type="button" className="night-touch" aria-label="Wake the sea" onClick={close} />;
}
