import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchAlbums } from '../../lib/api';
import { getErrorMessage } from '../../lib/errors';
import { useDocumentTitle } from '../../app/hooks';
import { FfEmpty, FfError, FfLoading } from '../../components/firefly/States';
import { FfIcon } from '../../components/firefly/Icon';
import { useSiteConfig } from '../../config/site-context';
import { shouldNoReferrer } from '../../utils/images';

export default function GalleryPage() {
  const { pageModules, theme } = useSiteConfig();
  const cfg = pageModules.gallery;
  useDocumentTitle(cfg.title.trim() || '相册');
  const [tag, setTag] = useState('');

  const query = useQuery({ queryKey: ['public', 'albums'], queryFn: fetchAlbums });
  const albums = query.data || [];
  const tags = useMemo(() => {
    const s = new Set<string>();
    albums.forEach((a) => a.tags.forEach((t) => s.add(t)));
    return [...s];
  }, [albums]);
  const visible = tag ? albums.filter((a) => a.tags.includes(tag)) : albums;

  return (
    <>
      <header className="ff-card ff-page-card-head">
        <h1>{cfg.title.trim() || '相册'}</h1>
        <p>{cfg.description.trim() || `共 ${albums.length} 个相册，记录旅途与光影`}</p>
      </header>

      {tags.length > 0 && (
        <div className="ff-filter-pills" role="group" aria-label="按标签筛选相册">
          <button type="button" className={`ff-filter-pill${tag === '' ? ' is-active' : ''}`} onClick={() => setTag('')}>全部</button>
          {tags.map((t) => (
            <button type="button" key={t} className={`ff-filter-pill${tag === t ? ' is-active' : ''}`} onClick={() => setTag(t)}>{t}</button>
          ))}
        </div>
      )}

      {query.isLoading && <FfLoading cards={4} />}
      {query.isError && <FfError message={getErrorMessage(query.error)} onRetry={() => query.refetch()} />}
      {query.data && !visible.length && <FfEmpty title="暂无相册" description="管理员可在控制端「页面内容 → 相册」中创建相册并添加照片。" />}

      <div className="ff-albums-grid">
        {visible.map((a) => (
          <Link key={a.id} className="ff-card ff-album-card" to={`/gallery/${encodeURIComponent(a.id)}`}>
            <div className="ff-album-cover">
              {a.cover ? (
                <img
                  src={a.cover} alt={a.name} loading="lazy"
                  referrerPolicy={shouldNoReferrer(a.cover, theme.no_referrer_domains) ? 'no-referrer' : undefined}
                />
              ) : (
                <div className="ff-album-cover-placeholder"><FfIcon name="image" size={34} /></div>
              )}
              <span className="ff-album-count">{a.photoCount} 张</span>
              {a.passwordProtected && <span className="ff-album-lock"><FfIcon name="lock" size={14} /></span>}
            </div>
            <div className="ff-album-body">
              <h2>{a.name}</h2>
              {a.description && <p>{a.description}</p>}
              <div className="ff-album-meta">
                {a.location && <span><FfIcon name="pin" size={13} /> {a.location}</span>}
                {a.date && <span>{a.date}</span>}
              </div>
              {!!a.tags.length && <div className="ff-friend-tags">{a.tags.map((t) => <span key={t}>{t}</span>)}</div>}
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
