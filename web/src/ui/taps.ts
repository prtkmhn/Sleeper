import { useEffect } from 'react';

/**
 * Browsers can synthesize a click after dragging out of a button and back,
 * or dispatch it on a shared ancestor (such as the sheet backdrop). Only
 * activate buttons and backdrops after a deliberate tap. Native range
 * controls and scrolling retain the complete pointer stream.
 */
export function useDeliberateTaps() {
  useEffect(() => {
    let start: { x: number; y: number; id: number } | undefined;
    let moved = false;
    const down = (e: PointerEvent) => {
      if (!e.isPrimary) { moved = true; return; }
      start = { x: e.clientX, y: e.clientY, id: e.pointerId };
      moved = false;
    };
    const track = (e: PointerEvent) => {
      if (start?.id !== e.pointerId) return;
      if (e.type === 'pointercancel' || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 12) moved = true;
      if (e.type !== 'pointermove') start = undefined;
    };
    const click = (e: MouseEvent) => {
      if (!moved || !e.detail || !(e.target instanceof Element)) return;
      if (!e.target.closest('button') && !e.target.matches('.sheet-backdrop, .words, .pane')) return;
      e.preventDefault();
      e.stopPropagation();
    };
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('pointermove', track, true);
    document.addEventListener('pointerup', track, true);
    document.addEventListener('pointercancel', track, true);
    document.addEventListener('click', click, true);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('pointermove', track, true);
      document.removeEventListener('pointerup', track, true);
      document.removeEventListener('pointercancel', track, true);
      document.removeEventListener('click', click, true);
    };
  }, []);
}
