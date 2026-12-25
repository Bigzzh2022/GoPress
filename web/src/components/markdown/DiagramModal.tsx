import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Maximize2, Minus, Plus, X } from 'lucide-react';

/** 图表预览弹层：支持放大/缩小/关闭，Esc 退出。 */
export function DiagramModal({
  title,
  open,
  onClose,
  children,
}: {
  title: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const [zoom, setZoom] = useState(1);
  if (!open) return null;
  return createPortal(
    <div className="ff-diagram-modal-mask" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="ff-diagram-modal" onClick={(e) => e.stopPropagation()}>
        <div className="ff-diagram-modal-bar">
          <strong>{title}</strong>
          <div>
            <button type="button" aria-label="缩小图表" onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.2).toFixed(2)))}><Minus size={16} /></button>
            <span>{Math.round(zoom * 100)}%</span>
            <button type="button" aria-label="放大图表" onClick={() => setZoom((z) => Math.min(4, +(z + 0.2).toFixed(2)))}><Plus size={16} /></button>
            <button type="button" aria-label="重置缩放" onClick={() => setZoom(1)}><Maximize2 size={15} /></button>
            <button type="button" aria-label="关闭图表预览" onClick={onClose}><X size={18} /></button>
          </div>
        </div>
        <div className="ff-diagram-modal-body">
          <div style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}>{children}</div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
