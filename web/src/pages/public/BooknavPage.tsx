import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { BooknavGroup, BooknavItem } from '../../types';
import { useSiteConfig } from '../../config/site-context';
import { useDocumentTitle } from '../../app/hooks';
import { FfIcon } from '../../components/firefly/Icon';

function domainOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

function LetterBadge({ title }: { title: string }) {
  return <span className="ff-booknav-letter" aria-hidden="true">{(title || '?').slice(0, 1).toUpperCase()}</span>;
}

function BooknavIcon({ icon, title, url, favicon }: { icon: string; title: string; url: string; favicon: { enabled: boolean; api: string } }) {
  const [failedSrc, setFailedSrc] = useState('');
  const domain = domainOf(url);

  if (icon) {
    const isImg = icon.startsWith('http://') || icon.startsWith('https://') || icon.startsWith('/') || icon.startsWith('./') || icon.startsWith('data:image/');
    if (!isImg && !icon.includes(':') && /^[a-zA-Z][\w-]*$/.test(icon)) {
      return <span className="ff-booknav-icon"><FfIcon name={icon} size={20} /></span>;
    }
    if (!isImg && icon.includes(':')) {
      return <span className="ff-booknav-icon"><FfIcon name={icon} size={20} /></span>;
    }
    if (failedSrc === icon) return <LetterBadge title={title} />;
    return (
      <span className="ff-booknav-icon">
        <img src={icon} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailedSrc(icon)} />
      </span>
    );
  }

  if (favicon.enabled && favicon.api && domain) {
    const src = favicon.api.replace('{domain}', encodeURIComponent(domain));
    if (failedSrc !== src) {
      return (
        <span className="ff-booknav-icon">
          <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailedSrc(src)} />
        </span>
      );
    }
  }
  return <LetterBadge title={title} />;
}

export default function BooknavPage() {
  const { pageModules } = useSiteConfig();
  const cfg = pageModules.booknav;
  useDocumentTitle(cfg.title.trim() || '书签导航');
  const [keyword, setKeyword] = useState('');

  const groups = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return cfg.groups
      .filter((g: BooknavGroup) => g.enabled !== false)
      .map((g) => ({
        ...g,
        visibleItems: (g.items || [])
          .filter((it: BooknavItem) => it.enabled !== false)
          .filter((it) => {
            if (!kw) return true;
            const dom = domainOf(it.url);
            return `${it.title} ${it.desc || ''} ${dom}`.toLowerCase().includes(kw);
          })
          .sort((a, b) => (b.weight || 0) - (a.weight || 0)),
      }))
      .filter((g) => g.visibleItems.length > 0)
      .sort((a, b) => (b.weight || 0) - (a.weight || 0));
  }, [cfg.groups, keyword]);

  const scrollToGroup = (id: string) => {
    document.getElementById(`booknav-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      <header className="ff-card ff-page-card-head">
        <h1>{cfg.title.trim() || '书签导航'}</h1>
        <p>{cfg.description.trim() || '按分类整理的常用网站与工具'}</p>
      </header>

      <section className="ff-card ff-booknav-controls">
        <div className="ff-search-form" role="search" onSubmit={(e) => e.preventDefault()}>
          <input
            className="ff-search-input" value={keyword} onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索书签标题、描述或域名…" aria-label="搜索书签"
          />
        </div>
        {groups.length > 0 && (
          <div className="ff-filter-pills" aria-label="分组锚点导航">
            {groups.map((g) => (
              <a
                key={g.id}
                className="ff-filter-pill is-anchor"
                href={`#booknav-${g.id}`}
                onClick={(e) => { e.preventDefault(); scrollToGroup(g.id); }}
              >
                {g.icon && <FfIcon name={g.icon} size={14} />}
                <span>{g.name}</span>
                <small className="ff-pill-count">{g.visibleItems.length}</small>
              </a>
            ))}
          </div>
        )}
      </section>

      {!groups.length && (
        <div className="ff-card ff-empty-state-box">
          {keyword ? '没有匹配的书签。' : '暂无书签分组，管理员可在「站点设置 → 页面配置 → 书签导航」中添加。'}
        </div>
      )}

      <div className="ff-booknav-groups">
        {groups.map((g) => (
          <section key={g.id} id={`booknav-${g.id}`} className="ff-booknav-group" aria-label={g.name}>
            <div className="ff-booknav-group-head">
              <h2>{g.icon && <FfIcon name={g.icon} size={18} />} {g.name}</h2>
              {g.desc && <span className="ff-booknav-group-desc">{g.desc}</span>}
            </div>
            <div className="ff-booknav-grid">
              {g.visibleItems.map((it) => {
                const external = /^https?:\/\//i.test(it.url);
                const inner = (
                  <>
                    <BooknavIcon icon={it.icon || ''} title={it.title} url={it.url} favicon={cfg.favicon} />
                    <div className="ff-booknav-item-body">
                      <strong>{it.title}</strong>
                      <p>{it.desc || domainOf(it.url) || it.url}</p>
                    </div>
                  </>
                );
                return external ? (
                  <a key={`${it.title}-${it.url}`} className="ff-card ff-booknav-card" href={it.url} target="_blank" rel="noreferrer noopener">
                    {inner}
                  </a>
                ) : (
                  <Link key={`${it.title}-${it.url}`} className="ff-card ff-booknav-card" to={it.url}>
                    {inner}
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
