// The screen stays on while you swim and you are awake, and never in your sleep: Lull itself holds it only for a few minutes after your last touch.
import { can, holdScreen } from './bridge';

export interface Swim {
  /** The switch in Settings. */ on: boolean; /** The ocean is what you see. */ ocean: boolean; visible: boolean;
  /** The timer has ended: the last notes fade, or it is already dark. */ asleep: boolean; ending: boolean;
  /** A song to fall asleep with is playing. */ sleepy: boolean; /** Seconds since a finger last touched anything. */ still: number;
}
/** Seconds without a touch until the phone may turn its screen off: awake, or on the way to sleep. */
export const DAY = 300, NIGHT = 60;
/** For how many more seconds the screen has to stay on. 0: let go. */
export const holdFor = (s: Swim): number => s.on && s.ocean && s.visible && !s.asleep && !s.ending ? Math.max(0, (s.sleepy ? NIGHT : DAY) - s.still) : 0;

type Lock = { release(): Promise<void>; released: boolean };
const wake = () => (typeof navigator === 'undefined' ? undefined : (navigator as unknown as { wakeLock?: { request(type: 'screen'): Promise<Lock> } }).wakeLock);
export const canHold = (): boolean => !!can.awake || !!wake();

/** Holds the screen, or lets it go. Asking twice changes nothing. */
export function screen(): (on: boolean) => void {
  let lock: Lock | null = null, want = false, busy = false;
  const web = async () => {
    if (busy) return; busy = true;
    try {
      while (want !== !!(lock && !lock.released)) {
        if (want) lock = await wake()!.request('screen'); else { const l = lock; lock = null; await l?.release(); }
      }
    } catch { /* Low battery, or the page is hidden: the phone decides. The next touch asks again. */ } finally { busy = false; }
  };
  return (on) => { if (can.awake) { if (on !== want) holdScreen(on); want = on; } else if (wake()) { want = on; void web(); } };
}
