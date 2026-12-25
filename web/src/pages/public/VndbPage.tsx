import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchIntegration } from '../../lib/api';
import { getErrorMessage } from '../../lib/errors';
import { useDocumentTitle } from '../../app/hooks';
import { FfEmpty, FfError, FfLoading } from '../../components/firefly/States';
import { FfIcon } from '../../components/firefly/Icon';
import { FfPagination } from '../../components/firefly/Pagination';
import { useSiteConfig } from '../../config/site-context';

const pageSize = 24;

export default function VndbPage() {
  const { pageModules } = useSiteConfig();
  const nsfwMode = pageModules.vndb.nsfw;
  useDocumentTitle('VNDB');
  const [statusTab, setStatusTab] = useState('');
  const [subFilter, setSubFilter] = useState<'all' | 'rated' | 'unrated' | 'noted'>('all');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);

  const query = useQuery({ queryKey: ['public', 'integration', 'vndb'], queryFn: () => fetchIntegration('vndb'), retry: false, staleTime: 60_000 });
  const items = query.data?.items || [];
  const statuses = query.data?.statuses || [];

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return items.filter((it) => {
      if (nsfwMode === 'hide' && it.nsfw) return false;
      if (statusTab && it.status !== statusTab) return false;
      if (subFilter === 'rated' && !(Number(it.userScore) > 0)) return false;
      if (subFilter === 'unrated' && Number(it.userScore) > 0) return false;
      if (subFilter === 'noted' && !(it.note && it.note.trim())) return false;
      if (kw && !`${it.title} ${it.subtitle || ''}`.toLowerCase().includes(kw)) return false;
      return true;
    });
  }, [items, statusTab, subFilter, keyword, nsfwMode]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <>
      <header className="ff-card ff-page-card-head">
        <h1>VNDB</h1>
        <p>视觉小说收藏记录 · 按收藏状态分组</p>
      </header>

      {query.isLoading && <FfLoading cards={4} />}
      {query.isError && <FfError message={getErrorMessage(query.error, '获取 VNDB 收藏列表失败')} onRetry={() => query.refetch()} />}
      {query.data && !query.data.configured && <div className="ff-card ff-empty-state-box">{query.data.message || '尚未配置 VNDB 用户 ID。'}</div>}

      {query.data?.configured && (
        <>
          {query.data.warning && <div className="ff-card ff-warning-banner">{query.data.warning}</div>}
          <section className="ff-card ff-collection-controls">
            <div className="ff-filter-pills" role="tablist" aria-label="收藏状态标签页">
              <button type="button" className={`ff-filter-pill${statusTab === '' ? ' is-active' : ''}`} onClick={() => { setStatusTab(''); setPage(1); }}>全部</button>
              {statuses.map((s) => (
                <button type="button" key={s.name} className={`ff-filter-pill${statusTab === s.name ? ' is-active' : ''}`} onClick={() => { setStatusTab(s.name); setPage(1); }}>
                  {s.name} <small className="ff-pill-count">{s.count}</small>
                </button>
              ))}
            </div>
            <div className="ff-filter-pills" role="group" aria-label="二级筛选">
              {([['all', '全部'], ['rated', '已评分'], ['unrated', '未评分'], ['noted', '有笔记']] as const).map(([k, label]) => (
                <button type="button" key={k} className={`ff-filter-pill is-sub${subFilter === k ? ' is-active' : ''}`} onClick={() => { setSubFilter(k); setPage(1); }}>{label}</button>
              ))}
            </div>
            <div className="ff-search-form" role="search" onSubmit={(e) => e.preventDefault()}>
              <input className="ff-search-input" value={keyword} onChange={(e) => { setKeyword(e.target.value); setPage(1); }} placeholder="搜索标题或原名…" aria-label="搜索 VNDB 条目" />
            </div>
          </section>

          {!pageItems.length && <FfEmpty title="没有匹配的条目" description="尝试切换状态标签或筛选条件。" />}
          <div className="ff-col-grid">
            {pageItems.map((it) => {
              const tags = (it.tags || []).slice(0, 3);
              const extra = Math.max(0, (it.tags || []).length - tags.length);
              return (
                <a key={it.id} className="ff-card ff-col-card" href={it.url} target="_blank" rel="noreferrer noopener">
                  <div className="ff-col-cover-wrap">
                    {it.cover ? (
                      <img
                        src={it.cover} alt={it.title} loading="lazy"
                        className={`ff-col-cover${nsfwMode === 'blur' && it.nsfw ? ' is-nsfw-blur is-strong' : ''}`}
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="ff-col-cover-placeholder"><FfIcon name="gamepad" size={30} /></div>
                    )}
                    <span className="ff-col-status-badge">{it.status}</span>
                    {it.userScore ? <span className="ff-col-uscore"><FfIcon name="star" size={11} /> {it.userScore}</span> : null}
                  </div>
                  <div className="ff-col-body">
                    <h3 title={it.title}>{it.title}</h3>
                    {it.subtitle && <p className="ff-col-sub">{it.subtitle}</p>}
                    <div className="ff-col-meta">
                      {it.year && <span>{it.year}</span>}
                      {it.lengthLabel && <span>{it.lengthLabel}</span>}
                    </div>
                    <div className="ff-col-scores">
                      <span>VNDB：{it.score ? Number(it.score).toFixed(2) : '暂无'}{it.votes ? `（${it.votes} 票）` : ''}</span>
                    </div>
                    {(it.started || it.finished) && (
                      <div className="ff-col-dates">游玩：{it.started || '?'} ~ {it.finished || '进行中'}</div>
                    )}
                    {it.note && <p className="ff-col-note" title={it.note}>{it.note}</p>}
                    {!!tags.length && (
                      <div className="ff-col-tags">
                        {tags.map((t) => <span key={t}>{t}</span>)}
                        {extra > 0 && <span>+{extra}</span>}
                      </div>
                    )}
                  </div>
                </a>
              );
            })}
          </div>
          <FfPagination page={currentPage} totalPages={totalPages} onChange={(p) => { setPage(p); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
        </>
      )}
    </>
  );
}
