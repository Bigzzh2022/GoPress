import { FfIcon } from './Icon';

interface PaginationProps {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}

export function FfPagination({ page, totalPages, onChange }: PaginationProps) {
  if (totalPages <= 1) return null;
  const pages = Array.from({ length: totalPages }, (_, index) => index + 1)
    .filter((item) => item === 1 || item === totalPages || Math.abs(item - page) <= 1);

  return (
    <nav className="ff-pagination" aria-label="文章分页">
      <button type="button" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="上一页">
        <FfIcon name="chevronLeft" size={17} />
      </button>
      {pages.map((item, index) => (
        <span key={item} style={{ display: 'contents' }}>
          {index > 0 && item - pages[index - 1] > 1 && <span className="ff-page-gap">…</span>}
          <button
            type="button"
            className={item === page ? 'is-active' : ''}
            onClick={() => onChange(item)}
            aria-current={item === page ? 'page' : undefined}
            aria-label={`第 ${item} 页`}
          >
            {item}
          </button>
        </span>
      ))}
      <button type="button" disabled={page >= totalPages} onClick={() => onChange(page + 1)} aria-label="下一页">
        <FfIcon name="chevronRight" size={17} />
      </button>
    </nav>
  );
}
