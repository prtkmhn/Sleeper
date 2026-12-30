// What the voice says when: pure rules, no sound. Affirmations go round for ever and never come back soon, and all of it grows
// slower and quieter on the way to the end of the timer.

/** How many other lines come before one may come back. */
export const apart = (n: number): number => Math.floor(n / 2);

/** An endless order of n lines. Each round has every line once, and no line comes back before `apart(n)` others. */
export function shuffled(n: number, rand: () => number = Math.random): () => number {
  let bag: number[] = []; const late: number[] = [], far = apart(n);
  return () => {
    if (!bag.length) bag = Array.from({ length: n }, (_, i) => i);
    const free = bag.filter((i) => !late.includes(i)), from = free.length ? free : bag, it = from[Math.min(from.length - 1, Math.floor(rand() * from.length))];
    bag.splice(bag.indexOf(it), 1); late.push(it); while (late.length > far) late.shift();
    return it;
  };
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** The timer has an effect only over its last stretch. */
const LAST = 20 * 60_000;
/** 0: no end in sight. 1: the music is about to fade, or fades. `ends`: when the timer runs out, 0 without one. */
export function nearEnd(now: number, ends: number, minutes: number, fading = false): number {
  if (fading) return 1; if (!ends) return 0;
  return Math.min(1, Math.max(0, 1 - (ends - now) / Math.min(LAST, Math.max(1, minutes) * 60_000)));
}
/** Seconds of water between two lines: 8 to 14 at first, 14 to 20 at the end. */
export const pauseFor = (near: number, r = Math.random()): number => lerp(8, 14, near) + 6 * Math.min(1, Math.max(0, r));
/** The voice sinks by 7 dB on the way there. */
export const hushFor = (near: number): number => 10 ** (-7 * near / 20);
/** The bow on the page. In the middle the voice lies about 4 dB above the music as it plays, and 7 above it once it has stepped back. At the
 *  right end voice and music together still stay just below the point where a loudspeaker would crackle. */
export const loudFor = (v: number): number => 10 ** ((v <= .5 ? lerp(-18, -2, v * 2) : lerp(-2, 1, v * 2 - 1)) / 20);

/** One line on its way: which one, and how many seconds of quiet follow it. */
export interface Next { i: number; rest(near: number): number }
/** The way through a set, for ever, or through a guide, once. */
export function wayThrough(rests: (number | undefined)[], ends: boolean, from = 0, rand: () => number = Math.random): () => Next | null {
  if (ends) { let i = from; return () => { if (i >= rests.length) return null; const at = i++; return { i: at, rest: () => rests[at] ?? 6 }; }; }
  const pick = shuffled(rests.length, rand); return () => rests.length ? { i: pick(), rest: (near) => pauseFor(near, rand()) } : null;
}
