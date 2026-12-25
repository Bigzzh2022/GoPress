import { useState } from 'react';
import { useSiteConfig } from '../../config/site-context';
import { useDocumentTitle } from '../../app/hooks';
import { FfIcon } from '../../components/firefly/Icon';
import { Lightbox } from '../../components/Lightbox';
import { CommentSection } from '../../components/CommentSection';

export default function SponsorPage() {
  const { pageModules, settings } = useSiteConfig();
  const cfg = pageModules.sponsor;
  useDocumentTitle(cfg.title.trim() || '打赏');
  const [qrPreview, setQrPreview] = useState<string | null>(null);

  const methods = cfg.methods.filter((m) => m.enabled);
  const showComments = cfg.showComment && Boolean(settings?.comments.enabled) && settings?.comments.provider !== 'none';

  return (
    <>
      <header className="ff-card ff-page-card-head">
        <h1>{cfg.title.trim() || '打赏支持'}</h1>
        <p>{cfg.description.trim() || '如果这里的内容对你有所帮助，欢迎请作者喝杯咖啡'}</p>
      </header>

      {cfg.usage.trim() && (
        <section className="ff-card ff-sponsor-usage-card" aria-label="打赏用途说明">
          <h2>打赏用途</h2>
          <p>{cfg.usage}</p>
        </section>
      )}

      <div className="ff-sponsor-methods-page">
        {methods.map((m) => (
          <div className="ff-card ff-sponsor-method-item" key={m.name}>
            <div className="ff-sponsor-method-title">
              <FfIcon name={m.icon || 'heart'} size={20} />
              <h3>{m.name}</h3>
            </div>
            {m.description && <p>{m.description}</p>}
            {m.qrCode && (
              <button type="button" className="ff-sponsor-qr-btn" onClick={() => setQrPreview(m.qrCode)} aria-label={`放大查看${m.name}收款码`}>
                <img src={m.qrCode} alt={`${m.name}收款码`} className="ff-sponsor-qr" loading="lazy" referrerPolicy={undefined} />
              </button>
            )}
            {m.link && (
              <a className="ff-btn-regular ff-btn-primary" href={m.link} target="_blank" rel="noreferrer noopener">
                前往{m.name}打赏 <FfIcon name="external" size={13} />
              </a>
            )}
          </div>
        ))}
        {!methods.length && <div className="ff-card ff-empty-state-box">暂未开启任何打赏方式。</div>}
      </div>

      {cfg.showSponsorsList && cfg.sponsors.length > 0 && (
        <section className="ff-card ff-sponsors-list-card" aria-label="打赏者名单">
          <h2>感谢以下朋友的支持</h2>
          <div className="ff-sponsors-grid">
            {cfg.sponsors.map((s, i) => (
              <div className="ff-sponsor-person" key={`${s.name}-${i}`}>
                <div className="ff-friend-avatar is-small">
                  <span>{s.name.slice(0, 1)}</span>
                  {s.avatar && <img src={s.avatar} alt="" loading="lazy" onError={(e) => { e.currentTarget.style.display = 'none'; }} />}
                </div>
                <div>
                  <strong>{s.name}</strong>
                  <div className="ff-sponsor-amount">{s.amount}</div>
                  {s.date && <small>{s.date}</small>}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {showComments && (
        <section className="ff-card ff-comments-card" aria-label="打赏页评论区">
          <CommentSection pagePath="/sponsor" />
        </section>
      )}

      {qrPreview && (
        <Lightbox images={[{ src: qrPreview, alt: '收款码大图' }]} index={0} onClose={() => setQrPreview(null)} />
      )}
    </>
  );
}
