// Time in plain words, and what the way of the sun means in minutes. The logic is that of the old pages (ui/ride/pages); only the way is new.
import { endSession, getSession, setTimer } from '../../../state/session';
import { sessionById } from '../../../core/sessions';
import { minutesAt } from '../../../world/ride/sky';
import { hillOf } from '../../ride/pages/Timer';
import { bigMinutes, clockOf } from '../../ride/pages/time';

/** 0 the top of the way .. 1 its right foot: so high is the light of the clock. */
export const highOf = (a: number) => 1 - Math.min(1, Math.max(0, a));
/** The minutes for a place on the way. 0: no end, at the very top. */
export const minutesOn = (a: number) => minutesAt(highOf(a));
export const placeOf = (minutes: number) => 1 - hillOf(minutes);

/** "35 min", "2½ hours", "No end". */
export function sayLong(m: number): string {
  if (!m) return 'No end';
  if (m < 120) return `${m} min`;
  const [n, word] = bigMinutes(m); return `${n} ${word}`;
}
/** 8:05. Nobody sets a timer for longer than half a day, so morning or evening need not be said. */
export const shortClock = (at: number) => clockOf(new Date(at)).replace(/ [ap]m$/, '');

/** The time the sun was let go at. It counts from now on, whatever ran before. */
export function setTime(m: number): void {
  const { playing, starting, sessionId } = getSession();
  // A guided session that was stopped would take the new time away when you press Play. The Journey of Life goes on where it was.
  if (!playing && !starting && sessionId && !sessionById(sessionId)?.journey) endSession();
  if (m) setTimer('fixed', m); else setTimer('none');
}
