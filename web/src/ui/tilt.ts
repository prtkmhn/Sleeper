// Tilt the phone to look around the water. Reads the device's orientation (on iPhone Safari only after the
// person taps, as Apple asks) and turns it into small look angles, recentred slowly so any way you hold it is "ahead".

type Perm = { requestPermission?: () => Promise<'granted' | 'denied'> };

export function tiltSupported(): boolean {
  return typeof window !== 'undefined' && 'DeviceOrientationEvent' in window && matchMedia('(pointer: coarse)').matches;
}

/** True where the browser wants a tap before it shares the orientation (iOS 13+ Safari). */
export function tiltNeedsAsk(): boolean {
  return typeof (window as unknown as { DeviceOrientationEvent?: Perm }).DeviceOrientationEvent?.requestPermission === 'function';
}

/** Ask for the orientation. Call from a tap's end (pointerup, touchend or click): iOS refuses an ask made on
 * pointerdown. 'error' means the ask didn't count as a tap; try again on the next one. */
export async function askTilt(): Promise<'granted' | 'denied' | 'error'> {
  const D = (window as unknown as { DeviceOrientationEvent?: Perm }).DeviceOrientationEvent;
  if (!D?.requestPermission) return 'granted';
  try { return (await D.requestPermission()) === 'granted' ? 'granted' : 'denied'; } catch { return 'error'; }
}

const RAD = Math.PI / 180;
const wrap = (d: number) => ((d + 540) % 360) - 180;

/** Calls look(yaw, pitch) in radians as the phone turns. Returns a stop function. */
export function startTilt(look: (yaw: number, pitch: number) => void): () => void {
  let base: { b: number; g: number } | null = null;
  let lastT = 0;
  const on = (e: DeviceOrientationEvent) => {
    if (e.beta == null || e.gamma == null) return;
    const now = performance.now();
    const dt = lastT ? Math.min(0.2, (now - lastT) / 1000) : 0;
    lastT = now;
    if (!base) base = { b: e.beta, g: e.gamma };
    // drift the rest position toward how the phone is held now, about a tenth per second
    const k = 1 - Math.exp(-dt * 0.12);
    base.b += wrap(e.beta - base.b) * k;
    base.g += wrap(e.gamma - base.g) * k;
    const yaw = Math.max(-0.9, Math.min(0.9, wrap(e.gamma - base.g) * RAD * 1.3));
    const pitch = Math.max(-0.6, Math.min(0.6, -wrap(e.beta - base.b) * RAD * 1.1));
    look(yaw, pitch);
  };
  window.addEventListener('deviceorientation', on);
  return () => { window.removeEventListener('deviceorientation', on); look(0, 0); };
}
