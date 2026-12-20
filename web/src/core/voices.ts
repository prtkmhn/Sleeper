// Each group of animals in the water plays one part of the music. Big whales hold the bass, slow gliders the
// chords, today's animal sings the melody, quick swimmers carry the pulse and a school of fish the ripples.
// Grab a group to lead it and change how loud its part plays; tap it to silence it or bring it back.

export type Voice = 'bells' | 'bass' | 'pad' | 'pulse' | 'arp';

export const VOICE_LABEL: Record<Voice, string> = { bells: 'melody', bass: 'bass', pad: 'chords', pulse: 'pulse', arp: 'ripples' };

/** What an animal is like, as far as its part is concerned. */
export interface VoiceTraits { length: number; swim: string; speed: number }

/** The part an animal would play: the day's animal sings, the very big hold the bass, gliders the chords. */
export function roleOf(t: VoiceTraits, hero: boolean, school: boolean): Voice {
  if (school) return 'arp';
  if (hero) return 'bells';
  if (t.length >= 9) return 'bass';
  if (t.swim === 'wing' || t.swim === 'paddle' || t.swim === 'drift' || t.speed < 1.5) return 'pad';
  return 'pulse';
}

/** When a soundscape has no such part, the nearest one that plays. */
const FALLBACK: Record<Voice, Voice[]> = {
  bells: ['arp', 'pulse', 'pad'],
  bass: ['pad', 'bells'],
  pad: ['bass', 'bells'],
  pulse: ['arp', 'bells', 'pad'],
  arp: ['pulse', 'bells', 'pad'],
};

/** The part that actually sounds for a role, given the soundscape's layer levels. */
export function voiceIn(role: Voice, layers: Partial<Record<string, number>>): Voice {
  if ((layers[role] ?? 0) > 0) return role;
  return FALLBACK[role].find((v) => (layers[v] ?? 0) > 0) ?? role;
}
