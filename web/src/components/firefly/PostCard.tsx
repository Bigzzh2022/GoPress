import { Link } from 'react-router-dom';
import type { PostSummary } from '../../types';
import { useSiteConfig } from '../../config/site-context';
import { CoverArt } from '../CoverArt';
import { formatDate, postReadingMinutes, postWordCount } from '../../utils/firefly';
import { FfIcon } from './Icon';
import { SmartImage } from './SmartImage';

export function FireflyPostCard({ post }: { post: PostSummary }) {
  const { theme } = useSiteConfig();
  const layout = theme.post_list;
  const date = post.published_at || post.created_at;
  const allTags = post.tags || [];
  const tags = layout.show_tags
    ? (layout.tag_count > 0 ? allTags.slice(0, layout.tag_count) : allTags)
    : [];
  const hiddenTags = layout.show_tags ? Math.max(0, allTags.length - tags.length) : 0;
  const words = post.word_count ?? postWordCount(post);
  const minutes = post.reading_minutes ?? postReadingMinutes(post);
  const showCover = layout.show_cover;
  const hasCover = showCover && (!!post.cover_image || false);
  const isCoverLeft = layout.cover_position === 'left';
  const tagsAtBottom = layout.tags_position === 'bottom';
  const showMeta = layout.show_published || layout.show_category || layout.show_reading_time || layout.meta_show_words || (!tagsAtBottom && layout.show_tags && !!tags.length);

  const tagLink = (tag: { id: number; name: string }) => (
    <Link key={tag.id} className="ff-tag" to={`/posts?tag=${encodeURIComponent(tag.name)}`} onClick={(e) => e.stopPropagation()}>
      #{tag.name}
    </Link>
  );

  const coverNode = showCover ? (
    hasCover || post.cover_image === 'api' ? (
      <Link
        className={`ff-post-card-cover${layout.cover_full_width ? ' is-full-bleed' : ''}`}
        to={`/posts/${encodeURIComponent(post.slug)}`}
        aria-label={`${post.title}封面`}
        tabIndex={-1}
      >
        <SmartImage
          src={post.cover_image}
          alt=""
          fallbackNode={<CoverArt seed={post.id} label={post.category?.name || 'FIREFLY'} />}
        />
      </Link>
    ) : (
      <div className="ff-post-card-cover" aria-hidden="true">
        <CoverArt seed={post.id} label={post.category?.name || 'FIREFLY'} />
      </div>
    )
  ) : null;

  return (
    <article
      className={[
        'ff-post-card',
        showCover ? 'has-cover' : '',
        isCoverLeft ? 'cover-left' : 'cover-right',
      ].filter(Boolean).join(' ')}
    >
      <div className="ff-post-card-body">
        <Link className="ff-post-card-title" to={`/posts/${encodeURIComponent(post.slug)}`}>
          {post.password_protected && <FfIcon name="lock" size={14} className="ff-post-lock-icon" />}
          {post.title}
        </Link>

        {showMeta && (
          <div className="ff-post-meta">
            {layout.show_published && (
              <span>
                {layout.show_stats_icons && <FfIcon name="calendar" size={13} />}
                <time dateTime={date}>{formatDate(date)}</time>
              </span>
            )}
            {layout.show_category && post.category && (
              <span>
                {layout.show_stats_icons && <FfIcon name="folder" size={13} />}
                <Link to={`/posts?category=${encodeURIComponent(post.category.name)}`}>{post.category.name}</Link>
              </span>
            )}
            {layout.meta_show_words && (
              <span>
                {layout.show_stats_icons && <FfIcon name="edit" size={13} />}
                {words} 字
              </span>
            )}
            {layout.show_reading_time && (
              <span>
                {layout.show_stats_icons && <FfIcon name="clock" size={13} />}
                {minutes} 分钟
              </span>
            )}
          </div>
        )}

        {!tagsAtBottom && !!tags.length && (
          <div className="ff-post-tags-meta">
            {tags.map(tagLink)}
            {hiddenTags > 0 && <span className="ff-tag is-soft" title={allTags.slice(tags.length).map((t) => t.name).join('、')}>+{hiddenTags}</span>}
          </div>
        )}

        <p
          className="ff-post-desc"
          style={layout.description_lines > 0 ? { WebkitLineClamp: layout.description_lines } : { WebkitLineClamp: 'unset' }}
        >
          {post.excerpt || '这篇文章还没有摘要，点击标题继续阅读。'}
        </p>

        {tagsAtBottom && !!tags.length && (
          <div className={`ff-post-bottom is-${layout.tags_bottom_style}`}>
            {tags.map(tagLink)}
            {hiddenTags > 0 && (
              <span className="ff-tag is-soft" title={allTags.slice(tags.length).map((t) => t.name).join('、')}>+{hiddenTags}</span>
            )}
          </div>
        )}

        {!tagsAtBottom && layout.show_stats && (layout.show_words || layout.show_reading_time || layout.stats_show_published) && (
          <div className="ff-post-stats">
            {layout.stats_show_published && (
              <span>
                {layout.show_stats_icons && <FfIcon name="calendar" size={13} />}
                {formatDate(date)}
              </span>
            )}
            {layout.show_words && (
              <span>
                {layout.show_stats_icons && <FfIcon name="edit" size={13} />}
                {words} 字
              </span>
            )}
            {layout.show_reading_time && (
              <span>
                {layout.show_stats_icons && <FfIcon name="clock" size={13} />}
                {minutes} 分钟阅读
              </span>
            )}
          </div>
        )}
      </div>
      {coverNode}
    </article>
  );
}
