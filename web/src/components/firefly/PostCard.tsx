import { Link } from 'react-router-dom';
import type { PostSummary } from '../../types';
import { siteConfig } from '../../config/firefly';
import { CoverArt } from '../CoverArt';
import { formatDate, postReadingMinutes, postWordCount } from '../../utils/firefly';
import { FfIcon } from './Icon';

export function FireflyPostCard({ post }: { post: PostSummary }) {
  const date = post.published_at || post.created_at;
  const tags = post.tags?.slice(0, siteConfig.postListLayout.meta.tagCount || 3) || [];
  const hiddenTags = (post.tags?.length || 0) - tags.length;
  const words = postWordCount(post);
  const minutes = postReadingMinutes(post);
  const hasCover = !!post.cover_image;

  return (
    <article className="ff-post-card has-cover">
      <div className="ff-post-card-body">
        <Link className="ff-post-card-title" to={`/posts/${encodeURIComponent(post.slug)}`}>
          {post.title}
        </Link>

        <div className="ff-post-meta">
          <span>
            <FfIcon name="calendar" size={13} />
            <time dateTime={date}>{formatDate(date)}</time>
          </span>
          {post.category && (
            <span>
              <FfIcon name="folder" size={13} />
              <Link to={`/posts?category=${encodeURIComponent(post.category.slug)}`}>
                {post.category.name}
              </Link>
            </span>
          )}
          <span>
            <FfIcon name="clock" size={13} />
            {minutes} 分钟
          </span>
        </div>

        <p className="ff-post-desc">{post.excerpt || '这篇文章还没有摘要，点击标题继续阅读。'}</p>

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

        <div className="ff-post-stats">
          <span>
            <FfIcon name="edit" size={13} />
            {words} 字
          </span>
          <span>
            <FfIcon name="clock" size={13} />
            {minutes} 分钟阅读
          </span>
        </div>
      </div>

      {hasCover ? (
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
      )}
    </article>
  );
}
