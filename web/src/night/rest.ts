import { useEffect } from 'react';
import type { World } from '../world';
import './rest.css';

/** The sea is asleep and dark: not one picture is drawn until somebody wakes it. */
export const resting = { on: false };
/** So long the sea needs to go dark. */
const FADE = 12000;
/** Draws nothing more once the timer has ended and it is dark (ui/ride/asleep.ts), or somebody chose the dark (ui/ocean/gear/Night.tsx). The first touch, and the sea moves again. */
export function useRest(world: World, dark: boolean): void {
  useEffect(() => {
    if (!dark) return;
    // From now on it is black behind the picture, so nothing shines through while it comes and goes.
    document.documentElement.dataset.slept = '';
    const t = window.setTimeout(() => { resting.on = true; world.stop?.(); document.documentElement.dataset.still = ''; }, FADE);
    return () => { clearTimeout(t); if (!resting.on) return; resting.on = false; delete document.documentElement.dataset.still; if (!document.hidden) world.start?.(); };
  }, [world, dark]);
}

/** The alarm wakes you over thirty minutes, twenty of them before your time. The sun comes out of the sea at its first note and stands high when it is time. */
export const dawnAt = (progress: number): number => { const t = Math.min(1, Math.max(0, progress * 1.5)); return .04 + .58 * t * t * (3 - 2 * t); };
/** How high the light stands for a hand in the dark: enough to find the lantern. */
export const DIM = .1;
export const isNight = (now: number): boolean => { const h = new Date(now).getHours(); return h >= 21 || h < 5; };
/** Woken in the night, the whole picture stays dim too, until music plays or the day comes. */
export function useDim(on: boolean): void {
  useEffect(() => { document.documentElement.toggleAttribute('data-dim', on); return () => document.documentElement.removeAttribute('data-dim'); }, [on]);
}
/** At night, with nobody touching it for a minute, the sea moves like a film: 24 pictures a second instead of 30. The first touch and it is as quick as ever. */
export function useNightPace(world: World, night: boolean): void {
  useEffect(() => {
    if (!night) return;
    let t = 0; const still = () => { clearTimeout(t); world.setMaxFps?.(30); t = window.setTimeout(() => world.setMaxFps?.(24), 60e3); };
    still(); addEventListener('pointerdown', still, true); addEventListener('keydown', still, true);
    return () => { clearTimeout(t); world.setMaxFps?.(30); removeEventListener('pointerdown', still, true); removeEventListener('keydown', still, true); };
  }, [world, night]);
}
