import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export default function Modal({ open, title, description, id, busy = false, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!open) return;
    const trigger = document.activeElement;
    dialog.showModal();
    dialog.querySelector('[data-modal-focus], [data-asset-name]')?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [open]);

  return <dialog ref={ref} aria-labelledby={`${id}-title`} aria-describedby={description ? `${id}-description` : undefined}
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
    className="app-dialog w-[calc(100%-2rem)] max-w-xl rounded-3xl border border-slate-200 p-0 text-slate-900 shadow-2xl">
    {open && <>
      <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-100 bg-white px-5 py-4 sm:px-6">
        <div><h2 id={`${id}-title`} className="text-xl font-bold">{title}</h2>{description && <p id={`${id}-description`} className="mt-2 text-sm text-slate-500">{description}</p>}</div>
        <button type="button" disabled={busy} onClick={onClose} aria-label={`${title} 닫기`} className="shrink-0 rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={20} /></button>
      </div>
      <div className="p-5 sm:p-6">{children}</div>
    </>}
  </dialog>;
}
