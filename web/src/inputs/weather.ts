// Free weather from Open-Meteo (no key, no account). Cached for 20 minutes.
import type { WeatherCondition } from '../core/types';

export interface Weather { temperatureC: number; condition: WeatherCondition; code: number; at: number }

/** WMO weather codes to our six conditions. */
export function conditionFromWmo(code: number): WeatherCondition {
  if (code === 0 || code === 1) return 'clear';
  if (code === 2 || code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  return 'cloudy';
}

const KEY = 'lull.weather';
const TTL = 20 * 60 * 1000;

export async function fetchWeather(lat: number, lon: number, fetchImpl: typeof fetch = fetch): Promise<Weather | null> {
  try {
    const cached = JSON.parse(localStorage.getItem(KEY) ?? 'null') as (Weather & { lat: number; lon: number }) | null;
    if (cached && Date.now() - cached.at < TTL && Math.abs(cached.lat - lat) < 0.2 && Math.abs(cached.lon - lon) < 0.2) return cached;
  } catch { /* ignore */ }
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&current=temperature_2m,weather_code`;
    const r = await fetchImpl(url);
    if (!r.ok) return null;
    const j = (await r.json()) as { current?: { temperature_2m?: number; weather_code?: number } };
    const t = j.current?.temperature_2m;
    const code = j.current?.weather_code;
    if (typeof t !== 'number' || typeof code !== 'number') return null;
    const w: Weather = { temperatureC: t, code, condition: conditionFromWmo(code), at: Date.now() };
    try { localStorage.setItem(KEY, JSON.stringify({ ...w, lat, lon })); } catch { /* ignore */ }
    return w;
  } catch {
    return null;
  }
}
