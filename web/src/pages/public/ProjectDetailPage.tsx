import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchProject } from '../../lib/api';
import { getErrorMessage } from '../../lib/errors';
import { useDocumentTitle } from '../../app/hooks';
import { FfError, FfLoading } from '../../components/firefly/States';
import { FfIcon } from '../../components/firefly/Icon';
import { MarkdownContent } from '../../components/MarkdownContent';
import { Lightbox } from '../../components/Lightbox';
import { useSiteConfig } from '../../config/site-context';
import { projectStatusMeta } from '../../utils/projects';
import { formatInTimezone } from '../../utils/time';

export default function ProjectDetailPage() {
  const { slug = '' } = useParams();
  const { theme } = useSiteConfig();
  const [coverZoom, setCoverZoom] = useState(false);

  const query = useQuery({ queryKey: ['public', 'project', slug], queryFn: () => fetchProject(slug), enabled: !!slug, retry: false });
  const p = query.data;
  useDocumentTitle(p?.title || '项目详情');

  if (query.isLoading) return <FfLoading cards={2} />;
  if (query.isError || !p) {
    return (
      <>
        <FfError message={getErrorMessage(query.error, '项目不存在或已下线')} onRetry={() => query.refetch()} />
        <div className="ff-page-back-row"><Link to="/projects" className="ff-btn-regular">返回项目列表</Link></div>
      </>
    );
  }

  const m = projectStatusMeta(p.status);

  return (
    <>
      <article className="ff-card ff-project-detail-card">
        <div className="ff-project-detail-head">
          <Link to="/projects" className="ff-back-link">← 返回项目列表</Link>
          <div className="ff-project-top" style={{ marginTop: 12 }}>
            <span className={`ff-status-badge tone-${m.tone}`}><FfIcon name={m.icon} size={13} /> {m.label}</span>
            <small>发布/更新于 {formatInTimezone(p.published, theme.timezone, 'date')}</small>
          </div>
          <h1>{p.title}</h1>
          {p.description && <p className="ff-project-detail-desc">{p.description}</p>}
          {!!p.tags.length && <div className="ff-col-tags">{p.tags.map((t) => <span key={t}>{t}</span>)}</div>}
          {!!p.links.length && (
            <div className="ff-project-links">
              {p.links.map((l, i) => (
                <a key={`${l.label}-${i}`} className="ff-btn-regular ff-btn-primary" href={l.value} target="_blank" rel="noreferrer noopener">
                  {l.icon && <FfIcon name={l.icon} size={15} />}
                  {l.label}
                  <FfIcon name="external" size={12} />
                </a>
              ))}
            </div>
          )}
        </div>

        {p.image && (
          <button type="button" className="ff-project-cover-btn" onClick={() => setCoverZoom(true)} aria-label="点击放大项目封面">
            <img src={p.image} alt={p.title} className="ff-project-detail-cover" loading="lazy" />
          </button>
        )}

        <div className="ff-dashed-divider" />
        <MarkdownContent content={p.content || ''} className="ff-markdown" />
      </article>

      {coverZoom && p.image && (
        <Lightbox images={[{ src: p.image, alt: p.title }]} index={0} onClose={() => setCoverZoom(false)} />
      )}
    </>
  );
}
