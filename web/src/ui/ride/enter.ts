import { settings } from '../../state/store';

/** Goes up to the ride, or back down to the sea. Your song goes on: it has its place in both. */
export function look(where: 'sea' | 'ride'): void {
  if (where === settings.get().look) return;
  settings.set({ look: where });
}
/** `?ride` in the address goes straight there, also on a phone that has never opened Lull. `?ocean`: the ride as one whole ocean. `?sea` goes back. */
export function enter(address = window.location): void {
  const params = new URLSearchParams(address.search), whole = params.has('ocean'), to = whole || params.has('ride') ? 'ride' : params.has('sea') ? 'sea' : undefined;
  if (!to) return;
  if (to === 'ride') settings.set({ onboarded: true, gardenHints: true, whole });
  look(to);
  // Only once: after that the choice in Settings counts.
  params.delete('ride'); params.delete('ocean'); params.delete('sea');
  const rest = params.toString().replace(/=(?=&|$)/g, '');
  window.history?.replaceState(null, '', address.pathname + (rest ? '?' + rest : '') + address.hash);
}
