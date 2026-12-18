// Smart pick: the soundscape that fits right now, from the time, the light, the weather and,
// when you allow them, your steps and heart rate. Mirrored in Swift (LullCore/SmartPick.swift).
import type { WeatherCondition } from './types';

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
    return { mode: wet ? 'fireside' : 'relax', why: wet ? 'A wet evening' : 'Evening' };
  }
  return { mode: 'winddown', why: 'Winding down for bed' };
}
