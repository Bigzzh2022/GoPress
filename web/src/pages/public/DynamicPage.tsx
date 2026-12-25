import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import DOMPurify from 'dompurify';
import { fetchDynamicSource } from '../../utils/dynamics-source';
import { getErrorMessage } from '../../lib/errors';
import { useDocumentTitle } from '../../app/hooks';
import { FfEmpty, FfError, FfLoading } from '../../components/firefly/States';
import { FfIcon } from '../../components/firefly/Icon';
import { FfPagination } from '../../components/firefly/Pagination';
import { Lightbox } from '../../components/Lightbox';
import { MarkdownContent } from '../../components/MarkdownContent';
import { CommentSection } from '../../components/CommentSection';
import { useSiteConfig } from '../../config/site-context';
import { formatInTimezone, timezoneOffsetLabel } from '../../utils/time';

export default function DynamicPage() {
  const { pageModules, theme, profile } = useSiteConfig();
  const cfg = pageModules.dynamic;
  useDocumentTitle(cfg.title.trim() || '动态');
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const [lightbox, setLightbox] = useState<{ images: { src: string; alt?: string }[]; index: number } | null>(null);
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});

  const query = useQuery({
    queryKey: ['public', 'dynamics', { page, size: cfg.itemsPerPage, apiUrl: cfg.apiUrl, memos: cfg.memos }],
    queryFn: () => fetchDynamicSource(cfg, page, cfg.itemsPerPage),
  });

  const changePage = (next: number) => {
    setSearchParams(next > 1 ? { page: String(next) } : {});
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const profileUrl = cfg.profileUrl || '/about';
  const isInternalProfile = profileUrl.startsWith('/') && !profileUrl.startsWith('//');
  const data = query.data;
  const title = cfg.title.trim() || '动态';

  return (
    <>
      <header className="ff-card ff-page-card-head">
        <h1>{title}</h1>
        <p>{cfg.description.trim() || '日常碎片、想法与瞬间记录'}</p>
      </header>

      {query.isLoading && <FfLoading cards={3} />}
      {query.isError && (
        <FfError
          message={`动态加载失败：${getErrorMessage(query.error)}${cfg.memos.enable ? '（Memos 数据源请确认实例地址与跨域访问配置正确）' : ''}`}
          onRetry={() => query.refetch()}
        />
      )}
      {data && !data.items.length && (
        <FfEmpty title="还没有动态" description="管理员可在控制端「页面内容 → 动态」中发布第一条动态。" />
      )}

      <div className="ff-dynamic-list">
        {data?.items.map((d) => {
          const imgs = d.images || [];
          return (
            <article key={d.id} id={d.id} className="ff-card ff-dynamic-card">
              <div className="ff-dynamic-head">
                {isInternalProfile ? (
                  <Link to={profileUrl} className="ff-dynamic-author">
                    <img src={profile?.avatar || '/firefly/avatar.avif'} alt="" className="ff-dynamic-avatar" loading="lazy" />
                    <span>{profile?.name || '博主'}</span>
                  </Link>
                ) : (
                  <a href={profileUrl} target="_blank" rel="noreferrer noopener" className="ff-dynamic-author">
                    <img src={profile?.avatar || '/firefly/avatar.avif'} alt="" className="ff-dynamic-avatar" loading="lazy" />
                    <span>{profile?.name || '博主'}</span>
                  </a>
                )}
                <div className="ff-dynamic-meta">
                  <time dateTime={d.published}>
                    {formatInTimezone(d.published, theme.timezone, 'datetime')}
                    <small className="ff-tz-badge">（{timezoneOffsetLabel(d.published, theme.timezone)}）</small>
                  </time>
                  {d.location && <span className="ff-dynamic-loc"><FfIcon name="pin" size={13} /> {d.location}</span>}
                  {d.pinned && <span className="ff-dynamic-pin">置顶</span>}
                </div>
              </div>

              {d.content_md ? (
                <MarkdownContent content={d.content_md} className="ff-markdown ff-dynamic-body" />
              ) : (
                <div
                  className="ff-dynamic-body ff-markdown"
                  dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(d.html || '', { FORBID_TAGS: ['form', 'style'] }) }}
                />
              )}

              {!!imgs.length && (
                <div className={`ff-dynamic-images is-n${Math.min(imgs.length, 4)}`}>
                  {imgs.map((img, idx) => (
                    <button
                      type="button" key={`${img.src}-${idx}`}
                      className="ff-dynamic-img-btn"
                      onClick={() => setLightbox({ images: imgs.map((i) => ({ src: i.src, alt: i.alt })), index: idx })}
                      aria-label={img.alt || `查看图片 ${idx + 1}`}
                    >
                      <img src={img.src} alt={img.alt || ''} loading="lazy" referrerPolicy="no-referrer" />
                    </button>
                  ))}
                </div>
              )}

              {cfg.showComment && (
                <div className="ff-dynamic-actions">
                  <button
                    type="button"
                    className="ff-btn-regular is-small"
                    aria-expanded={Boolean(openComments[d.id])}
                    onClick={() => setOpenComments((prev) => ({ ...prev, [d.id]: !prev[d.id] }))}
                  >
                    <FfIcon name="message" size={14} /> 评论
                  </button>
                </div>
              )}
              {cfg.showComment && openComments[d.id] && (
                <div className="ff-dynamic-comments">
                  <CommentSection pagePath={`/dynamics/${d.id}`} />
                </div>
              )}
            </article>
          );
        })}
      </div>

      {data && <FfPagination page={data.page} totalPages={data.totalPages} onChange={changePage} />}

      {lightbox && (
        <Lightbox
          images={lightbox.images}
          index={lightbox.index}
          onClose={() => setLightbox(null)}
          onNavigate={(next) => setLightbox((prev) => (prev ? { ...prev, index: next } : null))}
        />
      )}
    </>
  );
}
