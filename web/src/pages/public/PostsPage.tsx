import { useEffect, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { fetchCategories, fetchPosts, fetchTags } from '../../lib/api';
import { getErrorMessage } from '../../lib/errors';
import { useDocumentTitle } from '../../app/hooks';
import { FfPagination } from '../../components/firefly/Pagination';
import { FireflyPostCard } from '../../components/firefly/PostCard';
import { FfEmpty, FfError, FfLoading } from '../../components/firefly/States';
import { FfIcon } from '../../components/firefly/Icon';
import { useSiteConfig } from '../../config/site-context';
import { useMediaQuery } from '../../hooks/useMediaQuery';

export default function PostsPage() {
  useDocumentTitle('文章列表');
  const [searchParams, setSearchParams] = useSearchParams();
  const keyword = searchParams.get('keyword') || '';
  const category = searchParams.get('category') || '';
  const tag = searchParams.get('tag') || '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const [searchInput, setSearchInput] = useState(keyword);
  const { theme } = useSiteConfig();
  const isMobile = useMediaQuery('(max-width: 767px)');
  const pageSize = theme.posts_per_page;
  const listMode = isMobile ? (theme.post_list.mobile_mode || theme.post_list.mode) : theme.post_list.mode;
  const grid = listMode === 'grid';
  const masonry = grid && theme.post_list.masonry;
  const searchEnabled = theme.features.search;
  const effectiveKeyword = searchEnabled ? keyword : '';

  useEffect(() => setSearchInput(keyword), [keyword]);

  const categoriesQuery = useQuery({ queryKey: ['public', 'categories'], queryFn: fetchCategories });
  const tagsQuery = useQuery({ queryKey: ['public', 'tags'], queryFn: fetchTags });
  const postsQuery = useQuery({
    queryKey: ['public', 'posts', { page, page_size: pageSize, keyword: effectiveKeyword, category, tag }],
    queryFn: () => fetchPosts({ page, page_size: pageSize, keyword: effectiveKeyword, category, tag }),
  });

  const updateFilters = (changes: Record<string, string>) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(changes).forEach(([key, value]) => {
      if (value) next.set(key, value);
      else next.delete(key);
    });
    if (!('page' in changes)) next.delete('page');
    setSearchParams(next);
  };

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    updateFilters({ keyword: searchInput.trim() });
  };

  const reset = () => {
    setSearchInput('');
    setSearchParams({});
  };

  const activeCategory = categoriesQuery.data?.find((item) => item.name === category || item.slug === category);
  const activeTag = tagsQuery.data?.find((item) => item.name === tag || item.slug === tag);
  const hasFilters = !!(effectiveKeyword || category || tag);

  return (
    <>
      <header className="ff-card ff-page-card-head">
        <h1>文章列表</h1>
        <p>
          {postsQuery.data ? `共 ${postsQuery.data.total} 篇文章` : '正在整理文章…'}
          {activeCategory && ` · 分类：${activeCategory.name}`}
          {activeTag && ` · 标签：${activeTag.name}`}
        </p>
      </header>

      <section className="ff-card ff-search-page" aria-label="文章筛选">
        {searchEnabled && (
        <form className="ff-search-form" onSubmit={submitSearch} role="search">
          <label className="ff-sr-only" htmlFor="ff-post-search">搜索文章</label>
          <input
            id="ff-post-search"
            className="ff-search-input"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="搜索标题、摘要或正文…"
            autoComplete="off"
          />
          <button type="submit" className="ff-btn-regular ff-btn-primary">
            <FfIcon name="search" size={16} />
            搜索
          </button>
          {hasFilters && (
            <button type="button" className="ff-btn-regular" onClick={reset}>
              重置
            </button>
          )}
        </form>
        )}

        <div className="ff-widget-tags" style={{ marginTop: searchEnabled ? '0.9rem' : 0 }}>
          <button
            type="button"
            className="ff-category-pill"
            onClick={() => updateFilters({ category: '' })}
            aria-pressed={!category}
          >
            全部分类
          </button>
          {categoriesQuery.data?.map((item) => (
            <button
              key={item.id}
              type="button"
              className="ff-category-pill"
              onClick={() => updateFilters({ category: (category === item.name || category === item.slug) ? '' : item.name })}
              aria-pressed={category === item.name || category === item.slug}
            >
              {item.name}
              <small>{item.post_count}</small>
            </button>
          ))}
        </div>

        {!!tagsQuery.data?.length && (
          <div className="ff-widget-tags" style={{ marginTop: '0.7rem' }}>
            {tagsQuery.data.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`ff-tag${tag === item.slug ? '' : ' is-soft'}`}
                onClick={() => updateFilters({ tag: (tag === item.name || tag === item.slug) ? '' : item.name })}
                aria-pressed={tag === item.name || tag === item.slug}
              >
                #{item.name}
              </button>
            ))}
          </div>
        )}
      </section>

      {postsQuery.isLoading && <FfLoading cards={4} />}
      {postsQuery.isError && (
        <FfError message={getErrorMessage(postsQuery.error)} onRetry={() => postsQuery.refetch()} />
      )}
      {postsQuery.data && !postsQuery.data.items.length && (
        <FfEmpty action={hasFilters ? { label: '清除全部筛选', onClick: reset } : undefined} />
      )}
      {!!postsQuery.data?.items.length && (
        <>
          <div className={`ff-post-list${grid ? ' is-grid' : ''}${masonry ? ' is-masonry' : ''}`}>
            {postsQuery.data.items.map((post) => (
              <FireflyPostCard key={post.id} post={post} />
            ))}
          </div>
          <FfPagination
            page={page}
            totalPages={postsQuery.data.total_pages}
            onChange={(next) => updateFilters({ page: next > 1 ? String(next) : '' })}
          />
        </>
      )}
    </>
  );
}
