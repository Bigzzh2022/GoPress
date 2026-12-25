import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react';

export function Lightbox({
  images,
  index,
  onClose,
  onNavigate,
}: {
  images: { src: string; alt?: string }[];
  index: number;
  onClose: () => void;
  onNavigate?: (nextIndex: number) => void;
}) {
  const [zoom, setZoom] = useState(1);
  const current = images[index];

  useEffect(() => {
    setZoom(1);
  }, [index]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (!onNavigate || images.length < 2) return;
      if (e.key === 'ArrowLeft') onNavigate((index - 1 + images.length) % images.length);
      if (e.key === 'ArrowRight') onNavigate((index + 1) % images.length);
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [index, images.length, onClose, onNavigate]);

  if (!current) return null;
  return createPortal(
    <div className="ff-lightbox" role="dialog" aria-modal="true" aria-label="图片预览" onClick={onClose}>
      <button type="button" className="ff-lightbox-close" aria-label="关闭预览" onClick={onClose}>
        <X size={22} />
      </button>
      <div className="ff-lightbox-toolbar" onClick={(e) => e.stopPropagation()}>
        <span>{index + 1} / {images.length}</span>
        <button type="button" aria-label="放大" onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))}><ZoomIn size={18} /></button>
        <button type="button" aria-label="缩小" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}><ZoomOut size={18} /></button>
      </div>
      {images.length > 1 && (
        <button
          type="button" className="ff-lightbox-nav is-prev" aria-label="上一张"
          onClick={(e) => { e.stopPropagation(); onNavigate?.((index - 1 + images.length) % images.length); }}
        >
          <ChevronLeft size={28} />
        </button>
      )}
      <img
        src={current.src}
        alt={current.alt || ''}
        className="ff-lightbox-img"
        style={{ transform: `scale(${zoom})` }}
        referrerPolicy="no-referrer"
        onClick={(e) => e.stopPropagation()}
      />
      {images.length > 1 && (
        <button
          type="button" className="ff-lightbox-nav is-next" aria-label="下一张"
          onClick={(e) => { e.stopPropagation(); onNavigate?.((index + 1) % images.length); }}
        >
          <ChevronRight size={28} />
        </button>
      )}
    </div>,
    document.body,
  );
}
