const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** How loud an animal plays its own notes. Its slider says so, at once and all the way, wherever it swims and also while it is still on its way.
 * How near you see it colours that by a decibel or two. */
export const heardAt = (close: number, level: number) => level <= .02 ? 0
  : clamp((.4 + 2.7 * (level <= 1 ? .74 * level : .74 + .22 * (level - 1))) * Math.sqrt(level) * (.86 + .19 * clamp(close)), 0, 4);
