import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchBilibili } from '../../lib/api';
import { getErrorMessage } from '../../lib/errors';
import type { BilibiliItem } from '../../types';
import { useDocumentTitle } from '../../app/hooks';
import { FfEmpty, FfError, FfLoading } from '../../components/firefly/States';
import { FfIcon } from '../../components/firefly/Icon';
import { FfPagination } from '../../components/firefly/Pagination';
import { SimpleModal } from '../../components/SimpleModal';
import { useSiteConfig } from '../../config/site-context';
import { shouldNoReferrer } from '../../utils/images';

const fixedTypes = ['TV', '剧场版', '纪录片', '国创', '电视剧', '演唱会'];
const pageSize = 24;

function BiliCard({ item, onOpen }: { item: BilibiliItem; onOpen: () => void }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <button type="button" className="ff-card ff-bili-card" onClick={onOpen}>
      <div className={`ff-bili-cover${loaded ? ' is-loaded' : ''}`}>
        {item.cover && <img src={item.cover} alt="" loading="lazy" referrerPolicy="no-referrer" onLoad={() => setLoaded(true)} />}
        {item.score > 0 && <span className="ff-bili-score">{item.score.toFixed(1)}</span>}
      </div>
      <div className="ff-bili-body">
        <strong>{item.title}</strong>
        <div className="ff-bili-meta"><span>{item.type}</span><span>{item.status}</span></div>
      </div>
    </button>
  );
}

export default function BilibiliPage() {
  useDocumentTitle('哔哩哔哩追番');
  const { theme } = useSiteConfig();
  const [keyword, setKeyword] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [sort, setSort] = useState('score-desc');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<BilibiliItem | null>(null);

  const query = useQuery({ queryKey: ['public', 'bilibili-list'], queryFn: fetchBilibili, retry: false });
  const items = query.data?.items || [];

  const typeOptions = useMemo(() => {
    const set = new Set<string>(fixedTypes);
    items.forEach((it) => { if (it.type) set.add(it.type); });
    return [...set];
  }, [items]);

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    const list = items.filter((it) => {
      if (typeFilter && it.type !== typeFilter) return false;
      if (kw && !it.title.toLowerCase().includes(kw)) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      switch (sort) {
        case 'score-asc': return a.score - b.score;
        case 'date-desc': return (b.date || '').localeCompare(a.date || '');
        case 'date-asc': return (a.date || '').localeCompare(b.date || '');
        default: return b.score - a.score;
      }
    });
  }, [items, keyword, typeFilter, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <>
      <header className="ff-card ff-page-card-head">
        <h1>哔哩哔哩追番</h1>
        <p>{query.data?.configured === false ? '配置 Bilibili UID 后展示追番与追剧记录' : `共 ${items.length} 部追番/追剧记录`}</p>
      </header>

      {query.isLoading && <FfLoading cards={6} />}
      {query.isError && <FfError message={getErrorMessage(query.error, '获取 B 站追番数据失败（可能存在 B 站风控限制），请稍后重试')} onRetry={() => query.refetch()} />}
      {query.data && !query.data.configured && (
        <div className="ff-card ff-empty-state-box">
          {query.data.message || '尚未配置 Bilibili UID，请在站点设置 → 页面配置 → 第三方数据源中填写。'}
        </div>
      )}
      {query.data?.warning && <div className="ff-card ff-warning-banner">{query.data.warning}</div>}

      {query.data?.configured && (
        <>
          <section className="ff-card ff-collection-controls" aria-label="筛选与排序">
            <div className="ff-search-form" role="search" onSubmit={(e) => e.preventDefault()}>
              <input
                className="ff-search-input" value={keyword}
                onChange={(e) => { setKeyword(e.target.value); setPage(1); }}
                placeholder="按标题搜索番剧…" aria-label="搜索番剧"
              />
              <select className="ff-select-input" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="排序方式">
                <option value="score-desc">评分从高到低</option>
                <option value="score-asc">评分从低到高</option>
                <option value="date-desc">日期从新到旧</option>
                <option value="date-asc">日期从旧到新</option>
              </select>
            </div>
            <div className="ff-filter-pills">
              <button type="button" className={`ff-filter-pill${typeFilter === '' ? ' is-active' : ''}`} onClick={() => { setTypeFilter(''); setPage(1); }}>全部</button>
              {typeOptions.map((t) => (
                <button type="button" key={t} className={`ff-filter-pill${typeFilter === t ? ' is-active' : ''}`} onClick={() => { setTypeFilter(t); setPage(1); }}>{t}</button>
              ))}
            </div>
          </section>

          {!pageItems.length && <FfEmpty title="没有匹配的番剧" description="尝试调整搜索关键词或类型筛选。" />}
          <div className="ff-bili-grid">
            {pageItems.map((it) => <BiliCard key={it.id} item={it} onOpen={() => setSelected(it)} />)}
          </div>
          <FfPagination page={currentPage} totalPages={totalPages} onChange={(p) => { setPage(p); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
        </>
      )}

      <SimpleModal title={selected?.title || '番剧详情'} open={Boolean(selected)} onClose={() => setSelected(null)}>
        {selected && (
          <div className="ff-bili-detail">
            {selected.cover && (
              <img
                src={selected.cover} alt={selected.title} className="ff-bili-detail-cover"
                referrerPolicy={shouldNoReferrer(selected.cover, theme.no_referrer_domains) ? 'no-referrer' : undefined}
              />
            )}
            <div className="ff-bili-detail-info">
              <div className="ff-bili-detail-badges">
                <span className="ff-filter-pill is-active">{selected.type}</span>
                <span>{selected.status}</span>
                {selected.score > 0 && <strong className="ff-bili-detail-score">评分 {selected.score.toFixed(1)}</strong>}
              </div>
              {selected.date && <p>上线/更新时间：{selected.date}</p>}
              {selected.progress && <p>观看进度：{selected.progress}</p>}
              {selected.summary && <p className="ff-bili-summary">{selected.summary}</p>}
              <a className="ff-btn-regular ff-btn-primary" href={selected.url} target="_blank" rel="noreferrer noopener">
                <FfIcon name="external" size={15} /> 前往 Bilibili 观看
              </a>
            </div>
          </div>
        )}
      </SimpleModal>
    </>
  );
}
