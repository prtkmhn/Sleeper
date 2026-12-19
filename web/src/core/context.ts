import type {
  CircadianPhase, ContextInputs, Layers, LeadingInput, ModeSpec, SoundParams, WeatherCondition,
} from './types';
import { LAYER_NAMES } from './types';

export const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
export const clamp01 = (x: number): number => clamp(x, 0, 1);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

/** 0 at night, 1 in full day, soft ramps around sunrise and sunset. */
export function daylightAt(hour: number, sunrise = 6.5, sunset = 18.5): number {
  const up = smoothstep(sunrise - 0.5, sunrise + 1.5, hour);
  const down = 1 - smoothstep(sunset - 1.5, sunset + 0.5, hour);
  return clamp01(up * down);
}

export function circadianPhase(hour: number): CircadianPhase {
  if (hour >= 4.5 && hour < 9) return 'rise';
  if (hour >= 9 && hour < 13) return 'peak';
  if (hour >= 13 && hour < 16) return 'dip';
  if (hour >= 16 && hour < 21) return 'windDown';
  return 'night';
}

const WEATHER_BRIGHTNESS: Record<WeatherCondition, number> = {
  clear: 0.03, cloudy: -0.02, rain: -0.05, snow: -0.03, fog: -0.04, storm: -0.06,
};

/** Tempo that follows steps per minute, folded into the mode's range by octaves. */
export function cadenceTempo(cadence: number, min: number, max: number): number {
  let t = cadence;
  for (let i = 0; i < 4 && t > max; i++) t /= 2;
  for (let i = 0; i < 4 && t < min; i++) t *= 2;
  return clamp(t, min, max);
}

/**
 * The heart of the adaptive behaviour: turn time, light, weather, body and
 * session time into what the synth plays. Pure and deterministic; the Swift
 * port is tested against fixtures generated from this function.
 */
export function computeSoundParams(mode: ModeSpec, inp: ContextInputs): SoundParams {
  const hour = ((inp.hour % 24) + 24) % 24;
  const daylight = daylightAt(hour, inp.sunrise ?? 6.5, inp.sunset ?? 18.5);
  const phase = circadianPhase(hour);

  const contrib: Record<LeadingInput, number> = {
    time: 0.01, daylight: 0, heartRate: 0, steps: 0, weather: 0, session: 0,
  };

  // Brightness and density follow daylight.
  const dl = daylight - 0.5;
  let brightness = mode.brightness.base + mode.brightness.daylight * dl;
  let density = mode.density.base + mode.density.daylight * dl;
  contrib.daylight = Math.abs(mode.brightness.daylight * dl) + Math.abs(mode.density.daylight * dl);

  // Afternoon dip: a little more energy where the mode wants it.
  if (phase === 'dip' && mode.dipBoost > 0) {
    brightness += mode.dipBoost * 0.5;
    density += mode.dipBoost;
    contrib.time += mode.dipBoost * 1.5;
  }

  // Weather.
  let warmth = 0.5;
  const layers: Layers = { ...mode.layers };
  let weatherDelta = 0;
  if (inp.condition) {
    const d = WEATHER_BRIGHTNESS[inp.condition];
    brightness += d;
    weatherDelta += Math.abs(d);
    if (inp.condition === 'rain' || inp.condition === 'storm') density -= 0.03;
    if (mode.weatherTexture) {
      if (inp.condition === 'rain') { layers.rain += 0.22; weatherDelta += 0.22; }
      if (inp.condition === 'storm') { layers.rain += 0.3; layers.wind += 0.1; weatherDelta += 0.4; }
      if (inp.condition === 'snow') { layers.wind += 0.06; weatherDelta += 0.06; }
      if (inp.condition === 'fog') { layers.noise += 0.02; weatherDelta += 0.02; }
    }
  }
  if (inp.temperatureC !== undefined) {
    warmth = clamp01(0.5 + (12 - inp.temperatureC) / 40);
    const wd = -0.03 * (warmth - 0.5) * 2;
    brightness += wd;
    weatherDelta += Math.abs(wd) + Math.abs(warmth - 0.5) * 0.1;
  }
  contrib.weather = weatherDelta;

  // Tempo from the body.
  let tempo = mode.tempo.base;
  if (mode.pulseFollows === 'cadence' && inp.cadence !== undefined && inp.cadence >= 40) {
    tempo = cadenceTempo(inp.cadence, mode.tempo.min, mode.tempo.max);
    contrib.steps = Math.abs(tempo - mode.tempo.base) / Math.max(1, mode.tempo.max - mode.tempo.min) + 0.2;
  } else if (inp.heartRate !== undefined && mode.tempo.heartRateGain > 0) {
    const rest = inp.restingHeartRate ?? 62;
    const delta = mode.tempo.heartRateGain * (inp.heartRate - rest);
    tempo = mode.tempo.base + delta;
    if (mode.entrain && inp.sessionMinutes !== undefined) {
      // meet the heart where it is, then lead it: after a few minutes the pace settles below the mode's own
      const lead = smoothstep(2, 14, inp.sessionMinutes);
      tempo = lerp(tempo, Math.min(tempo, mode.tempo.base) * 0.92, lead);
    }
    contrib.heartRate = Math.abs(delta) / Math.max(1, mode.tempo.max - mode.tempo.min) + 0.05;
  }
  tempo = clamp(tempo, mode.tempo.min, mode.tempo.max);

  // Loudness: a touch softer at night, and sleep fades over the session.
  let intensity = mode.intensity.base * lerp(1, mode.intensity.night, 1 - daylight);
  let settle = 0;
  if (mode.intensity.sleepFadeMinutes > 0 && inp.sessionMinutes !== undefined) {
    const f = clamp01(inp.sessionMinutes / mode.intensity.sleepFadeMinutes);
    intensity *= lerp(1, mode.intensity.sleepFloor, f);
    contrib.session = f * (1 - mode.intensity.sleepFloor);
    // falling asleep with you: the pace slows toward the bottom of its range, the light dims, notes thin out
    settle = f * f * (3 - 2 * f);
    tempo = lerp(tempo, mode.tempo.min, settle * 0.8);
    brightness -= 0.12 * settle;
    density -= 0.2 * settle;
  }

  for (const k of LAYER_NAMES) layers[k] = clamp01(layers[k]);

  let leading: LeadingInput = 'time';
  let best = contrib.time;
  for (const k of ['daylight', 'heartRate', 'steps', 'weather', 'session'] as LeadingInput[]) {
    if (contrib[k] > best + 1e-9) { best = contrib[k]; leading = k; }
  }

  return {
    tempo,
    brightness: clamp(brightness, mode.brightness.min, mode.brightness.max),
    density: clamp(density, mode.density.min, mode.density.max),
    intensity: clamp01(intensity),
    warmth,
    daylight,
    settle,
    layers,
    phase,
    leading,
  };
}
