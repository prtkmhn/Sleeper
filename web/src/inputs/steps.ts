// Steps per minute from the phone's motion sensor (DeviceMotion), for Move mode.
// Peak detection on smoothed acceleration magnitude, with a refractory period.

export class StepDetector {
  private smooth = 0;
  private baseline = 9.81;
  private above = false;
  private lastStep = 0;
  private times: number[] = [];

  /** Feed one sample (m/s², including gravity). Returns true on a step. */
  push(ax: number, ay: number, az: number, tMs: number): boolean {
    const mag = Math.sqrt(ax * ax + ay * ay + az * az);
    this.baseline += (mag - this.baseline) * 0.02;
    this.smooth += (mag - this.baseline - this.smooth) * 0.35;
    const thr = 1.1;
    let step = false;
    if (!this.above && this.smooth > thr && tMs - this.lastStep > 260) {
      this.above = true;
      step = true;
      this.lastStep = tMs;
      this.times.push(tMs);
      while (this.times.length && tMs - this.times[0] > 10000) this.times.shift();
    } else if (this.above && this.smooth < thr * 0.4) {
      this.above = false;
    }
    return step;
  }

  /** Steps per minute over the last ~10 s, or 0 when idle. */
  cadence(nowMs: number): number {
    const recent = this.times.filter((t) => nowMs - t < 10000);
    if (recent.length < 4 || nowMs - recent[recent.length - 1] > 2500) return 0;
    const span = (recent[recent.length - 1] - recent[0]) / 60000;
    return span > 0 ? (recent.length - 1) / span : 0;
  }
}

type Perm = { requestPermission?: () => Promise<'granted' | 'denied'> };

/** Ask for motion access (iOS needs a tap) and start listening. */
export async function startSteps(onCadence: (spm: number) => void): Promise<(() => void) | null> {
  if (typeof DeviceMotionEvent === 'undefined') return null;
  const P = DeviceMotionEvent as unknown as Perm;
  if (P.requestPermission) {
    try { if ((await P.requestPermission()) !== 'granted') return null; } catch { return null; }
  }
  const det = new StepDetector();
  const onMotion = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x == null || a.y == null || a.z == null) return;
    det.push(a.x, a.y, a.z, performance.now());
  };
  window.addEventListener('devicemotion', onMotion);
  const iv = window.setInterval(() => onCadence(det.cadence(performance.now())), 2000);
  return () => { window.removeEventListener('devicemotion', onMotion); window.clearInterval(iv); };
}
