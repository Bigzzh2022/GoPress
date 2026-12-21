import { useEffect, useState } from 'react';
import type { TocItem } from '../../utils/markdown';
import { FfIcon } from './Icon';

export function FireflyToc({ items }: { items: TocItem[] }) {
  const [activeId, setActiveId] = useState('');

  useEffect(() => {
    if (!items.length) return;
    const update = () => {
      let current = '';
      for (const item of items) {
        const element = document.getElementById(item.id);
        if (!element) continue;
        if (element.getBoundingClientRect().top <= 140) current = item.id;
        else break;
      }
      setActiveId(current);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [items]);

  return (
    <aside className="ff-article-toc" aria-label="文章目录">
      <div className="ff-toc-title">
        <FfIcon name="list" size={16} />
        <span>文章目录</span>
      </div>
      {items.length ? (
        <nav className="ff-toc-list">
          {items.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              className={`ff-toc-item${item.level === 3 ? ' is-level-3' : ''}${activeId === item.id ? ' is-active' : ''}`}
              title={item.text}
            >
              {item.text}
            </a>
          ))}
        </nav>
      ) : (
        <p className="ff-toc-empty">当前页面没有目录</p>
      )}
    </aside>
  );
}

export function MobileToc({ items }: { items: TocItem[] }) {
  if (!items.length) return null;
  return (
    <details className="ff-mobile-toc">
      <summary>
        <FfIcon name="list" size={16} />
        查看本文目录
        <FfIcon name="chevronDown" size={16} />
      </summary>
      <nav>
        {items.map((item) => (
          <a key={item.id} href={`#${item.id}`}>
            {item.text}
          </a>
        ))}
      </nav>
    </details>
  );
}
