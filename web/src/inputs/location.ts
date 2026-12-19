// Location only ever stays on the device; it is used for sunrise/sunset and the weather call.
export interface Place { lat: number; lon: number; at: number }
const KEY = 'lull.place';

export function cachedPlace(): Place | null {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Place | null; } catch { return null; }
}

export function requestPlace(): Promise<Place | null> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) return resolve(cachedPlace());
    navigator.geolocation.getCurrentPosition(
      (p) => {
        // Rounded to ~1 km: enough for sun and weather, nothing more.
        const place = { lat: Math.round(p.coords.latitude * 100) / 100, lon: Math.round(p.coords.longitude * 100) / 100, at: Date.now() };
        try { localStorage.setItem(KEY, JSON.stringify(place)); } catch { /* ignore */ }
        resolve(place);
      },
      () => resolve(cachedPlace()),
      { maximumAge: 30 * 60 * 1000, timeout: 10000, enableHighAccuracy: false },
    );
  });
}
