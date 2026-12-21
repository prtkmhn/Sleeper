import { useId, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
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

export function Sheet({ title, onClose, children, variant, initialFocus, headerAction, onBack, backLabel = 'Back' }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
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
      <div className="sheet">
        <div className="sheet-head">
          <div className="picker-heading">
            {onBack && <button type="button" className="icon-btn" aria-label={backLabel} onClick={onBack}><Back /></button>}
            <h2 id={titleId}>{title}</h2>
          </div>
          {headerAction}
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><Close /></button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </dialog>
  );
}
