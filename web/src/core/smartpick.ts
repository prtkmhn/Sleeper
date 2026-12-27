// Smart pick: the soundscape that fits right now, from the time, the light, the weather and,
// when you allow them, your steps and heart rate. Mirrored in Swift (LullCore/SmartPick.swift).
import { STAGE_IDS, stageFor } from './stage';
import { NOISE_COLORS } from './modes';
import { parsePrompt, SESSIONS } from './sessions';
import type { LayerName, NoiseColor, WeatherCondition } from './types';

export interface PickInputs {
  hour: number;
  daylight: number;
  weather?: WeatherCondition | null;
  /** Steps per minute right now (0 when still or unknown). */
  cadence?: number;
  heartRate?: number;
  restingHeartRate?: number;
  /** Steps so far today, when the phone knows them. */
  stepsToday?: number;
  /** Minutes of sleep last night, when the phone knows them. */
  sleptMinutes?: number;
}

export interface Pick { mode: string; why: string }

export function smartPick(i: PickInputs): Pick {
  const h = ((i.hour % 24) + 24) % 24;
  const rest = i.restingHeartRate ?? 62;
  const hrUp = i.heartRate !== undefined ? i.heartRate - rest : 0;
  const wet = i.weather === 'rain' || i.weather === 'storm';
  if ((i.cadence ?? 0) >= 90) return { mode: 'move', why: 'You are on the move' };
  if (h >= 22 || h < 5) return { mode: i.sleptMinutes !== undefined && i.sleptMinutes < 360 ? 'hibernation' : 'sleep', why: 'Late, time to rest' };
  if (hrUp >= 25 && (i.cadence ?? 0) < 40) return { mode: 'recovery', why: 'Your heart is racing while you sit' };
  if (h >= 5 && h < 9) {
    if (i.sleptMinutes !== undefined && i.sleptMinutes < 360) return { mode: 'wake', why: 'A short night, so a gentle start' };
    return { mode: i.daylight < 0.3 ? 'wake' : 'uplift', why: i.daylight < 0.3 ? 'Morning, still dark out' : 'Good morning' };
  }
  if (h >= 13 && h < 15.5 && hrUp < 5) return { mode: 'study', why: 'The afternoon dip' };
  if (h >= 9 && h < 17) {
    if (wet) return { mode: 'rain', why: 'Rain outside, steady work inside' };
    return { mode: 'focus', why: 'Working hours' };
  }
  if (h >= 17 && h < 20) {
    if ((i.stepsToday ?? 0) > 9000) return { mode: 'recovery', why: 'A big day on your feet' };
    return { mode: wet ? 'rain' : 'relax', why: wet ? 'A wet evening' : 'Evening' };
  }
  return { mode: 'lullaby', why: 'Winding down for bed' };
}

const moodWords: Record<string, readonly string[]> = {
  sleep: ['sleep', 'sleepy', 'bedtime', 'fall asleep', 'insomnia', 'nap', 'tired'],
  lullaby: ['lullaby', 'music box', 'wind down', 'winding down', 'goodnight'],
  hibernation: ['hibernation', 'hibernate', 'deep sleep', 'very still', 'total silence'],
  odyssey: ['odyssey', '8d', 'spatial audio', 'surround sound', 'floating in space', 'nebula'],
  study: ['study', 'studying', 'homework', 'reading', 'read', 'lo fi', 'lofi', 'revision'],
  relax: ['relax', 'relaxing', 'calm', 'cozy', 'cosy', 'unwind', 'peaceful', 'quiet', 'soothing'],
  rain: ['rain', 'rainy', 'raining', 'rainfall', 'drizzle', 'downpour', 'storm', 'stormy', 'thunderstorm'],
  nature: ['nature', 'forest', 'woods', 'birdsong', 'birds', 'stream', 'outdoors', 'waterfall'],
  focus: ['focus', 'focused', 'concentrate', 'concentration', 'work', 'coding', 'productive'],
  deeperfocus: ['deeper focus', 'deep focus', 'deep work', 'in the zone', 'intense concentration'],
  uplift: ['uplift', 'uplifting', 'cheer up', 'pick me up', 'energy boost', 'energy', 'energize', 'brighten'],
  recovery: ['recover', 'recovery', 'breathe', 'breathing', 'breathwork', 'anxious', 'stressed', 'reset'],
  move: ['move', 'run', 'running', 'walk', 'walking', 'workout', 'exercise', 'jog', 'gym'],
  wake: ['wake', 'wake up', 'morning', 'sunrise', 'dawn', 'daybreak'],
  ocean: ['ocean', 'sea', 'shore', 'waves', 'surf', 'beach', 'tidal', 'whale song'],
  skipping: ['skipping stones', 'skip stones', 'pebble', 'ripples', 'playful'],
  ice: ['ice', 'ice cave', 'cave', 'frozen', 'glacier'],
  fire: ['fire vents', 'vents', 'embers', 'ember', 'volcano'],
};
const NAMED = [...STAGE_IDS, 'ice', 'fire'];

const normalizeMood = (value: string): string => value.toLowerCase()
  .normalize('NFKD')
  .replace(/\p{M}/gu, '')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

const stageNames = new Map(NAMED.flatMap((id) => [[normalizeMood(stageFor(id)!.name), id], ...(id === 'fire' ? [] : [[id, id]])] as [string, string][]));

/** A direct stage name wins. For a description, a specific phrase outweighs broad mood words. */
export function pickMood(text: string, fallback = 'relax'): string {
  return moodMatch(text) ?? (NAMED.includes(fallback) ? fallback : 'relax');
}

/** The sound the words ask for, or null when they name none. */
function moodMatch(text: string): string | null {
  const mood = normalizeMood(text);
  const exact = stageNames.get(mood);
  if (exact) return exact;

  const query = ` ${mood} `;
  let match: string | null = null;
  let best = 0;
  let first = Infinity;
  for (const id of NAMED) {
    for (const word of moodWords[id] ?? []) {
      const at = query.indexOf(` ${word} `);
      const score = word.split(' ').length * 25 + word.length;
      if (at < 0 || score < best || (score === best && at >= first)) continue;
      match = id;
      best = score;
      first = at;
    }
  }
  return match;
}

export interface Wish {
  /** One of the 16 sounds, or null to keep the one playing. */
  mode: string | null;
  /** A guided session, when the words name one or give a task and a length. */
  session: string | null;
  minutes: number | null;
  noise: NoiseColor | null;
  layers: Partial<Record<LayerName, number>>;
}

/** "Rainy reading for 45 min", "brown noise", "power nap", "20 minutes": understood here on the device. */
export function understand(text: string): Wish {
  const words = ` ${normalizeMood(text)} `;
  const { minutes, layers, sessionId } = parsePrompt(text);
  const noise = NOISE_COLORS.find((c) => words.includes(` ${c} noise `)) ?? null;
  const exact = stageNames.get(words.trim());
  const named = exact ? undefined : SESSIONS.find((s) => words.includes(` ${normalizeMood(s.name)} `))?.id;
  const session = named ?? (minutes && !exact ? sessionId : null);
  const mode = moodMatch(text) ?? (minutes || noise || session ? null : 'relax');
  return { mode, session, minutes, noise, layers };
}
