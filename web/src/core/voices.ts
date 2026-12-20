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

/** The parts in a fixed order, for counting each part's notes. */
export const VOICES: Voice[] = ['bells', 'bass', 'pad', 'pulse', 'arp'];

/** How a part plays besides how loud: pitch in octaves (-1 lower .. 1 higher) and busy (0.25 calm .. 2 busy, 1 as composed). */
export interface PartShape { pitch?: number; busy?: number }
export type Parts = Partial<Record<Voice, PartShape>>;

export const PITCH_MIN = -1, PITCH_MAX = 1, BUSY_MIN = 0.25, BUSY_MAX = 2;

/** Words for a pitch and a busyness, for the tag on the animals. */
export function pitchWord(p: number): string { return p <= -1 ? 'low' : p >= 1 ? 'high' : 'middle'; }
export function busyWord(b: number): string { return b < 0.45 ? 'very calm' : b < 0.85 ? 'calm' : b <= 1.15 ? 'as written' : b < 1.6 ? 'busy' : 'very busy'; }

/** How the animals playing a part feel right now: lift 0.6 resting .. 1 roaming .. 1.3 curious, and where they swim, -1 left .. 1 right. */
export interface Life { lift: number; pan: number }
export type Lives = Partial<Record<Voice, Life>>;
/** A mood's lift: a curious group comes closer and plays out, a resting one goes quiet and sparse. */
export const MOOD_LIFT: Record<string, number> = { curious: 1.3, roam: 1, rest: 0.6 };
