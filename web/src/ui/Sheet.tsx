import { useLayoutEffect, useRef, type ReactNode } from 'react';
import './picker.css';
import { Close } from './icons';

export function Sheet({ title, onClose, children, variant, initialFocus }: { title: string; onClose: () => void; children: ReactNode; variant?: 'library'; initialFocus?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLInputElement>('.prompt input')?.focus();
    useLayoutEffect(() => {
    if (initialFocus) ref.current?.querySelector<HTMLElement>(initialFocus)?.focus();
  }, [initialFocus]);
  return () => dialog.close();
  }, []);
  useLayoutEffect(() => {
    if (initialFocus) ref.current?.querySelector<HTMLElement>(initialFocus)?.focus();
  }, [initialFocus]);
  return (
    <dialog ref={ref} className={`sheet-backdrop${variant ? ` picker-${variant}` : ''}`} aria-label={title} onCancel={onClose} onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grab" />
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Close /></button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </dialog>
  );
}
