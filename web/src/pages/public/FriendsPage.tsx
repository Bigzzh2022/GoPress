import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchFriends } from '../../lib/api';
import { getErrorMessage } from '../../lib/errors';
import { useDocumentTitle } from '../../app/hooks';
import { FfEmpty, FfError, FfLoading } from '../../components/firefly/States';
import { FfIcon } from '../../components/firefly/Icon';
import { MarkdownContent } from '../../components/MarkdownContent';
import { CommentSection } from '../../components/CommentSection';
import { useSiteConfig } from '../../config/site-context';
import { shouldNoReferrer } from '../../utils/images';

export default function FriendsPage() {
  const { pageModules, settings, theme } = useSiteConfig();
  const cfg = pageModules.friends;
  useDocumentTitle(cfg.title.trim() || '友链');
  const [tag, setTag] = useState('');

  const query = useQuery({ queryKey: ['public', 'friends'], queryFn: () => fetchFriends() });
  const all = query.data || [];
  const tags = useMemo(() => {
    const set = new Set<string>();
    all.forEach((f) => f.tags.forEach((t) => set.add(t)));
    return [...set];
  }, [all]);
  const visible = tag ? all.filter((f) => f.tags.includes(tag)) : all;
  const showComments = cfg.showComment && Boolean(settings?.comments.enabled) && settings?.comments.provider !== 'none';

  return (
    <>
      <header className="ff-card ff-page-card-head">
        <h1>{cfg.title.trim() || '友链'}</h1>
        <p>{cfg.description.trim() || '分享彼此的热爱，连接有趣的灵魂'}</p>
      </header>

      {tags.length > 0 && (
        <div className="ff-filter-pills" role="group" aria-label="按标签筛选友链">
          <button type="button" className={`ff-filter-pill${tag === '' ? ' is-active' : ''}`} onClick={() => setTag('')}>全部</button>
          {tags.map((t) => (
            <button type="button" key={t} className={`ff-filter-pill${tag === t ? ' is-active' : ''}`} onClick={() => setTag(t)}>{t}</button>
          ))}
        </div>
      )}

      {query.isLoading && <FfLoading cards={4} />}
      {query.isError && <FfError message={getErrorMessage(query.error)} onRetry={() => query.refetch()} />}
      {query.data && !visible.length && <FfEmpty title="暂无友链" description={tag ? '该标签下暂无友链' : '还没有添加友情链接'} />}

      <div className="ff-friends-grid">
        {visible.map((f) => (
          <a
            key={f.id}
            className="ff-card ff-friend-card"
            href={f.url}
            target="_blank"
            rel="noreferrer noopener"
          >
            <div className="ff-friend-avatar">
              <span>{f.name.slice(0, 1).toUpperCase()}</span>
              {f.avatar && (
                <img
                  src={f.avatar} alt="" loading="lazy"
                  referrerPolicy={shouldNoReferrer(f.avatar, theme.no_referrer_domains) ? 'no-referrer' : undefined}
                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                />
              )}
            </div>
            <div className="ff-friend-info">
              <strong>{f.name} <FfIcon name="external" size={12} /></strong>
              <p>{f.description || '暂无简介'}</p>
              {!!f.tags.length && (
                <div className="ff-friend-tags">{f.tags.map((t) => <span key={t}>{t}</span>)}</div>
              )}
            </div>
          </a>
        ))}
      </div>

      {cfg.showCustomContent && cfg.customContent.trim() && (
        <section className="ff-card ff-friends-custom" aria-label="友链自定义说明">
          <MarkdownContent content={cfg.customContent} className="ff-markdown" />
        </section>
      )}

      {showComments && (
        <section className="ff-card ff-comments-card" aria-label="友链评论区">
          <CommentSection pagePath="/friends" />
        </section>
      )}
    </>
  );
}
