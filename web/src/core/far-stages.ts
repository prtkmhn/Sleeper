// The two places far out that have a song of their own: the Ice Cave and the Fire Vents. They are stages like the sixteen,
// but only the one ocean has them, so they stand in none of the lists that the old Sea, the ride and the iPhone share.
import type { Stage } from './stage';

export const FAR_STAGES: Record<string, Stage> = {
  ice: {
    id: 'ice', world: 'lagoon', name: 'Ice Cave',
    line: 'Pale light through old ice. Long strings, a slow piano, and water dripping somewhere behind you.',
    tempo: { start: 56 }, key: 'G', scale: 'major pentatonic',
    intro: { seconds: 14, order: ['pad', 'bells'], line: 'Cold strings first, then the piano, one note at a time.' },
    cast: [
      { species: 'seal', role: 'hero', part: 'bells', instrument: 'piano', count: 1, plays: 'turns over slowly on each piano note' },
      { species: 'jelly', role: 'section', part: 'pad', instrument: 'strings', count: 4, plays: 'open and close with the strings' },
    ],
    ambience: { softHush: .3, waves: .12, stream: .12, wind: .35 },
    look: { palette: ['#021a33', '#0a5c8c', '#bdf3ff', '#8fe6ff'], light: .7, fog: 'light', rays: .8, particles: 'slow bright specks', props: ['walls of old ice'], camera: 'calm, slow drift' },
  },
  fire: {
    id: 'fire', world: 'abyss', name: 'Fire Vents',
    line: 'Warmth from under the sea floor. Low strings and a clarinet, as slow as an ember.',
    tempo: { start: 50 }, key: 'E', scale: 'minor pentatonic',
    intro: { seconds: 20, order: ['pad', 'bells'], line: 'The deep strings glow first, then a few quiet notes.' },
    cast: [
      { species: 'siphonophore', role: 'hero', part: 'pad', instrument: 'strings', count: 1, plays: 'glows along its chain with each low chord' },
      { species: 'lantern', role: 'section', part: 'bells', instrument: 'piano', count: 6, plays: 'a single fish lights per note' },
    ],
    ambience: { deepHum: .5, softHush: .12, fire: .5 },
    look: { palette: ['#120302', '#3a0d08', '#a8401a', '#ff6a1a'], light: .12, fog: 'thick', rays: 0, particles: 'slow embers', props: ['black chimneys'], camera: 'still, almost no drift' },
  },
};
