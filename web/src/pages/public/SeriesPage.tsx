import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { fetchSeries } from '../../lib/api';
import { getErrorMessage } from '../../lib/errors';
import { useDocumentTitle } from '../../app/hooks';
import { FfError, FfLoading } from '../../components/firefly/States';
import { FfIcon } from '../../components/firefly/Icon';
import { formatDate } from '../../utils/firefly';

export default function SeriesPage() {
  useDocumentTitle('文章系列');
  const query = useQuery({ queryKey: ['public', 'series'], queryFn: fetchSeries });
  const groups = query.data || [];

  return (
    <>
      <header className="ff-card ff-page-card-head">
        <h1>文章系列</h1>
        <p>共 {groups.length} 个系列，按系列内序号连贯阅读</p>
      </header>
      {query.isLoading && <FfLoading cards={3} />}
      {query.isError && <FfError message={getErrorMessage(query.error)} onRetry={() => query.refetch()} />}
      {!query.isLoading && !groups.length && !query.isError && (
        <div className="ff-card ff-empty-state-box">
          <p>还没有文章系列。在文章的 frontmatter 或后台编辑器中填写「系列名称」即可自动归组。</p>
        </div>
      )}
      <div className="ff-series-grid">
        {groups.map((g) => (
          <section key={g.name} className="ff-card ff-series-card">
            {g.cover && <div className="ff-series-cover"><img src={g.cover} alt="" loading="lazy" referrerPolicy={undefined} /></div>}
            <div className="ff-series-card-head">
              <div>
                <h2><FfIcon name="layers" size={18} /> {g.name}</h2>
                <p>{g.count} 篇文章{g.latest ? ` · 最近更新 ${formatDate(g.latest)}` : ''}</p>
              </div>
            </div>
            <ol className="ff-series-chapters">
              {g.posts.map((p, idx) => (
                <li key={p.slug}>
                  <Link to={`/posts/${encodeURIComponent(p.slug)}`}>
                    <span className="ff-series-idx">{p.series_order != null ? p.series_order : idx + 1}</span>
                    <span className="ff-series-title">{p.title}</span>
                    <small>{formatDate(p.published, 'YYYY-MM-DD')}</small>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </>
  );
}
