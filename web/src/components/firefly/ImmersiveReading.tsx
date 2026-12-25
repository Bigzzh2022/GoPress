import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, X } from 'lucide-react';
import type { TocItem } from '../../utils/markdown';
import { MarkdownContent } from '../MarkdownContent';
import { useSiteConfig } from '../../config/site-context';

/**
 * 沉浸阅读覆盖层：类 PDF 专注阅读面，只保留文章卡片与可选目录栏；
 * 隐藏导航栏、侧边栏、页脚、壁纸，阅读面始终不透明，Esc 或按钮退出。
 */
export function ImmersiveReadingOverlay({
  open,
  title,
  content,
  metaLine,
  toc,
  onClose,
}: {
  open: boolean;
  title: string;
  content: string;
  metaLine?: string;
  toc: TocItem[];
  onClose: () => void;
}) {
  const { theme, resolvedMode } = useSiteConfig();
  const ir = theme.immersive_reading;
  const [tocOpen, setTocOpen] = useState(true);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey, true);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;
  const tocLeft = ir.tocPosition !== 'right';
  const showToc = ir.tocEnabled && tocOpen && toc.length > 0;

  const jump = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    const root = document.querySelector('.ff-immersive-root');
    root?.querySelectorAll('h2[id], h3[id]').forEach((h) => {
      if (h.id === id) h.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  return createPortal(
    <div className={`firefly-app ff-immersive-root ${resolvedMode === 'dark' ? 'is-dark' : 'is-light'} toc-${ir.tocPosition}`} role="dialog" aria-modal="true" aria-label="沉浸阅读模式">
      <div className={`ff-immersive-layout${showToc ? ' has-toc' : ''} ${tocLeft ? 'is-left-toc' : 'is-right-toc'}`}>
        {showToc && (
          <nav className="ff-immersive-toc" aria-label="沉浸阅读目录">
            <div className="ff-immersive-toc-head">
              <span>目录</span>
              <button
                type="button" aria-label="折叠目录" title="折叠目录"
                onClick={() => setTocOpen(false)}
              >
                {tocLeft ? <PanelLeftClose size={16} /> : <PanelRightClose size={16} />}
              </button>
            </div>
            <div className="ff-immersive-toc-list">
              {toc.map((item) => (
                <a key={item.id} href={`#${item.id}`} className={`is-lv${item.level}`} onClick={(e) => jump(e, item.id)}>
                  {item.text}
                </a>
              ))}
            </div>
          </nav>
        )}
        <div className="ff-immersive-scroll" id="ff-immersive-scroll-body">
          <article className="ff-immersive-card">
            <h1 className="ff-post-detail-title">{title}</h1>
            {metaLine && <p className="ff-immersive-meta">{metaLine}</p>}
            <div className="ff-immersive-body"><MarkdownContent content={content} className="ff-markdown" /></div>
          </article>
        </div>
      </div>

      <div className="ff-immersive-controls">
        {ir.tocEnabled && !tocOpen && (
          <button
            type="button"
            className="ff-immersive-fab"
            title="展开目录"
            aria-label="展开目录"
            onClick={() => setTocOpen(true)}
          >
            {tocLeft ? <PanelLeftOpen size={18} /> : <PanelRightOpen size={18} />}
            <span>目录</span>
          </button>
        )}
        <button type="button" className="ff-immersive-fab is-primary" title="退出沉浸阅读（Esc）" onClick={onClose}>
          <X size={18} />
          <span>退出沉浸阅读</span>
        </button>
      </div>
      <div className="ff-immersive-badge" aria-hidden="true"><BookOpen size={14} /> 沉浸阅读中 · 按 Esc 退出</div>
    </div>,
    document.body,
  );
}
