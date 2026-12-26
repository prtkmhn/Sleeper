import { useEffect, useRef } from 'react';
import { getSession } from '../../state/session';

/** So long nobody touches it after it was woken: then it was only a hand in the dark, and it is night again. */
const AGAIN = 60000;
/** How long the buttons take to come back. Eyes that slept need a moment. */
const SLOW = 1500;
const TOUCH = ['pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove', 'touchend', 'mousedown', 'mouseup', 'click', 'contextmenu', 'keyup'];

/** The rest of the touch that woke it goes nowhere: it presses no button and starts no music. */
function swallow() {
  let t = 0;
  const done = () => { clearTimeout(t); TOUCH.forEach((n) => removeEventListener(n, stop, true)); removeEventListener('pointerdown', done, true); };
  const stop = (e: Event) => {
    e.stopPropagation(); if (e.cancelable) e.preventDefault();
    if (e.type === 'click') done(); else if (['pointerup', 'pointercancel', 'keyup'].includes(e.type)) { clearTimeout(t); t = window.setTimeout(done, 400); }
  };
  TOUCH.forEach((n) => addEventListener(n, stop, { capture: true, passive: false }));
  // The next touch is a new one, and counts.
  setTimeout(() => addEventListener('pointerdown', done, true));
}

/** The timer has ended and the music is gone: the ride is dark, and no button, line or word comes back by itself (pages.css, data-asleep).
 *  The first touch, or any key, only wakes it. */
export function useAsleep(dark: boolean, wake: () => void, again: () => void) {
  const act = useRef({ wake, again }), left = useRef(0); act.current = { wake, again };
  useEffect(() => {
    if (!dark) return;
    const root = document.documentElement, first = (e: Event) => {
      e.stopPropagation(); if (e.type === 'keydown') e.preventDefault();
      swallow(); alone(); act.current.wake();
    };
    root.dataset.asleep = ''; clearTimeout(left.current);
    addEventListener('pointerdown', first, true); addEventListener('keydown', first, true);
    return () => {
      removeEventListener('pointerdown', first, true); removeEventListener('keydown', first, true);
      delete root.dataset.asleep; root.dataset.wakes = ''; window.setTimeout(() => { delete root.dataset.wakes; }, SLOW);
    };
  }, [dark]);
  const alone = () => {
    clearTimeout(left.current);
    left.current = window.setTimeout(() => { left.current = 0; if (!getSession().playing && !document.querySelector('dialog[open]')) act.current.again(); }, AGAIN);
  };
  useEffect(() => {
    const touched = () => { if (left.current) alone(); };
    addEventListener('pointerdown', touched); addEventListener('keydown', touched);
    return () => { clearTimeout(left.current); removeEventListener('pointerdown', touched); removeEventListener('keydown', touched); };
  }, []);
}
