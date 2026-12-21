import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { blogApi } from '../../api/blog';
import { getErrorMessage } from '../../api/client';
import { useDocumentTitle } from '../../app/hooks';
import { FfIcon } from '../../components/firefly/Icon';
import { FfError, FfLoading } from '../../components/firefly/States';

export default function TagsPage() {
  useDocumentTitle('标签');
  const tagsQuery = useQuery({ queryKey: ['public', 'tags'], queryFn: blogApi.tags });
  const tags = tagsQuery.data || [];
  const topTags = useMemo(
    () => [...tags].sort((a, b) => b.post_count - a.post_count).slice(0, 10),
    [tags],
  );
  const topMax = topTags[0]?.post_count || 1;

  return (
    <>
      <header className="ff-card ff-page-card-head">
        <h1>标签</h1>
        <p>全部标签 · {tags.length} 个标签</p>
      </header>

      {tagsQuery.isLoading && <FfLoading cards={2} />}
      {tagsQuery.isError && (
        <FfError message={getErrorMessage(tagsQuery.error)} onRetry={() => tagsQuery.refetch()} />
      )}

      {!!tags.length && (
        <section className="ff-card ff-tag-cloud" aria-label="全部标签">
          {tags.map((tag) => (
            <Link
              key={tag.id}
              className="ff-tag is-soft"
              to={`/posts?tag=${encodeURIComponent(tag.slug)}`}
            >
              <span>{tag.name}</span>
              <span className="ff-tag-count">{tag.post_count}</span>
            </Link>
          ))}
        </section>
      )}

      {!!topTags.length && (
        <section className="ff-card ff-top-tags" aria-label="标签排行">
          <h2>Top 10</h2>
          {topTags.map((tag, index) => (
            <Link
              key={tag.id}
              className="ff-top-tag"
              to={`/posts?tag=${encodeURIComponent(tag.slug)}`}
            >
              <span className="ff-top-tag-rank">{index + 1}</span>
              <div className="ff-top-tag-body">
                <div className="ff-top-tag-line">
                  <span>#{tag.name}</span>
                  <span>{tag.post_count} 篇文章</span>
                </div>
                <div className="ff-top-tag-bar">
                  <div style={{ width: `${(tag.post_count / topMax) * 100}%` }} />
                </div>
              </div>
            </Link>
          ))}
        </section>
      )}

      {tagsQuery.data && !tags.length && (
        <div className="ff-feedback">
          <FfIcon name="tag" size={34} />
          <h2>还没有标签</h2>
          <p>在后台为文章添加标签后，这里会自动展示。</p>
        </div>
      )}
    </>
  );
}
