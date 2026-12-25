import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export function SimpleModal({ title, open, onClose, children, width = 680 }: { title: string; open: boolean; onClose: () => void; children: ReactNode; width?: number }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div className="ff-simple-modal-mask" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="ff-simple-modal" style={{ maxWidth: `${width}px` }} onClick={(e) => e.stopPropagation()}>
        <div className="ff-simple-modal-head">
          <strong>{title}</strong>
          <button type="button" className="ff-icon-btn" aria-label="关闭弹窗" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="ff-simple-modal-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
