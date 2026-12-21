import { Link } from 'react-router-dom';
import type { PostSummary } from '../../types';
import { useSiteConfig } from '../../config/site-context';
import { CoverArt } from '../CoverArt';
import { formatDate, postReadingMinutes, postWordCount } from '../../utils/firefly';
import { FfIcon } from './Icon';

export function FireflyPostCard({ post }: { post: PostSummary }) {
  const { theme } = useSiteConfig();
  const layout = theme.post_list;
  const date = post.published_at || post.created_at;
  const tags = layout.show_tags ? (post.tags?.slice(0, layout.tag_count || 0) || []) : [];
  const hiddenTags = layout.show_tags
    ? Math.max(0, (post.tags?.length || 0) - tags.length)
    : 0;
  const words = post.word_count ?? postWordCount(post);
  const minutes = post.reading_minutes ?? postReadingMinutes(post);
  const showCover = layout.show_cover;
  const hasCover = showCover && !!post.cover_image;
  const showMeta = layout.show_published || layout.show_category || layout.show_reading_time;

  return (
    <article className={`ff-post-card${showCover ? ' has-cover' : ''}`}>
      <div className="ff-post-card-body">
        <Link className="ff-post-card-title" to={`/posts/${encodeURIComponent(post.slug)}`}>
          {post.title}
        </Link>

        {showMeta && (
          <div className="ff-post-meta">
            {layout.show_published && (
              <span>
                <FfIcon name="calendar" size={13} />
                <time dateTime={date}>{formatDate(date)}</time>
              </span>
            )}
            {layout.show_category && post.category && (
              <span>
                <FfIcon name="folder" size={13} />
                <Link to={`/posts?category=${encodeURIComponent(post.category.slug)}`}>
                  {post.category.name}
                </Link>
              </span>
            )}
            {layout.show_reading_time && (
              <span>
                <FfIcon name="clock" size={13} />
                {minutes} 分钟
              </span>
            )}
          </div>
        )}

        <p
          className="ff-post-desc"
          style={{ WebkitLineClamp: layout.description_lines }}
        >
          {post.excerpt || '这篇文章还没有摘要，点击标题继续阅读。'}
        </p>

        {!!tags.length && (
          <div className="ff-post-bottom">
            {tags.map((tag) => (
              <Link
                key={tag.id}
                className="ff-tag"
                to={`/posts?tag=${encodeURIComponent(tag.slug)}`}
              >
                #{tag.name}
              </Link>
            ))}
            {hiddenTags > 0 && <span className="ff-tag is-soft">+{hiddenTags}</span>}
          </div>
        )}

        {layout.show_stats && (
          <div className="ff-post-stats">
            {layout.show_words && (
              <span>
                <FfIcon name="edit" size={13} />
                {words} 字
              </span>
            )}
            {layout.show_reading_time && (
              <span>
                <FfIcon name="clock" size={13} />
                {minutes} 分钟阅读
              </span>
            )}
          </div>
        )}
      </div>

      {showCover && (
        hasCover ? (
          <Link
            className="ff-post-card-cover"
            to={`/posts/${encodeURIComponent(post.slug)}`}
            aria-label={post.title}
            tabIndex={-1}
          >
            <img src={post.cover_image} alt="" loading="lazy" />
          </Link>
        ) : (
          <div className="ff-post-card-cover" aria-hidden="true">
            <CoverArt seed={post.id} label={post.category?.name || 'FIREFLY'} />
          </div>
        )
      )}
    </article>
  );
}
