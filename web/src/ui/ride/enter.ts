import { selectMode } from '../../state/session';
import { settings } from '../../state/store';

/** Goes up to the ride, or back down to the sea. The ride opens with the whale's own song. */
export function look(where: 'sea' | 'ride'): void {
  if (where === settings.get().look) return;
  settings.set({ look: where });
  if (where === 'ride') selectMode('ocean');
}
/** `?ride` in the address goes straight there, also on a phone that has never opened Lull. `?sea` goes back. */
export function enter(address = window.location): void {
  const params = new URLSearchParams(address.search), to = params.has('ride') ? 'ride' : params.has('sea') ? 'sea' : undefined;
  if (!to) return;
  if (to === 'ride') settings.set({ onboarded: true, gardenHints: true });
  look(to);
  // Only once: after that the choice in Settings counts.
  params.delete('ride'); params.delete('sea');
  const rest = params.toString().replace(/=(?=&|$)/g, '');
  window.history?.replaceState(null, '', address.pathname + (rest ? '?' + rest : '') + address.hash);
}
