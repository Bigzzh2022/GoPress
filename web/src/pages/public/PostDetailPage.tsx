import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { fetchPosts, fetchRelated } from '../../lib/api';
import { fetchPost } from '../../lib/api';
import { getErrorMessage } from '../../lib/errors';
import { useDocumentTitle } from '../../app/hooks';
import { CommentSection } from '../../components/CommentSection';
import { MarkdownContent } from '../../components/MarkdownContent';
import { FfIcon } from '../../components/firefly/Icon';
import { usePageHero } from '../../components/firefly/PageHeroContext';
import { FfError, FfLoading } from '../../components/firefly/States';
import { MobileToc, FireflyToc } from '../../components/firefly/Toc';
import { SmartImage } from '../../components/firefly/SmartImage';
import { ImmersiveReadingOverlay } from '../../components/firefly/ImmersiveReading';
import { useSiteConfig } from '../../config/site-context';
import { formatDate, postReadingMinutes, postWordCount } from '../../utils/firefly';
import { formatInTimezone } from '../../utils/time';
import { extractHeadings } from '../../utils/markdown';
import { useMediaQuery } from '../../hooks/useMediaQuery';

const unlockStorageKey = (slug: string) => `firefly-post-unlock:${slug}`;

function readCachedPassword(slug: string): string {
  try { return window.sessionStorage.getItem(unlockStorageKey(slug)) || ''; } catch { return ''; }
}

function writeCachedPassword(slug: string, password: string) {
  try {
    if (password) window.sessionStorage.setItem(unlockStorageKey(slug), password);
    else window.sessionStorage.removeItem(unlockStorageKey(slug));
  } catch { /* 隐私模式禁用存储时仅内存态生效 */ }
}

export default function PostDetailPage() {
  const { slug = '' } = useParams();
  const { setHero, setToc } = usePageHero();
  const { theme, profile, settings, pageModules } = useSiteConfig();
  const queryClient = useQueryClient();
  const [progress, setProgress] = useState(0);
  const [shareNotice, setShareNotice] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [unlocking, setUnlocking] = useState(false);
  const [sponsorOpen, setSponsorOpen] = useState(false);
  const [immersiveOpen, setImmersiveOpen] = useState(false);
  const scrollBeforeImmersive = useRef(0);
  const defaultImmersiveOpened = useRef<string>('');

  // 首次请求自动携带 sessionStorage 中的密码（同一会话刷新无需重输；缓存过期或密码改过则回退为锁定态）。
  const postQuery = useQuery({
    queryKey: ['public', 'post', slug],
    queryFn: async () => {
      const cached = readCachedPassword(slug);
      if (cached) {
        try {
          return await fetchPost(slug, cached);
        } catch {
          writeCachedPassword(slug, '');
        }
      }
      return fetchPost(slug);
    },
    enabled: !!slug,
  });
  const post = postQuery.data;
  const isLocked = Boolean(post?.locked);

  const relatedQuery = useQuery({
    queryKey: ['public', 'related', slug],
    queryFn: () => fetchRelated(slug),
    enabled: !!slug && theme.related_posts && !isLocked,
  });
  const randomPoolQuery = useQuery({
    queryKey: ['public', 'posts', 'random-pool'],
    queryFn: () => fetchPosts({ page: 1, page_size: 20 }),
    enabled: theme.random_posts && !!post && !isLocked,
    staleTime: 5 * 60 * 1000,
  });

  useDocumentTitle(post?.title || '文章');

  const toc = useMemo(() => (isLocked ? [] : extractHeadings(post?.content_md || '')), [post?.content_md, isLocked]);
  const words = post ? post.word_count ?? postWordCount(post) : 0;
  const minutes = post ? post.reading_minutes ?? postReadingMinutes(post) : 0;

  useEffect(() => {
    setToc(toc);
    return () => setToc([]);
  }, [toc, setToc]);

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
        updated: post.updated_at,
        words,
        minutes,
        image: post.cover_image === 'api' ? '' : post.cover_image,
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

  const openImmersive = useCallback(() => {
    scrollBeforeImmersive.current = window.scrollY;
    setImmersiveOpen(true);
  }, []);

  const closeImmersive = useCallback(() => {
    setImmersiveOpen(false);
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: scrollBeforeImmersive.current, behavior: 'instant' });
    });
  }, []);

  // 桌面端 defaultOn 自动进入沉浸阅读（每次进入该文章仅自动触发一次）。
  useEffect(() => {
    if (!post || isLocked || !slug) return;
    if (!theme.immersive_reading.enable || !theme.immersive_reading.defaultOn) return;
    if (defaultImmersiveOpened.current === slug) return;
    if (window.innerWidth < 1024) return;
    defaultImmersiveOpened.current = slug;
    openImmersive();
  }, [post, isLocked, slug, theme.immersive_reading.enable, theme.immersive_reading.defaultOn, openImmersive]);

  const isDesktop = useMediaQuery('(min-width: 1024px)');

  const submitPassword = async (event: FormEvent) => {
    event.preventDefault();
    if (!passwordInput || unlocking) return;
    setUnlocking(true);
    setPasswordError('');
    try {
      const unlocked = await fetchPost(slug, passwordInput);
      if (unlocked.locked) {
        setPasswordError('密码不正确，请重新输入');
      } else {
        writeCachedPassword(slug, passwordInput);
        queryClient.setQueryData(['public', 'post', slug], unlocked);
        setPasswordInput('');
      }
    } catch (err) {
      writeCachedPassword(slug, '');
      setPasswordError(getErrorMessage(err, '密码不正确，请重新输入'));
    } finally {
      setUnlocking(false);
    }
  };

  if (postQuery.isLoading) return <FfLoading cards={2} />;
  if (postQuery.isError || !post) {
    return (
      <FfError message={getErrorMessage(postQuery.error, '文章不存在或已下线。')} onRetry={() => postQuery.refetch()} />
    );
  }

  const date = post.published_at || post.created_at;
  const newer = post.prev;
  const older = post.next;
  const author = post.author_text || profile?.name || settings?.site_name || 'GoPress';
  const licenseName = post.license_name || theme.license.name;
  const licenseUrl = post.license_url || theme.license.url;
  const providerAllowsComments = settings ? settings.comments.provider !== 'none' : true;
  const globalCommentsOn = settings ? settings.comments.enabled : theme.comments_enabled;
  const commentsSwitchOn = post.comment_override === false
    ? false
    : post.comment_override === true ? true : globalCommentsOn;
  const showComments = !isLocked && commentsSwitchOn && providerAllowsComments;

  const updatedTime = new Date(post.updated_at || date).getTime();
  const daysSinceUpdated = Number.isFinite(updatedTime) ? (Date.now() - updatedTime) / 86_400_000 : 0;
  const showLastModified = !isLocked && theme.show_last_modified && daysSinceUpdated > theme.outdated_threshold;

  const randomPosts = (() => {
    if (!theme.random_posts || isLocked) return [];
    const pool = (randomPoolQuery.data?.items || []).filter((p) => p.slug !== post.slug);
    let seed = 0;
    for (let i = 0; i < post.slug.length; i += 1) seed = (seed * 31 + post.slug.charCodeAt(i)) >>> 0;
    const arr = [...pool];
    for (let i = arr.length - 1; i > 0; i -= 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const j = seed % (i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr.slice(0, 4);
  })();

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

  const enabledSponsorMethods = pageModules.sponsor.methods.filter((m) => m.enabled);
  const showSponsorButton = !isLocked && theme.features.sponsor !== false && pageModules.sponsor.showButtonInPost;

  const headerContent = (
    <>
      <h1 className="ff-post-detail-title">{post.title}</h1>
      <div className="ff-post-counts">
        <span><FfIcon name="calendar" size={15} /><time dateTime={date}>{formatDate(date, 'YYYY 年 M 月 D 日')}</time></span>
        <span><FfIcon name="edit" size={15} />{words} 字</span>
        <span><FfIcon name="clock" size={15} />{minutes} 分钟阅读</span>
      </div>
      <div className="ff-post-meta">
        {post.category && (
          <span>
            <FfIcon name="folder" size={13} />
            <Link to={`/posts?category=${encodeURIComponent(post.category.name)}`}>{post.category.name}</Link>
          </span>
        )}
        {post.series && theme.features.series !== false && (
          <span><FfIcon name="layers" size={13} /> <Link to="/series">{post.series}</Link></span>
        )}
      </div>
    </>
  );

  const coverVisible = theme.cover_image.enableInPost && (!!post.cover_image || post.cover_image === 'api');
  const overlayCover = coverVisible && theme.cover_image.enableInPostOverlay;

  return (
    <>
      <div className="ff-post-shell">
        <div className="ff-post-main">
          {!isLocked && theme.features.toc && <MobileToc items={toc} />}
          <article className="ff-card ff-post-card-detail">
            <div className="ff-reading-progress" style={{ width: `${progress}%` }} aria-hidden="true" />

            {overlayCover ? (
              <div className="ff-post-cover-hero">
                <SmartImage
                  src={post.cover_image}
                  alt=""
                  loading="eager"
                  className="ff-post-cover-hero-img"
                  fallbackNode={null}
                />
                <div className="ff-post-cover-hero-shade" />
                <div className="ff-post-cover-hero-body">{headerContent}</div>
              </div>
            ) : (
              headerContent
            )}

            <div className="ff-dashed-divider" />

            {post.tags?.length > 0 && !isLocked && (
              <div className="ff-widget-tags" style={{ marginBottom: '0.9rem' }}>
                {post.tags.map((tag) => (
                  <Link key={tag.id} className="ff-tag" to={`/posts?tag=${encodeURIComponent(tag.name)}`}>
                    #{tag.name}
                  </Link>
                ))}
              </div>
            )}

            {coverVisible && !overlayCover && (
              <div className="ff-post-cover-wrap">
                <SmartImage src={post.cover_image} alt="" className="ff-post-cover" loading="eager" fallbackNode={null} />
              </div>
            )}

            {isLocked ? (
              <section className="ff-lock-card" aria-label="文章加密保护">
                <div className="ff-lock-icon"><FfIcon name="lock" size={32} /></div>
                <h2>本文已加密保护</h2>
                <p className="ff-lock-desc">文章正文、版权与评论区仅在输入正确密码后显示。</p>
                <form className="ff-lock-form" onSubmit={submitPassword}>
                  {post.password_hint && <p className="ff-lock-hint">密码提示：{post.password_hint}</p>}
                  <div className="ff-lock-input-row">
                    <input
                      type="password"
                      className="ff-search-input"
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="请输入文章密码"
                      aria-label="文章密码"
                      autoComplete="current-password"
                    />
                    <button type="submit" className="ff-btn-regular ff-btn-primary" disabled={unlocking || !passwordInput}>
                      {unlocking ? '验证中…' : '解锁阅读'}
                    </button>
                  </div>
                  {passwordError && <p className="ff-lock-error" role="alert">{passwordError}</p>}
                </form>
              </section>
            ) : (
              <>
                {post.series && !!post.series_posts?.length && theme.features.series !== false && (
                  <details className="ff-series-box" open>
                    <summary>所属系列：{post.series}（共 {post.series_posts.length} 篇）</summary>
                    <ol className="ff-series-list">
                      {post.series_posts.map((item, idx) => {
                        const currentItem = item.slug === post.slug;
                        return (
                          <li key={item.slug} className={currentItem ? 'is-current' : ''}>
                            {currentItem ? (
                              <strong>本文 · {item.title}</strong>
                            ) : (
                              <Link to={`/posts/${encodeURIComponent(item.slug)}`}>{item.title}</Link>
                            )}
                            {item.seriesOrder != null && <small>（序号 {item.seriesOrder}）</small>}
                            {idx === 0 && null}
                          </li>
                        );
                      })}
                    </ol>
                  </details>
                )}

                {theme.license.enable && (
                  <section className="ff-license ff-license-top" aria-label="版权信息">
                    <strong>版权声明：</strong>
                    本文由 <strong>{author}</strong> 创作，采用
                    {licenseUrl ? (
                      <a href={licenseUrl} target="_blank" rel="noreferrer noopener">{' '}{licenseName}{' '}</a>
                    ) : (
                      <strong>{' '}{licenseName}{' '}</strong>
                    )}
                    许可协议授权。转载请注明出处。
                    {post.source_link && (
                      <div className="ff-source-link">文章来源：<a href={post.source_link} target="_blank" rel="noreferrer noopener">{post.source_link}</a></div>
                    )}
                  </section>
                )}

                <MarkdownContent content={post.content_md} className="ff-markdown" />

                {showLastModified && (
                  <div className="ff-last-modified-card">
                    <FfIcon name="clock" size={15} />
                    <span>本文上次编辑于 {formatInTimezone(post.updated_at || date, theme.timezone, 'datetime')}（{theme.timezone}）</span>
                  </div>
                )}

                {theme.share && (
                  <div className="ff-post-share">
                    <button type="button" className="ff-btn-regular" onClick={share}>
                      <FfIcon name="share" size={15} />分享本文
                    </button>
                    {shareNotice && <span role="status">{shareNotice}</span>}
                  </div>
                )}

                {showSponsorButton && (
                  <div className="ff-post-sponsor">
                    <button type="button" className="ff-btn-regular ff-sponsor-trigger" onClick={() => setSponsorOpen((v) => !v)}>
                      <FfIcon name="heart" size={15} />打赏支持
                    </button>
                    {sponsorOpen && (
                      <div className="ff-sponsor-inline" role="region" aria-label="打赏方式">
                        {pageModules.sponsor.usage && <p className="ff-sponsor-usage">{pageModules.sponsor.usage}</p>}
                        {enabledSponsorMethods.length === 0 ? (
                          <p className="ff-toc-empty">暂未配置打赏方式，欢迎前往打赏页了解详情。</p>
                        ) : (
                          <div className="ff-sponsor-methods">
                            {enabledSponsorMethods.map((m) => (
                              <div className="ff-sponsor-method-card" key={m.name}>
                                <strong><FfIcon name={m.icon || 'heart'} size={15} /> {m.name}</strong>
                                {m.description && <p>{m.description}</p>}
                                {m.qrCode && <img src={m.qrCode} alt={`${m.name}收款码`} loading="lazy" className="ff-sponsor-qr" />}
                                {m.link && <a className="ff-btn-regular is-small" href={m.link} target="_blank" rel="noreferrer noopener">前往打赏</a>}
                              </div>
                            ))}
                          </div>
                        )}
                        <Link to="/sponsor" className="ff-sponsor-more">查看打赏页面 →</Link>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </article>

          {theme.post_navigation && (newer || older) && (
            <nav className="ff-post-nav" aria-label="上一篇与下一篇">
              {newer ? (
                <Link to={`/posts/${encodeURIComponent(newer.slug)}`}><small>上一篇</small><span>{newer.title}</span></Link>
              ) : <span />}
              {older ? (
                <Link className="is-next" to={`/posts/${encodeURIComponent(older.slug)}`}><small>下一篇</small><span>{older.title}</span></Link>
              ) : <span />}
            </nav>
          )}

          {!isLocked && theme.related_posts && !!relatedQuery.data?.length && (
            <section className="ff-card ff-related" aria-label="相关文章">
              <div className="ff-related-head"><h2>相关文章</h2><Link to="/posts">全部文章</Link></div>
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

          {!!randomPosts.length && (
            <section className="ff-card ff-related" aria-label="随机文章">
              <div className="ff-related-head"><h2>随机文章</h2><FfIcon name="sparkles" size={16} /></div>
              <div className="ff-related-list">
                {randomPosts.map((item) => (
                  <Link key={item.id} className="ff-related-item" to={`/posts/${encodeURIComponent(item.slug)}`}>
                    <span>{item.title}</span>
                    <small>{formatDate(item.published_at || item.created_at)}</small>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {showComments && (
            <section className="ff-card ff-comments-card" aria-label="评论区">
              <CommentSection slug={slug} forceEnabled={post.comment_override === true ? true : undefined} />
            </section>
          )}
        </div>

        {!isLocked && theme.features.toc && <FireflyToc items={toc} />}
      </div>

      {theme.immersive_reading.enable && !isLocked && isDesktop && (
        <button type="button" className="ff-immersive-trigger" title="进入沉浸阅读" onClick={openImmersive}>
          <FfIcon name="book" size={16} />
          <span>沉浸阅读</span>
        </button>
      )}

      <ImmersiveReadingOverlay
        open={immersiveOpen}
        title={post.title}
        content={post.content_md}
        metaLine={`${author} · ${formatDate(date, 'YYYY-MM-DD')} · ${words} 字`}
        toc={toc}
        onClose={closeImmersive}
      />
    </>
  );
}
