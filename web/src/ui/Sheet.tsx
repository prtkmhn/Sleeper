import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Close } from './icons';

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLInputElement>('.prompt input')?.focus();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className="sheet-backdrop" aria-label={title} onCancel={onClose} onClick={onClose}>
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
