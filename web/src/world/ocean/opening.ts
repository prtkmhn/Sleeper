import type { Home } from './layers';

type Source = [string, string];
type Programs = Record<string, Source>;

/** Keep the tier's actual lens, the ride, and what this camera can see.
 * More passes are queued after the first picture or on a change of place. */
export function opening(home: Home, best: number, shared: Programs, water: Programs) {
  const first: Programs = {}, later: Programs = {};
  for (const [id, source] of Object.entries(shared)) {
    if (id === 'smoke' || id === 'dust' || id === 'veil') continue;
    if (best === 3 && id.startsWith('lens') && !['lensPlain','lensMist','lensLay'].includes(id)) continue;
    first[id] = source;
  }
  for (const [id, source] of Object.entries(water)) {
    const now = id === 'body' || (home === 'sky' ? id === 'hollow' :
      id === 'sky' || id === 'floor' || id === 'orb' || id === 'stream' || id === 'fry' ||
      home === 'kelp' && (id === 'stem' || id === 'blade'));
    (now ? first : later)[id] = source;
  }
  return { first, later };
}

/** A frame is not an idle slot on software WebGL. Give the browser a
 * chance to composite first, with a deadline for a busy or hidden tab. */
export function quiet(work: () => void, timeout = 820) {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(work, { timeout });
  else setTimeout(work, Math.min(72,timeout));
}
