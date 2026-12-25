import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchIntegration } from '../lib/api';
import { getErrorMessage } from '../lib/errors';
import type { CollectionItem } from '../types';
import { FfEmpty, FfError, FfLoading } from './firefly/States';
import { FfIcon } from './firefly/Icon';
import { FfPagination } from './firefly/Pagination';
import { useSiteConfig } from '../config/site-context';
import { shouldNoReferrer } from '../utils/images';

const pageSize = 24;

function CollectionCard({ item, nsfwMode, scoreLabel }: { item: CollectionItem; nsfwMode: 'off' | 'blur' | 'hide'; scoreLabel: string }) {
  const { theme } = useSiteConfig();
  const tags = (item.tags || []).slice(0, 3);
  const extraTags = Math.max(0, (item.tags || []).length - tags.length);
  const blur = nsfwMode === 'blur' && item.nsfw;
  const refPol = shouldNoReferrer(item.cover, theme.no_referrer_domains) ? 'no-referrer' : undefined;

  return (
    <a className="ff-card ff-col-card" href={item.url} target="_blank" rel="noreferrer noopener">
      <div className="ff-col-cover-wrap">
        {item.cover ? (
          <img src={item.cover} alt={item.title} loading="lazy" className={`ff-col-cover${blur ? ' is-nsfw-blur' : ''}`} referrerPolicy={refPol} />
        ) : (
          <div className="ff-col-cover-placeholder"><FfIcon name="tv" size={30} /></div>
        )}
        {item.userScore ? <span className="ff-col-uscore" title="我的评分"><FfIcon name="star" size={11} /> {item.userScore}</span> : null}
      </div>
      <div className="ff-col-body">
        <h3 title={item.title}>{item.title}</h3>
        {item.subtitle && <p className="ff-col-sub" title={item.subtitle}>{item.subtitle}</p>}
        <div className="ff-col-meta">
          {item.year && <span>{item.year}{item.season ? ` · ${item.season}` : ''}</span>}
          {item.status && <span className="ff-col-status">{item.status}</span>}
        </div>
        {item.progress && <div className="ff-col-progress">{item.progress}</div>}
        <div className="ff-col-scores">
          <span>{scoreLabel}：{item.score ? Number(item.score).toFixed(1) : '暂无'}</span>
          {item.userScore ? <span>我的评分：{item.userScore}</span> : null}
        </div>
        {!!tags.length && (
          <div className="ff-col-tags">
            {tags.map((t) => <span key={t}>{t}</span>)}
            {extraTags > 0 && <span>+{extraTags}</span>}
          </div>
        )}
      </div>
    </a>
  );
}

export function CollectionBrowser({ source }: { source: 'bangumi' | 'mal' }) {
  const { pageModules } = useSiteConfig();
  const isBg = source === 'bangumi';
  const nsfwMode = isBg ? pageModules.bangumi.nsfw : pageModules.mal.nsfw;
  const categoryOrder = pageModules.bangumi.categoryOrder;

  const [kindTab, setKindTab] = useState('');
  const [statusKey, setStatusKey] = useState('');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);

  const query = useQuery({
    queryKey: ['public', 'integration', source],
    queryFn: () => fetchIntegration(source),
    retry: false,
    staleTime: 60_000,
  });
  const items = query.data?.items || [];

  // 重置状态筛选当分类切换后该项不存在时
  useEffect(() => { setStatusKey(''); setPage(1); }, [kindTab]);

  const kindLabels: Record<string, string> = { anime: '动画', book: '书籍', music: '音乐', game: '游戏', real: '三次元', other: '其他' };
  const kindOrder = isBg
    ? [...categoryOrder, ...Object.keys(kindLabels).filter((k) => !categoryOrder.includes(k))]
    : ['anime', 'manga'];

  const kinds = useMemo(() => {
    const counts = new Map<string, number>();
    items.forEach((it) => {
      const k = it.kind || 'other';
      counts.set(k, (counts.get(k) || 0) + 1);
    });
    return kindOrder.filter((k) => (counts.get(k) || 0) > 0);
  }, [items, kindOrder.join('|')]);

  const activeKind = kindTab && kinds.includes(kindTab) ? kindTab : (kinds[0] || '');

  const statusOptions = useMemo(() => {
    if (isBg) {
      return [
        { key: 'wish', label: '想看' }, { key: 'doing', label: '在看' }, { key: 'collect', label: '看过' },
        { key: 'on_hold', label: '搁置' }, { key: 'dropped', label: '抛弃' },
      ];
    }
    return activeKind === 'manga'
      ? [
        { key: 'reading', label: '在读' }, { key: 'completed', label: '已看完' }, { key: 'on_hold', label: '搁置' },
        { key: 'dropped', label: '抛弃' }, { key: 'plan_to_read', label: '想读' },
      ]
      : [
        { key: 'watching', label: '在看' }, { key: 'completed', label: '已看完' }, { key: 'on_hold', label: '搁置' },
        { key: 'dropped', label: '抛弃' }, { key: 'plan_to_watch', label: '想看' },
      ];
  }, [isBg, activeKind]);

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return items.filter((it) => {
      if (nsfwMode === 'hide' && it.nsfw) return false;
      const kind = it.kind || 'other';
      if (activeKind && kind !== activeKind) return false;
      if (statusKey && it.statusKey !== statusKey) return false;
      if (kw && !`${it.title} ${it.subtitle || ''}`.toLowerCase().includes(kw)) return false;
      return true;
    });
  }, [items, activeKind, statusKey, keyword, nsfwMode]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  if (query.isLoading) return <FfLoading cards={4} />;
  if (query.isError) return <FfError message={getErrorMessage(query.error, '获取收藏列表失败')} onRetry={() => query.refetch()} />;
  if (query.data && !query.data.configured) {
    return <div className="ff-card ff-empty-state-box">{query.data.message || '该数据源尚未配置。'}</div>;
  }

  return (
    <>
      {query.data?.warning && <div className="ff-card ff-warning-banner">{query.data.warning}</div>}
      <section className="ff-card ff-collection-controls">
        {kinds.length > 0 && (
          <div className="ff-collection-tabs" role="tablist" aria-label="收藏分类">
            {kinds.map((k) => (
              <button
                type="button" role="tab" aria-selected={activeKind === k}
                key={k} className={activeKind === k ? 'is-active' : ''}
                onClick={() => setKindTab(k)}
              >
                {kindLabels[k] || k}
              </button>
            ))}
          </div>
        )}
        <div className="ff-filter-pills" role="group" aria-label="收藏状态筛选">
          <button type="button" className={`ff-filter-pill${statusKey === '' ? ' is-active' : ''}`} onClick={() => { setStatusKey(''); setPage(1); }}>全部</button>
          {statusOptions.map((s) => (
            <button type="button" key={s.key} className={`ff-filter-pill${statusKey === s.key ? ' is-active' : ''}`} onClick={() => { setStatusKey(s.key); setPage(1); }}>{s.label}</button>
          ))}
        </div>
        <div className="ff-search-form" role="search" onSubmit={(e) => e.preventDefault()}>
          <input
            className="ff-search-input" value={keyword}
            onChange={(e) => { setKeyword(e.target.value); setPage(1); }}
            placeholder="搜索标题…" aria-label="搜索收藏标题"
          />
        </div>
      </section>

      {!pageItems.length && <FfEmpty title="没有匹配的条目" description={items.length ? '尝试切换分类、状态或关键词。' : '该列表暂时没有数据。'} />}
      <div className="ff-col-grid">
        {pageItems.map((it) => (
          <CollectionCard
            key={`${it.kind}-${it.id}`} item={it} nsfwMode={nsfwMode}
            scoreLabel={isBg ? 'Bangumi 评分' : 'MAL 平均分'}
          />
        ))}
      </div>
      <FfPagination page={currentPage} totalPages={totalPages} onChange={(p) => { setPage(p); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
    </>
  );
}
