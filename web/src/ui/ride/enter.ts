import { settings } from '../../state/store';

/** Goes up to the ride, or back down to the sea. Your song goes on: it has its place in both. */
export function look(where: 'sea' | 'ride'): void {
  if (where === settings.get().look) return;
  settings.set({ look: where });
}
export type Look = 'ocean' | 'ride' | 'sea';
export const lookNow = (): Look => { const { look, whole } = settings.get(); return look === 'sea' ? 'sea' : whole ? 'ocean' : 'ride'; };
/** Who has been in the one ocean finds the way back to it in the Settings of the other two. */
export const knowsOcean = () => settings.get().whole || settings.get().tried.includes('ocean-look');
/** From one look to another, at once, and the same way back. From the old sea the ocean stays one touch away. */
export function dive(to: Look): void {
  const { tried, whole } = settings.get();
  settings.set({ look: to === 'sea' ? 'sea' : 'ride', whole: to === 'ocean' || to === 'sea' && whole, tried: tried.includes('ocean-look') || !whole && to !== 'ocean' ? tried : [...tried, 'ocean-look'] });
}
/** `?ride` in the address goes straight there, also on a phone that has never opened Lull. `?ocean`: the ride as one whole ocean. `?sea` goes back. `?app`: the iPhone app's first start, up here without choosing between ride and ocean. */
export function enter(address = window.location): void {
  const params = new URLSearchParams(address.search), whole = params.has('ocean'), app = params.has('app'), to = whole || app || params.has('ride') ? 'ride' : params.has('sea') ? 'sea' : undefined;
  if (!to) return;
  if (to === 'ride') settings.set({ onboarded: true, gardenHints: true, ...(app ? {} : { whole }) });
  look(to);
  // Only once: after that the choice in Settings counts.
  for (const k of ['ride', 'ocean', 'sea', 'app']) params.delete(k);
  const rest = params.toString().replace(/=(?=&|$)/g, '');
  window.history?.replaceState(null, '', address.pathname + (rest ? '?' + rest : '') + address.hash);
}
