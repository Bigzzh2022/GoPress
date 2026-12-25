import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { fetchPosts } from '../../lib/api';
import { getErrorMessage } from '../../lib/errors';
import { useDocumentTitle } from '../../app/hooks';
import { FireflyPostCard } from '../../components/firefly/PostCard';
import { FfPagination } from '../../components/firefly/Pagination';
import { FfEmpty, FfError, FfLoading } from '../../components/firefly/States';
import { useSiteConfig } from '../../config/site-context';
import { useMediaQuery } from '../../hooks/useMediaQuery';

export default function HomePage() {
  useDocumentTitle('');
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get('page')) || 1);
  const { theme } = useSiteConfig();
  const isMobile = useMediaQuery('(max-width: 767px)');
  const pageSize = theme.posts_per_page;
  const listMode = isMobile ? (theme.post_list.mobile_mode || theme.post_list.mode) : theme.post_list.mode;
  const grid = listMode === 'grid';
  const masonry = grid && theme.post_list.masonry;

  const postsQuery = useQuery({
    queryKey: ['public', 'posts', { page, page_size: pageSize }],
    queryFn: () => fetchPosts({ page, page_size: pageSize }),
  });

  const changePage = (next: number) => {
    setSearchParams(next > 1 ? { page: String(next) } : {});
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      {postsQuery.isLoading && <FfLoading cards={4} />}
      {postsQuery.isError && (
        <FfError message={getErrorMessage(postsQuery.error)} onRetry={() => postsQuery.refetch()} />
      )}
      {postsQuery.data && !postsQuery.data.items.length && (
        <FfEmpty
          title="第一篇文章正在酝酿"
          description="还没有已发布的文章，稍后再来看看吧。"
        />
      )}
      {!!postsQuery.data?.items.length && (
        <>
          <div className={`ff-post-list${grid ? ' is-grid' : ''}${masonry ? ' is-masonry' : ''}`}>
            {postsQuery.data.items.map((post) => (
              <FireflyPostCard key={post.id} post={post} />
            ))}
          </div>
          <FfPagination
            page={page}
            totalPages={postsQuery.data.total_pages}
            onChange={changePage}
          />
        </>
      )}
    </>
  );
}
