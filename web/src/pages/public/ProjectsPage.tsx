import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchProjects } from '../../lib/api';
import { getErrorMessage } from '../../lib/errors';
import { useDocumentTitle } from '../../app/hooks';
import { FfEmpty, FfError, FfLoading } from '../../components/firefly/States';
import { FfIcon } from '../../components/firefly/Icon';
import { useSiteConfig } from '../../config/site-context';
import { projectStatusMeta, projectStatusOrder } from '../../utils/projects';
import { formatInTimezone } from '../../utils/time';
import { shouldNoReferrer } from '../../utils/images';

export default function ProjectsPage() {
  const { pageModules, theme } = useSiteConfig();
  const cfg = pageModules.projects;
  useDocumentTitle(cfg.title.trim() || '项目');
  const [status, setStatus] = useState('all');
  const [keyword, setKeyword] = useState('');

  const query = useQuery({ queryKey: ['public', 'projects'], queryFn: () => fetchProjects() });
  const all = query.data || [];

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return all.filter((p) => {
      if (status !== 'all' && p.status !== status) return false;
      if (kw && !`${p.title} ${p.description} ${p.tags.join(' ')}`.toLowerCase().includes(kw)) return false;
      return true;
    });
  }, [all, status, keyword]);

  return (
    <>
      <header className="ff-card ff-page-card-head">
        <h1>{cfg.title.trim() || '项目'}</h1>
        <p>{cfg.description.trim() || '个人开源项目、作品与实践记录'}</p>
      </header>

      <section className="ff-card ff-collection-controls">
        <div className="ff-filter-pills" role="group" aria-label="项目状态筛选">
          <button type="button" className={`ff-filter-pill${status === 'all' ? ' is-active' : ''}`} onClick={() => setStatus('all')}>全部</button>
          {projectStatusOrder.map((key) => {
            const m = projectStatusMeta(key);
            return (
              <button type="button" key={key} className={`ff-filter-pill${status === key ? ' is-active' : ''}`} onClick={() => setStatus(key)}>
                {m.label}
              </button>
            );
          })}
        </div>
        <div className="ff-search-form" role="search" onSubmit={(e) => e.preventDefault()}>
          <input className="ff-search-input" value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="按名称、描述或标签搜索项目…" aria-label="搜索项目" />
        </div>
      </section>

      {query.isLoading && <FfLoading cards={4} />}
      {query.isError && <FfError message={getErrorMessage(query.error)} onRetry={() => query.refetch()} />}
      {query.data && !filtered.length && <FfEmpty title="没有匹配的项目" description={all.length ? '尝试切换状态或关键词。' : '还没有发布项目，管理员可在控制端「页面内容 → 项目」中添加。'} />}

      <div className="ff-projects-grid">
        {filtered.map((p) => {
          const m = projectStatusMeta(p.status);
          return (
            <Link key={p.slug} className="ff-card ff-project-card" to={`/projects/${encodeURIComponent(p.slug)}`}>
              {p.image && (
                <div className="ff-project-cover">
                  <img src={p.image} alt={p.title} loading="lazy" referrerPolicy={shouldNoReferrer(p.image, theme.no_referrer_domains) ? 'no-referrer' : undefined} />
                </div>
              )}
              <div className="ff-project-body">
                <div className="ff-project-top">
                  <span className={`ff-status-badge tone-${m.tone}`}><FfIcon name={m.icon} size={12} /> {m.label}</span>
                  <small>{formatInTimezone(p.published, theme.timezone, 'date')}</small>
                </div>
                <h2>{p.title}</h2>
                {p.description && <p className="ff-project-desc">{p.description}</p>}
                {!!p.tags.length && <div className="ff-col-tags">{p.tags.slice(0, 5).map((t) => <span key={t}>{t}</span>)}</div>}
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
