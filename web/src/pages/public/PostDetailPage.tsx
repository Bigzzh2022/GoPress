import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { blogApi } from '../../api/blog';
import { getErrorMessage } from '../../api/client';
import { useDocumentTitle } from '../../app/hooks';
import { CommentSection } from '../../components/CommentSection';
import { MarkdownContent } from '../../components/MarkdownContent';
import { FfIcon } from '../../components/firefly/Icon';
import { usePageHero } from '../../components/firefly/PageHeroContext';
import { FfError, FfLoading } from '../../components/firefly/States';
import { MobileToc, FireflyToc } from '../../components/firefly/Toc';
import { useSiteConfig } from '../../config/site-context';
import { formatDate, postReadingMinutes, postWordCount } from '../../utils/firefly';
import { extractHeadings } from '../../utils/markdown';

export default function PostDetailPage() {
  const { slug = '' } = useParams();
  const { setHero } = usePageHero();
  const { theme, profile } = useSiteConfig();
  const [progress, setProgress] = useState(0);
  const [shareNotice, setShareNotice] = useState('');

  const postQuery = useQuery({
    queryKey: ['public', 'post', slug],
    queryFn: () => blogApi.post(slug),
    enabled: !!slug,
  });
  const relatedQuery = useQuery({
    queryKey: ['public', 'related', slug],
    queryFn: () => blogApi.related(slug),
    enabled: !!slug,
  });
  const post = postQuery.data;
  useDocumentTitle(post?.title || '文章');

  const toc = useMemo(() => extractHeadings(post?.content_md || ''), [post?.content_md]);
  const words = post ? post.word_count ?? postWordCount(post) : 0;
  const minutes = post ? post.reading_minutes ?? postReadingMinutes(post) : 0;

  useEffect(() => {
    if (!post) {
      setHero(null);
      return;
    }
    setHero({
      variant: 'post',
      meta: {
        title: post.title,
        description: post.excerpt,
        published: post.published_at || post.created_at,
        words,
        minutes,
        image: post.cover_image,
      },
    });
    return () => setHero(null);
  }, [post, words, minutes, setHero]);

  useEffect(() => {
    const update = () => {
      const distance = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(distance > 0 ? Math.min(100, (window.scrollY / distance) * 100) : 0);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [post]);

  if (postQuery.isLoading) return <FfLoading cards={2} />;
  if (postQuery.isError || !post) {
    return (
      <FfError
        message={getErrorMessage(postQuery.error, '文章不存在或已下线。')}
        onRetry={() => postQuery.refetch()}
      />
    );
  }

  const date = post.published_at || post.created_at;
  const newer = post.prev;
  const older = post.next;
  const author = profile?.name || 'GoPress';
  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: post.title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareNotice('链接已复制');
    } catch {
      setShareNotice('复制失败，请手动复制地址栏链接');
    }
    window.setTimeout(() => setShareNotice(''), 2400);
  };

  return (
    <>
      <div className="ff-post-shell">
        <div className="ff-post-main">
          <MobileToc items={toc} />
          <article className="ff-card ff-post-card-detail">
            <div
              className="ff-reading-progress"
              style={{ width: `${progress}%` }}
              aria-hidden="true"
            />
            <h1 className="ff-post-detail-title">{post.title}</h1>

            <div className="ff-post-counts">
              <span>
                <FfIcon name="calendar" size={15} />
                <time dateTime={date}>{formatDate(date, 'YYYY 年 M 月 D 日')}</time>
              </span>
              <span>
                <FfIcon name="edit" size={15} />
                {words} 字
              </span>
              <span>
                <FfIcon name="clock" size={15} />
                {minutes} 分钟阅读
              </span>
            </div>

            <div className="ff-post-meta">
              {post.category && (
                <span>
                  <FfIcon name="folder" size={13} />
                  <Link to={`/posts?category=${encodeURIComponent(post.category.slug)}`}>
                    {post.category.name}
                  </Link>
                </span>
              )}
              {post.tags?.map((tag) => (
                <Link
                  key={tag.id}
                  className="ff-tag is-soft"
                  to={`/posts?tag=${encodeURIComponent(tag.slug)}`}
                >
                  #{tag.name}
                </Link>
              ))}
            </div>

            <div className="ff-dashed-divider" />

            {post.cover_image && (
              <img className="ff-post-cover" src={post.cover_image} alt="" loading="lazy" />
            )}

            <MarkdownContent content={post.content_md} className="ff-markdown" />

            <section className="ff-license" aria-label="版权信息">
              <strong>版权声明：</strong>
              本文由 <strong>{author}</strong> 创作，采用
              <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noreferrer noopener">
                {' '}CC BY-NC-SA 4.0{' '}
              </a>
              许可协议授权。转载请注明出处。
            </section>

            {theme.share && (
              <div className="ff-post-share">
                <button type="button" className="ff-btn-regular" onClick={share}>
                  <FfIcon name="share" size={15} />
                  分享本文
                </button>
                {shareNotice && <span role="status">{shareNotice}</span>}
              </div>
            )}
          </article>

          {theme.post_navigation && (newer || older) && (
            <nav className="ff-post-nav" aria-label="上一篇与下一篇">
              {newer ? (
                <Link to={`/posts/${encodeURIComponent(newer.slug)}`}>
                  <small>上一篇</small>
                  <span>{newer.title}</span>
                </Link>
              ) : <span />}
              {older ? (
                <Link className="is-next" to={`/posts/${encodeURIComponent(older.slug)}`}>
                  <small>下一篇</small>
                  <span>{older.title}</span>
                </Link>
              ) : <span />}
            </nav>
          )}

          {theme.related_posts && !!relatedQuery.data?.length && (
            <section className="ff-card ff-related" aria-label="相关文章">
              <div className="ff-related-head">
                <h2>相关文章</h2>
                <Link to="/posts">全部文章</Link>
              </div>
              <div className="ff-related-list">
                {relatedQuery.data.slice(0, 4).map((item) => (
                  <Link key={item.id} className="ff-related-item" to={`/posts/${encodeURIComponent(item.slug)}`}>
                    <span>{item.title}</span>
                    <small>{formatDate(item.published_at || item.created_at)}</small>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {theme.comments_enabled && (
            <section className="ff-card ff-comments-card" aria-label="评论区">
              <CommentSection slug={slug} />
            </section>
          )}
        </div>

        <FireflyToc items={toc} />
      </div>
    </>
  );
}
