import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import DOMPurify from 'dompurify';
import { useSiteConfig } from '../../config/site-context';

export function Footer() {
  const { settings, theme, siteName, copyrightName } = useSiteConfig();
  const year = new Date().getFullYear();
  const tagline = settings?.footer_text?.trim() || [siteName, theme.powered_by].filter(Boolean).join(' · ');
  const links = [
    theme.features.archive !== false ? { label: '归档', to: '/archive' } : null,
    theme.features.categories !== false ? { label: '分类', to: '/categories' } : null,
    theme.features.tags !== false ? { label: '标签', to: '/tags' } : null,
    theme.features.series !== false ? { label: '系列', to: '/series' } : null,
    { label: '文章', to: '/posts' },
    theme.features.about !== false ? { label: '关于', to: '/about' } : null,
  ].filter((item): item is { label: string; to: string } => item !== null);

  // 文档规则：剔除 HTML 注释后若为空则不渲染任何自定义块。
  const customHtml = useMemo(() => {
    const raw = theme.footer_html || '';
    const stripped = raw.replace(/<!--[\s\S]*?-->/g, '').trim();
    if (!stripped) return '';
    return DOMPurify.sanitize(stripped, {
      ALLOWED_TAGS: ['div', 'span', 'p', 'a', 'img', 'br', 'strong', 'em', 'b', 'i', 'small', 'hr', 'ul', 'li'],
      ALLOWED_ATTR: ['href', 'target', 'rel', 'src', 'alt', 'style', 'title'],
      ALLOW_DATA_ATTR: false,
    });
  }, [theme.footer_html]);

  return (
    <footer className="ff-footer">
      <div className="ff-footer-divider" />
      <div className="ff-footer-inner">
        {customHtml && (
          <div
            className="ff-footer-custom"
            // DOMPurify 已严格限制标签与属性，外链样式仅允许安全内联 CSS。
            dangerouslySetInnerHTML={{ __html: customHtml }}
          />
        )}
        <div>
          © {year} {copyrightName}. All Rights Reserved.
        </div>
        <div>
          {links.map((item, index) => (
            <span key={item.to}>
              {index > 0 && <span aria-hidden="true"> / </span>}
              <Link to={item.to}>{item.label}</Link>
            </span>
          ))}
        </div>
        <div className="ff-footer-feed-links">
          <Link to="/rss">RSS</Link>
          <span aria-hidden="true"> / </span>
          <Link to="/atom">Atom</Link>
          <span aria-hidden="true"> / </span>
          <a href="/llms.txt" target="_blank" rel="noreferrer noopener">llms.txt</a>
        </div>
        <div className="ff-footer-powered">{tagline}</div>
      </div>
    </footer>
  );
}
