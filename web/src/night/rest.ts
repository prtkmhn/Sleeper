import { useEffect } from 'react';
import type { World } from '../world';

/** The sea is asleep and dark: not one picture is drawn until somebody wakes it. */
export const resting = { on: false };
/** So long the sea needs to go dark. */
const FADE = 12000;
/** Draws nothing more once the timer has ended and it is dark (ui/ride/asleep.ts). The first touch, and the sea moves again. */
export function useRest(world: World, dark: boolean): void {
  useEffect(() => {
    if (!dark) return;
    const t = window.setTimeout(() => { resting.on = true; world.stop?.(); }, FADE);
    return () => { clearTimeout(t); if (!resting.on) return; resting.on = false; if (!document.hidden) world.start?.(); };
  }, [world, dark]);
}
