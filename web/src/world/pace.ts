/** Runs once with every picture the sea draws. The buttons and labels move on the same beat, so a still screen wakes the phone less. */
export const everyFrame = new Set<(ms: number) => void>();
