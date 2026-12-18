// Kept apart from the engine so the app can ask without loading it.
/** WebGL2 is all the world needs. */
export function canRunWorld(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!c.getContext('webgl2');
  } catch { return false; }
}
