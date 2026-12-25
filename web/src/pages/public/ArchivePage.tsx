import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { fetchArchives } from '../../lib/api';
import { getErrorMessage } from '../../lib/errors';
import { useDocumentTitle } from '../../app/hooks';
import { FfIcon } from '../../components/firefly/Icon';
import { FfError, FfLoading } from '../../components/firefly/States';
import { useSiteConfig } from '../../config/site-context';
import { formatMonthDay } from '../../utils/firefly';

export default function ArchivePage() {
  useDocumentTitle('归档');
  const { theme } = useSiteConfig();
  const archivesQuery = useQuery({
    queryKey: ['public', 'archives'],
    queryFn: fetchArchives,
  });
  const groups = archivesQuery.data || [];
  const [collapsed, setCollapsed] = useState<Record<number, boolean>>({});

  const isCollapsed = (year: number, index: number) => {
    if (year in collapsed) return collapsed[year];
    return theme.fold_article && groups.length > 1 && index > 0;
  };

  const total = groups.reduce((sum, group) => sum + group.count, 0);

  return (
    <>
      <header className="ff-card ff-page-card-head">
        <h1>归档</h1>
        <p>共 {total} 篇文章 · {groups.length} 个年份</p>
      </header>

      {archivesQuery.isLoading && <FfLoading cards={3} />}
      {archivesQuery.isError && (
        <FfError message={getErrorMessage(archivesQuery.error)} onRetry={() => archivesQuery.refetch()} />
      )}

      {archivesQuery.data && (
        <section className="ff-card ff-archive" aria-label="文章归档">
          {groups.map((group, index) => {
            const closed = isCollapsed(group.year, index);
            return (
              <div className="ff-archive-year-block" key={group.year}>
                <button
                  type="button"
                  className="ff-archive-year-toggle"
                  aria-expanded={!closed}
                  onClick={() =>
                    setCollapsed((current) => ({ ...current, [group.year]: !closed }))
                  }
                >
                  <span className="ff-archive-year">{group.year}</span>
                  <span className="ff-archive-dot-col">
                    <span className="ff-archive-dot" />
                  </span>
                  <span className="ff-archive-count">
                    {group.count} 篇
                    <span className={`ff-archive-arrow${closed ? ' is-collapsed' : ''}`}>
                      <FfIcon name="chevronDown" size={16} />
                    </span>
                  </span>
                </button>
                <div className="ff-archive-body" hidden={closed}>
                  {group.posts.map((post) => (
                    <Link
                      key={post.slug}
                      className="ff-archive-row"
                      to={`/posts/${encodeURIComponent(post.slug)}`}
                      aria-label={post.title}
                    >
                      <span className="ff-archive-date">
                        {formatMonthDay(post.published_at)}
                      </span>
                      <span className="ff-archive-line">
                        <span />
                      </span>
                      <span className="ff-archive-title">
                        {post.category && (
                          <span className="ff-archive-category">{post.category.name}</span>
                        )}
                        <span>{post.title}</span>
                      </span>
                      <span className="ff-archive-tags">
                        {post.tags.map((tag) => `#${tag.name}`).join(' ')}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
          {!groups.length && <p className="ff-search-hint">还没有可归档的文章。</p>}
        </section>
      )}
    </>
  );
}
