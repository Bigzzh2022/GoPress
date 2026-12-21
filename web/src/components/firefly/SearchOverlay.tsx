import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { blogApi } from '../../api/blog';
import { formatDate } from '../../utils/firefly';
import { FfIcon } from './Icon';

export function SearchOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [term, setTerm] = useState('');
  const [debounced, setDebounced] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
      document.body.style.overflow = 'hidden';
    } else {
      setTerm('');
      setDebounced('');
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => setDebounced(term.trim()), 260);
    return () => window.clearTimeout(timer);
  }, [term, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const resultsQuery = useQuery({
    queryKey: ['public', 'search-overlay', debounced],
    queryFn: () => blogApi.posts({ page: 1, page_size: 8, keyword: debounced }),
    enabled: open && debounced.length > 0,
    staleTime: 30 * 1000,
  });

  if (!open) return null;
  const results = resultsQuery.data?.items || [];

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const query = term.trim();
    if (!query) return;
    onClose();
    navigate(`/search?q=${encodeURIComponent(query)}`);
  };

  return (
    <div
      className="ff-search-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="搜索文章"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="ff-search-panel">
        <form className="ff-search-panel-head" onSubmit={submit} role="search">
          <FfIcon name="search" size={20} />
          <label className="ff-sr-only" htmlFor="ff-search-overlay-input">搜索文章</label>
          <input
            id="ff-search-overlay-input"
            ref={inputRef}
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="搜索标题、摘要或正文…"
            autoComplete="off"
          />
          <button type="button" className="ff-search-panel-close" onClick={onClose} aria-label="关闭搜索">
            <FfIcon name="close" size={18} />
          </button>
        </form>

        <div className="ff-search-panel-list">
          {!debounced && <p className="ff-search-hint">输入关键词开始搜索，按 Esc 关闭。</p>}
          {debounced && resultsQuery.isLoading && <p className="ff-search-hint">正在搜索…</p>}
          {debounced && resultsQuery.isError && (
            <p className="ff-search-hint">搜索暂时不可用，请稍后再试。</p>
          )}
          {debounced && !resultsQuery.isLoading && !resultsQuery.isError && !results.length && (
            <p className="ff-search-hint">没有找到与「{debounced}」相关的文章。</p>
          )}
          {results.map((post) => (
            <Link
              key={post.id}
              className="ff-search-result"
              to={`/posts/${encodeURIComponent(post.slug)}`}
              onClick={onClose}
            >
              <h2>{post.title}</h2>
              <div className="ff-post-meta">
                <span>{post.category?.name || '未分类'}</span>
                <span>{formatDate(post.published_at || post.created_at)}</span>
              </div>
              <p>{post.excerpt}</p>
            </Link>
          ))}
          {debounced && !!results.length && (
            <button
              type="button"
              className="ff-btn-regular"
              style={{ width: '100%', marginTop: '0.6rem' }}
              onClick={() => {
                onClose();
                navigate(`/search?q=${encodeURIComponent(debounced)}`);
              }}
            >
              查看全部结果
              <FfIcon name="arrowRight" size={15} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
