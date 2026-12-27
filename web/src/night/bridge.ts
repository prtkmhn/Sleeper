// What this device can do in the night that a browser cannot, and the few words the page and the iPhone app say to each other about it.
// In a browser `can` is empty and nothing here does anything. The phone's half is ios/Lull/Web/LullNight.swift.
import { alsoAnswer, tellPhone } from '../state/phone';

/** snore: it listens for snoring itself. head: AirPods tell how your head turns. health: it may know how long you slept.
 *  awake: it can keep its screen on. inside: all songs already lie in the app. */
export type Skill = 'snore' | 'head' | 'health' | 'awake' | 'inside';
/** The app writes this list before the page starts. A browser has none, and neither has an app from before. */
export const can: Readonly<Partial<Record<Skill, boolean>>> = { ...(globalThis as { lullCan?: Partial<Record<Skill, boolean>> }).lullCan };

/** Last night as Health has it, in minutes. */
export interface Slept { asleep: number; deep: number; rem: number }

/** The phone's microphone listens for snoring, or stops. no: it may not. later: not from behind the lock screen. */
export const listenOnPhone = async (on: boolean): Promise<'on' | 'no' | 'later'> => { const said = can.snore ? await tellPhone('snore', { on }) : null; return said === 'on' || said === 'no' ? said : 'later'; };
/** AirPods tell how the head turns, or stop. */
export const followHead = async (on: boolean): Promise<boolean> => !!can.head && await tellPhone('head', { on }) === true;
/** The screen stays on, or may go dark again. */
export const holdScreen = (on: boolean): void => { if (can.awake) void tellPhone('awake', { on }); };
/** How you slept. Health is only asked for its permission when `ask` is set: inside a touch, never by itself. */
export async function sleptLast(ask = false): Promise<Slept | null> {
  const n = can.health ? await tellPhone('night', { ask }) as Partial<Slept> | null | undefined : null;
  return typeof n?.asleep === 'number' && n.asleep > 0 ? { asleep: n.asleep, deep: n.deep ?? 0, rem: n.rem ?? 0 } : null;
}

/** What the phone tells by itself: it heard snoring or a cough, the listening was cut off, the head turned by so many radians. */
export const onPhoneNews = (news: { heard?(what: 'snoring' | 'cough'): void; deaf?(): void; head?(angle: number): void }): void => alsoAnswer({ ...news } as Record<string, (...a: never[]) => void>);
