import { useEffect, useId, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import './picker.css';
import { Back, Close } from './icons';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  variant?: 'library';
  initialFocus?: string;
  headerAction?: ReactNode;
  onBack?: () => void;
  backLabel?: string;
  /** Phone only: what sits beside the Close button at the bottom, in a thumb's reach. */
  left?: ReactNode;
  right?: ReactNode;
}

/** On a phone a sheet follows a thumb down and closes, from anywhere on it that is not scrolled. */
function usePullToClose(ref: RefObject<HTMLElement>, onClose: () => void) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const sheet = ref.current!;
    let start: { x: number; y: number; t: number } | undefined, pull = 0;
    const down = (e: TouchEvent) => {
      const on = e.target as Element, body = sheet.querySelector('.sheet-body');
      start = undefined;
      if (e.touches.length !== 1 || on.closest('input, select, textarea')) return;
      if (body?.contains(on) && body.scrollTop > 0) return;
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: e.timeStamp };
      pull = 0;
    };
    const move = (e: TouchEvent) => {
      if (!start) return;
      const x = e.touches[0].clientX - start.x, y = e.touches[0].clientY - start.y;
      if (!pull && Math.hypot(x, y) < 8) return;
      if (!pull && y < Math.abs(x) * 1.2) { start = undefined; return; }
      e.preventDefault();
      pull = Math.max(1, y);
      sheet.style.transition = 'none';
      sheet.style.translate = `0 ${pull}px`;
    };
    const up = (e: TouchEvent) => {
      const far = pull > 110 || pull > 36 && pull / (e.timeStamp - (start?.t ?? 0)) > .5;
      if (start && pull) {
        sheet.style.transition = 'translate .22s ease-out';
        sheet.style.translate = far ? '0 100%' : '';
        if (far) window.setTimeout(() => close.current(), 170);
      }
      start = undefined; pull = 0;
    };
    sheet.addEventListener('touchstart', down, { passive: true });
    sheet.addEventListener('touchmove', move, { passive: false });
    sheet.addEventListener('touchend', up);
    sheet.addEventListener('touchcancel', up);
    return () => {
      sheet.removeEventListener('touchstart', down);
      sheet.removeEventListener('touchmove', move);
      sheet.removeEventListener('touchend', up);
      sheet.removeEventListener('touchcancel', up);
    };
  }, [ref]);
}

function keepTabInSheet(event: KeyboardEvent<HTMLDialogElement>) {
  if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
    'button, input, select, textarea, a[href], summary, [tabindex]',
  )).filter((element) => element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length);
  const first = items[0];
  const last = items.at(-1);
  if (!first || !last) return;
  const edge = event.shiftKey ? first : last;
  if (document.activeElement !== edge) return;
  event.preventDefault();
  (event.shiftKey ? last : first).focus();
}

export function Sheet({ title, onClose, children, variant, initialFocus, headerAction, onBack, backLabel = 'Back', left, right }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  usePullToClose(panel, onClose);
  const titleId = useId();
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useLayoutEffect(() => {
    if (initialFocus) ref.current?.querySelector<HTMLElement>(initialFocus)?.focus();
  }, [initialFocus]);

  return (
    <dialog ref={ref} className={`sheet-backdrop picker-glass${variant ? ` picker-${variant}` : ''}`}
      role="dialog" aria-labelledby={titleId} aria-label={title} onKeyDown={keepTabInSheet}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={panel} className="sheet">
        <div className="sheet-head">
          <div className="picker-heading">
            {onBack && <button type="button" className="icon-btn" aria-label={backLabel} onClick={onBack}><Back /></button>}
            <h2 id={titleId}>{title}</h2>
          </div>
          {headerAction}
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><Close /></button>
        </div>
        <div className="sheet-body">{children}</div>
        <div className="sheet-foot">
          <span>{onBack ? <button type="button" className="water-action" aria-label={backLabel} onClick={onBack}><Back /> Back</button> : left}</span>
          <button type="button" className="bubble" onClick={onClose} aria-label="Close"><Close /></button>
          <span>{right}</span>
        </div>
      </div>
    </dialog>
  );
}
