import type { TideLook } from './tide';

/** Runs once with every picture the sea draws. The buttons and labels move on the same beat, so a still screen wakes the phone less. */
export const everyFrame = new Set<(ms: number) => void>();

/** The water the controls are made of. The buttons set it, the last pass of the picture draws it. */
export const controls: { look: TideLook | null } = { look: null };
