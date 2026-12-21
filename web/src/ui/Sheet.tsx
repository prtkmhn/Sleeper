import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import './picker.css';
import { Back, Close } from './icons';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  variant?: 'library';
  initialFocus?: string;
  onBack?: () => void;
  backLabel?: string;
}

export function Sheet({ title, onClose, children, variant, initialFocus, onBack, backLabel = 'Back' }: Props) {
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
      aria-labelledby={titleId} aria-label={title}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="sheet">
        <div className="sheet-head">
          <div className="picker-heading">
            {onBack && <button type="button" className="icon-btn" aria-label={backLabel} onClick={onBack}><Back /></button>}
            <h2 id={titleId}>{title}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><Close /></button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </dialog>
  );
}
