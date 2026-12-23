// Each group of animals in the water plays one part of the music. Big whales hold the bass, slow gliders the
// chords, today's animal sings the melody, quick swimmers carry the pulse and a school of fish the ripples.
// Grab a group to lead it and change how loud its part plays; tap to hear its phrase.
import { LAYER_NAMES, type Part } from './types';

export type Voice = 'bells' | 'bass' | 'pad' | 'pulse' | 'arp';

export const VOICE_LABEL: Record<Voice, string> = { bells: 'melody', bass: 'low notes', pad: 'chords', pulse: 'beat', arp: 'ripples' };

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

/** Reserve a part for each specialist before filling gaps with spare animals.
 * Remaining voices get their own living shoal. */
export function assignParts(roles: Voice[], active: Part[]): Part[] {
  const free = new Set(active);
  const assigned = roles.slice(0, active.length).map((role, i) => {
    const own = !i ? active[0] : role;
    return free.delete(own) ? own : null;
  });
  const rest = [...free];
  const cast = assigned.map(role => role ?? rest.shift()!);
  return [...cast, ...rest];
}

/** The parts in a fixed order, for counting each part's notes. */
export const VOICES: Voice[] = ['bells', 'bass', 'pad', 'pulse', 'arp'];

/** How a part plays besides how loud: pitch in octaves (-1 lower .. 1 higher) and busy (0.25 calm .. 2 busy, 1 as composed). A saved pan marks an in-key animal position, with pitch as normalized height. */
export interface PartShape { pitch?: number; busy?: number; pan?: number }
export type Parts = Partial<Record<Part, PartShape>>;

// Keep the original five telemetry indices stable.
export const PARTS: Part[] = [...VOICES, ...LAYER_NAMES.filter(k => !VOICES.includes(k as Voice)), 'tone', 'sea'];

export const PITCH_MIN = -1, PITCH_MAX = 1, BUSY_MIN = 0.25, BUSY_MAX = 2;

/** Words for a pitch and a busyness, for the tag on the animals. */
export function pitchWord(p: number): string { return p <= -1 ? 'low' : p >= 1 ? 'high' : 'middle'; }
export function busyWord(b: number): string { return b < 0.45 ? 'very calm' : b < 0.85 ? 'calm' : b <= 1.15 ? 'as written' : b < 1.6 ? 'busy' : 'very busy'; }

/** The animals' small say in a part: lift 0.95..1.05 from where they are on their route, and pan -0.3..0.3 toward their side. */
export interface Life { lift: number; pan: number }
export type Lives = Partial<Record<Voice, Life>>;
