/**
 * Sunrise and sunset from latitude/longitude and date, offline.
 * NOAA approximation, accurate to a few minutes. Same maths in Swift (Solar.swift).
 * Returns local hours (0..24) using the given UTC offset in hours,
 * or null for polar day/night.
 */
export function sunTimes(
  lat: number,
  lon: number,
  dayOfYear: number,
  utcOffsetHours: number,
): { sunrise: number; sunset: number } | null {
  const rad = Math.PI / 180;
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1);
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);
  const zenith = 90.833 * rad;
  const cosH =
    Math.cos(zenith) / (Math.cos(lat * rad) * Math.cos(decl)) - Math.tan(lat * rad) * Math.tan(decl);
  if (cosH > 1 || cosH < -1) return null;
  const ha = Math.acos(cosH) / rad;
  const sunriseUtcMin = 720 - 4 * (lon + ha) - eqTime;
  const sunsetUtcMin = 720 - 4 * (lon - ha) - eqTime;
  const wrap = (h: number) => ((h % 24) + 24) % 24;
  return {
    sunrise: wrap(sunriseUtcMin / 60 + utcOffsetHours),
    sunset: wrap(sunsetUtcMin / 60 + utcOffsetHours),
  };
}

export function dayOfYear(d: Date): number {
  const start = Date.UTC(d.getFullYear(), 0, 0);
  const now = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.floor((now - start) / 86400000);
}
