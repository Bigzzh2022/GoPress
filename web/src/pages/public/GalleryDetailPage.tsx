import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchAlbumPhotos, fetchAlbums } from '../../lib/api';
import { getErrorMessage } from '../../lib/errors';
import { useDocumentTitle } from '../../app/hooks';
import { FfError, FfLoading } from '../../components/firefly/States';
import { FfIcon } from '../../components/firefly/Icon';
import { Lightbox } from '../../components/Lightbox';
import { useSiteConfig } from '../../config/site-context';
import { shouldNoReferrer } from '../../utils/images';

export default function GalleryDetailPage() {
  const { id = '' } = useParams();
  const { pageModules, theme } = useSiteConfig();
  const [passwordInput, setPasswordInput] = useState('');
  const [activePassword, setActivePassword] = useState<string | undefined>(undefined);
  const [submittedAttempt, setSubmittedAttempt] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const albumsQuery = useQuery({ queryKey: ['public', 'albums'], queryFn: fetchAlbums });
  const album = albumsQuery.data?.find((a) => a.id === id);
  useDocumentTitle(album?.name || '相册详情');

  const needPassword = Boolean(album?.passwordProtected) && !activePassword;
  const photosQuery = useQuery({
    queryKey: ['public', 'album-photos', id, activePassword ?? ''],
    queryFn: () => fetchAlbumPhotos(id, activePassword),
    enabled: !!album && !needPassword,
    retry: false,
  });
  const photos = photosQuery.data || [];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!passwordInput.trim()) return;
    setActivePassword(passwordInput.trim());
    setSubmittedAttempt(true);
  };

  if (albumsQuery.isLoading) return <FfLoading cards={3} />;
  if (albumsQuery.isError || (!album && !albumsQuery.isLoading)) {
    return (
      <>
        <FfError message={albumsQuery.isError ? getErrorMessage(albumsQuery.error) : '相册不存在或已被删除'} onRetry={() => albumsQuery.refetch()} />
        <div className="ff-page-back-row"><Link to="/gallery" className="ff-btn-regular">返回相册列表</Link></div>
      </>
    );
  }

  const columnWidth = pageModules.gallery.columnWidth || 240;

  return (
    <>
      <header className="ff-card ff-page-card-head">
        <div className="ff-album-detail-head">
          <div>
            <Link to="/gallery" className="ff-back-link">← 返回相册</Link>
            <h1>{album?.name}</h1>
            <p>
              {album?.description || ''}
              {album?.location && ` · ${album.location}`}
              {album?.date && ` · ${album.date}`}
            </p>
          </div>
        </div>
      </header>

      {needPassword && (
        <section className="ff-card ff-lock-card" aria-label="加密相册">
          <div className="ff-lock-icon"><FfIcon name="lock" size={32} /></div>
          <h2>该相册已设置密码保护</h2>
          {album?.passwordHint && <p className="ff-lock-hint">密码提示：{album.passwordHint}</p>}
          <form className="ff-lock-form" onSubmit={submit}>
            <div className="ff-lock-input-row">
              <input
                type="password" className="ff-search-input" value={passwordInput}
                onChange={(e) => { setPasswordInput(e.target.value); setSubmittedAttempt(false); }}
                placeholder="请输入相册密码" aria-label="相册密码"
              />
              <button type="submit" className="ff-btn-regular ff-btn-primary">查看照片</button>
            </div>
            {submittedAttempt && <p className="ff-lock-desc">正在验证密码…</p>}
          </form>
        </section>
      )}

      {!needPassword && photosQuery.isLoading && <FfLoading cards={4} />}
      {!needPassword && photosQuery.isError && (
        album?.passwordProtected && activePassword ? (
          <section className="ff-card ff-lock-card">
            <p className="ff-lock-error" role="alert">相册密码不正确，请重新输入。</p>
            <button type="button" className="ff-btn-regular" onClick={() => setActivePassword(undefined)}>重新输入密码</button>
          </section>
        ) : (
          <FfError message={getErrorMessage(photosQuery.error)} onRetry={() => photosQuery.refetch()} />
        )
      )}

      {!needPassword && photosQuery.data && (
        <div className="ff-photo-masonry" style={{ columnWidth: `${columnWidth}px` }}>
          {photos.map((p, idx) => (
            <figure key={`${p.src}-${idx}`} className="ff-masonry-item">
              <button type="button" className="ff-masonry-btn" onClick={() => setLightboxIndex(idx)} aria-label={p.alt || `查看第 ${idx + 1} 张照片`}>
                <img
                  src={p.src} alt={p.alt || ''} loading="lazy"
                  referrerPolicy={shouldNoReferrer(p.src, theme.no_referrer_domains) ? 'no-referrer' : undefined}
                />
              </button>
            </figure>
          ))}
        </div>
      )}
      {!needPassword && photosQuery.data && !photos.length && (
        <div className="ff-card ff-empty-state-box">这个相册还没有照片。</div>
      )}

      {lightboxIndex !== null && photos.length > 0 && (
        <Lightbox
          images={photos.map((p) => ({ src: p.src, alt: p.alt }))}
          index={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onNavigate={(next) => setLightboxIndex(next)}
        />
      )}
    </>
  );
}
