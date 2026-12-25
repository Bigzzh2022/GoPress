import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchPosts } from '../../lib/api';
import { useDocumentTitle } from '../../app/hooks';
import { useSiteConfig } from '../../config/site-context';
import { FfIcon } from '../../components/firefly/Icon';
import { formatDate } from '../../utils/firefly';

export default function SubscribePage({ kind }: { kind: 'rss' | 'atom' }) {
  useDocumentTitle(kind === 'atom' ? 'Atom 订阅' : 'RSS 订阅');
  const { theme, siteName, description } = useSiteConfig();
  const [copied, setCopied] = useState(false);

  const base = (theme.site_url || window.location.origin).replace(/\/+$/, '');
  const feedUrl = `${base}${kind === 'atom' ? '/atom.xml' : '/rss.xml'}`;

  const postsQuery = useQuery({
    queryKey: ['public', 'posts', 'subscribe-preview'],
    queryFn: () => fetchPosts({ page: 1, page_size: 8 }),
  });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(feedUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <header className="ff-card ff-page-card-head">
        <h1>{kind === 'atom' ? 'Atom 订阅' : 'RSS 订阅'}</h1>
        <p>通过订阅阅读器第一时间获取 {siteName} 的最新文章</p>
      </header>

      <section className="ff-card ff-subscribe-card">
        <div className="ff-subscribe-icon"><FfIcon name={kind === 'atom' ? 'atom' : 'rss'} size={28} /></div>
        <div className="ff-subscribe-body">
          <h2>{siteName} · {kind === 'atom' ? 'Atom 1.0' : 'RSS 2.0'}</h2>
          <p>{description || '最新文章更新推送'}</p>
          <div className="ff-subscribe-url-row">
            <input className="ff-search-input" readOnly value={feedUrl} aria-label="订阅地址" onFocus={(e) => e.target.select()} />
            <button type="button" className="ff-btn-regular ff-btn-primary" onClick={copy}>
              {copied ? '已复制' : '复制链接'}
            </button>
            <a className="ff-btn-regular" href={feedUrl} target="_blank" rel="noreferrer noopener">打开源文件</a>
          </div>
          <p className="ff-subscribe-tip">
            条目内容模式：{theme.feed_content_mode === 'summary' ? '摘要模式（仅标题与摘要）' : '全文模式（加密文章仍仅输出标题与描述）'}。
            也可使用 <a href="/rss.xml" download>RSS XML</a> 或 <a href="/atom.xml" download>Atom XML</a>。
          </p>
        </div>
      </section>

      <section className="ff-card ff-subscribe-preview" aria-label="最新文章预览">
        <h2>最新文章预览</h2>
        <div className="ff-related-list">
          {(postsQuery.data?.items || []).map((post) => (
            <Link key={post.id} className="ff-related-item" to={`/posts/${encodeURIComponent(post.slug)}`}>
              <span>{post.title}</span>
              <small>{formatDate(post.published_at || post.created_at)}</small>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
