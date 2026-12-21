import { useEffect, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { blogApi } from '../../api/blog';
import { getErrorMessage } from '../../api/client';
import { useDocumentTitle } from '../../app/hooks';
import { FfIcon } from '../../components/firefly/Icon';
import { FfPagination } from '../../components/firefly/Pagination';
import { FfError } from '../../components/firefly/States';
import { useSiteConfig } from '../../config/site-context';
import { formatDate, splitByKeyword } from '../../utils/firefly';

function Highlight({ text, keyword }: { text: string; keyword: string }) {
  return (
    <>
      {splitByKeyword(text, keyword).map((part, index) =>
        part.match ? <mark key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>,
      )}
    </>
  );
}

export default function SearchPage() {
  useDocumentTitle('搜索');
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get('q') || '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const { theme } = useSiteConfig();
  const pageSize = Math.max(1, theme.posts_per_page || 10);
  const [input, setInput] = useState(query);

  useEffect(() => setInput(query), [query]);

  const postsQuery = useQuery({
    queryKey: ['public', 'search-page', query, page, pageSize],
    queryFn: () => blogApi.posts({ page, page_size: pageSize, keyword: query }),
    enabled: !!query,
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next = input.trim();
    setSearchParams(next ? { q: next } : {});
  };

  const changePage = (nextPage: number) => {
    const params: Record<string, string> = { q: query };
    if (nextPage > 1) params.page = String(nextPage);
    setSearchParams(params);
  };

  const results = postsQuery.data?.items || [];
  const totalPages = postsQuery.data?.total_pages || 0;

  return (
    <>
      <header className="ff-card ff-page-card-head">
        <h1>搜索</h1>
        <p>{query ? `关键词「${query}」` : '输入关键词，在全部文章中查找。'}</p>
      </header>

      <section className="ff-card ff-search-page">
        <form className="ff-search-form" onSubmit={submit} role="search">
          <label className="ff-sr-only" htmlFor="ff-search-page-input">搜索文章</label>
          <input
            id="ff-search-page-input"
            className="ff-search-input"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="搜索标题、摘要或正文…"
            autoComplete="off"
            autoFocus
          />
          <button type="submit" className="ff-btn-regular ff-btn-primary">
            <FfIcon name="search" size={16} />
            搜索
          </button>
        </form>

        {query && postsQuery.isLoading && <p className="ff-search-hint">正在搜索…</p>}
        {query && postsQuery.isError && (
          <FfError message={getErrorMessage(postsQuery.error)} onRetry={() => postsQuery.refetch()} />
        )}
        {query && !postsQuery.isLoading && !postsQuery.isError && !results.length && (
          <p className="ff-search-hint">没有找到与「{query}」相关的文章。</p>
        )}

        {results.map((post) => (
          <Link
            key={post.id}
            className="ff-search-result"
            to={`/posts/${encodeURIComponent(post.slug)}`}
          >
            <h2><Highlight text={post.title} keyword={query} /></h2>
            <div className="ff-post-meta">
              <span>{post.category?.name || '未分类'}</span>
              <span>{formatDate(post.published_at || post.created_at)}</span>
            </div>
            <p><Highlight text={post.excerpt || ''} keyword={query} /></p>
          </Link>
        ))}

        {query && !postsQuery.isLoading && !postsQuery.isError && (
          <FfPagination page={page} totalPages={totalPages} onChange={changePage} />
        )}
      </section>
    </>
  );
}
