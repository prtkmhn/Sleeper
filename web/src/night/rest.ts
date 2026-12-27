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

/** The alarm wakes you over thirty minutes, twenty of them before your time. The sun comes out of the sea at its first note and stands high when it is time. */
export const dawnAt = (progress: number): number => { const t = Math.min(1, Math.max(0, progress * 1.5)); return .04 + .58 * t * t * (3 - 2 * t); };
/** How high the light stands for a hand in the dark: enough to find the lantern. */
export const DIM = .1;
export const isNight = (now: number): boolean => { const h = new Date(now).getHours(); return h >= 21 || h < 5; };
