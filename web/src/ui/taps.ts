import { useEffect } from 'react';

/** On a button, or as near to it as its edge of water reaches. */
export const within = (r: { left: number; right: number; top: number; bottom: number }, x: number, y: number) =>
  x > r.left - 12 && x < r.right + 12 && y > r.top - 12 && y < r.bottom + 12;

/**
 * Browsers can synthesize a click after dragging out of a button and back,
 * or dispatch it on a shared ancestor (such as the sheet backdrop). Only
 * activate buttons and backdrops after a deliberate tap. Native range
 * controls and scrolling retain the complete pointer stream.
 */
export function useDeliberateTaps() {
  useEffect(() => {
    let start: { x: number; y: number; id: number; drop?: DOMRect } | undefined;
    let moved = false;
    const keyboard = () => { delete document.documentElement.dataset.pointer; };
    const down = (e: PointerEvent) => {
      document.documentElement.dataset.pointer = e.pointerType;
      if (!e.isPrimary) { moved = true; return; }
      // A thumb rolls while it presses. On a round button the tap counts for as long as it stays on that button.
      const drop = e.target instanceof Element ? e.target.closest('.drop, .orb, .tab')?.getBoundingClientRect() : undefined;
      start = { x: e.clientX, y: e.clientY, id: e.pointerId, drop };
      moved = false;
    };
    const track = (e: PointerEvent) => {
      if (start?.id !== e.pointerId) return;
      if (e.type === 'pointercancel' || (start.drop ? !within(start.drop, e.clientX, e.clientY) : Math.hypot(e.clientX - start.x, e.clientY - start.y) > 12)) moved = true;
      if (e.type !== 'pointermove') start = undefined;
    };
    const click = (e: MouseEvent) => {
      if (!moved || !e.detail || !(e.target instanceof Element)) return;
      if (!e.target.closest('button') && !e.target.matches('.sheet-backdrop, .words, .pane')) return;
      e.preventDefault();
      e.stopPropagation();
    };
    document.addEventListener('keydown', keyboard, true);
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('pointermove', track, true);
    document.addEventListener('pointerup', track, true);
    document.addEventListener('pointercancel', track, true);
    document.addEventListener('click', click, true);
    return () => {
      document.removeEventListener('keydown', keyboard, true);
      keyboard();
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('pointermove', track, true);
      document.removeEventListener('pointerup', track, true);
      document.removeEventListener('pointercancel', track, true);
      document.removeEventListener('click', click, true);
    };
  }, []);
}
