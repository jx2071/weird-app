import { useEffect, useRef, type ReactNode } from 'react';

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="dlg" aria-label={title} onClose={onClose} onClick={e => { if (e.target === ref.current) onClose(); }}>
      <div className="dialog"><h2>{title}</h2>{children}</div>
    </dialog>
  );
}
