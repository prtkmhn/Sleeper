import type { World } from '../../world';

/** Your finger as a pen of light: small lights in even steps along its way. `group`: which of them go away together, for the n-th light. */
export function pen(lights: NonNullable<World['lights']>, group: (n: number) => number) {
  let n = 0, end: [number, number] | null = null;
  const at = (e: { clientX: number; clientY: number }): [number, number] => [e.clientX / innerWidth * 2 - 1, (innerHeight / 2 - e.clientY) / (innerWidth / 2)];
  const spot = (u: number, v: number) => lights.put(u, v, group(n++));
  return {
    /** How many lights there are so far. */
    get lit() { return n; },
    down(e: { clientX: number; clientY: number }) { end = at(e); spot(...end); },
    move(e: { clientX: number; clientY: number }) {
      if (!end) return;
      // On a wide screen the glass is wide, and a light is still a light.
      const gap = 8.5 / Math.max(195, innerWidth / 2), [u, v] = at(e), [x, y] = end, d = Math.hypot(u - x, v - y), steps = Math.floor(d / gap);
      for (let i = 1; i <= steps; i++) spot(x + (u - x) * i * gap / d, y + (v - y) * i * gap / d);
      if (steps) end = [x + (u - x) * steps * gap / d, y + (v - y) * steps * gap / d];
    },
    up() { end = null; },
    wipe() { lights.wipe(); n = 0; end = null; },
  };
}
