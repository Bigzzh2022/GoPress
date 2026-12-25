import { useQuery } from '@tanstack/react-query';
import DOMPurify from 'dompurify';
import { fetchGuestbook } from '../../lib/api';
import { getErrorMessage } from '../../lib/errors';
import { useDocumentTitle } from '../../app/hooks';
import { FfError, FfLoading } from '../../components/firefly/States';
import { MarkdownContent } from '../../components/MarkdownContent';
import { CommentSection } from '../../components/CommentSection';
import { useSiteConfig } from '../../config/site-context';

export default function GuestbookPage() {
  useDocumentTitle('留言板');
  const { settings } = useSiteConfig();
  const query = useQuery({ queryKey: ['public', 'guestbook'], queryFn: fetchGuestbook });
  const commentsOn = Boolean(settings?.comments.enabled) && settings?.comments.provider !== 'none';

  return (
    <>
      <header className="ff-card ff-page-card-head">
        <h1>留言板</h1>
        <p>欢迎留下你的想法、建议或问候</p>
      </header>
      <section className="ff-card ff-guestbook-intro">
        {query.isLoading && <FfLoading cards={1} />}
        {query.isError && <FfError message={getErrorMessage(query.error)} onRetry={() => query.refetch()} />}
        {query.data && (
          query.data.contentMd
            ? <MarkdownContent content={query.data.contentMd} className="ff-markdown" />
            : <div className="ff-markdown" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(query.data.html) }} />
        )}
      </section>
      {commentsOn ? (
        <section className="ff-card ff-comments-card" aria-label="留言板评论区">
          <CommentSection pagePath="/guestbook" forceEnabled />
        </section>
      ) : (
        <div className="ff-card ff-comments-hint-card">
          留言板评论区暂未开放：管理员可在「站点设置 → 功能配置 → 评论系统」中启用评论服务后开放留言。
        </div>
      )}
    </>
  );
}
