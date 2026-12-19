import type { LeadingInput, SoundParams, WeatherCondition } from '../core/types';
import type { SessionState } from '../state/session';

export function clock(h: number): string {
  const hh = Math.floor(((h % 24) + 24) % 24);
  const mm = Math.round((h - Math.floor(h)) * 60) % 60;
  const ap = hh < 12 ? 'AM' : 'PM';
  return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${ap}`;
}

export function greeting(d = new Date()): string {
  const h = d.getHours();
  if (h < 5) return 'Still up';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  if (h < 22) return 'Good evening';
  return 'Good night';
}

const COND: Record<WeatherCondition, string> = {
  clear: 'Clear', cloudy: 'Cloudy', rain: 'Rain', snow: 'Snow', fog: 'Fog', storm: 'Storm',
};
export const condLabel = (c: WeatherCondition) => COND[c];

export function tempLabel(c: number): string {
  const f = (navigator.language || 'en-US').startsWith('en-US');
  return f ? `${Math.round(c * 9 / 5 + 32)}°` : `${Math.round(c)}°`;
}

export function leadingLine(p: SoundParams, s: SessionState): string {
  const map: Record<LeadingInput, () => string> = {
    time: () => ({ rise: 'Tuned to your morning', peak: 'Tuned to your peak hours', dip: 'Lifting the afternoon dip', windDown: 'Tuned to your evening', night: 'Tuned to the night' })[p.phase],
    daylight: () => (p.daylight > 0.5 ? 'Following the daylight' : 'Following the dark outside'),
    heartRate: () => `Following your heart · ${s.heartRate ?? '–'} bpm`,
    steps: () => `Keeping pace · ${Math.round(s.cadence)} steps/min`,
    weather: () => (s.weather ? `Shaped by the weather · ${condLabel(s.weather.condition)}` : 'Shaped by the weather'),
    session: () => 'Fading as you drift off',
  };
  return map[p.leading]();
}

export function countdown(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  const h = Math.floor(m / 60);
  if (h > 0) return `${h}:${String(m % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

/** What to suggest right now, by time of day. */
export function suggestedMode(hour: number): string {
  if (hour >= 5 && hour < 9) return 'uplift';
  if (hour >= 9 && hour < 13) return 'focus';
  if (hour >= 13 && hour < 16) return 'study';
  if (hour >= 16 && hour < 21) return 'relax';
  return 'sleep';
}
