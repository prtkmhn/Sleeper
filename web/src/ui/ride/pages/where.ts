import type { ToolId } from '../../Tools';
import type { PageId } from '../kit';

/** Where everything from the old Tools page is on the ride: the page, and the words you tap there. 'ride': on the ride itself.
 *  Leave one out and the compiler asks for it (test/every-feature.test.ts looks at the pages themselves). */
export const WHERE: Record<ToolId, [page: PageId | 'ride', words: string]> = {
  breathe: ['menu', 'Breathe'], letgo: ['menu', 'Let go'], mix: ['menu', 'Mix'], noise: ['mix', 'Noise'], music: ['songs', 'All music'], favorite: ['ride', 'Favorite'],
  mood: ['more', 'Mood'], day: ['more', 'Body'], map: ['more', 'Map'], journey: ['more', 'Journey'], help: ['more', 'Help'], settings: ['more', 'Settings'], feel: ['more', 'How is it?'], end: ['more', 'End'],
  tilt: ['settings', 'Tilt to look'], output: ['settings', 'Audio output'],
};
