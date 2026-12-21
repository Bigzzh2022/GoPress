import { FfIcon } from './Icon';

export function FfLoading({ cards = 3 }: { cards?: number }) {
  return (
    <div className="ff-skeleton-list" aria-label="内容加载中" aria-busy="true">
      {Array.from({ length: cards }, (_, index) => (
        <div className="ff-skeleton-card" key={index}>
          <div className="ff-skeleton ff-skeleton-cover" />
          <div className="ff-skeleton-body">
            <div className="ff-skeleton ff-skeleton-line is-short" />
            <div className="ff-skeleton ff-skeleton-line is-title" />
            <div className="ff-skeleton ff-skeleton-line" />
            <div className="ff-skeleton ff-skeleton-line is-medium" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function FfError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="ff-feedback" role="alert">
      <FfIcon name="info" size={32} />
      <h2>内容暂时无法抵达</h2>
      <p>{message}</p>
      {onRetry && (
        <button type="button" className="ff-btn-regular" onClick={onRetry}>
          重新加载
        </button>
      )}
    </div>
  );
}

export function FfEmpty({
  title = '这里还没有文章',
  description = '换个关键词或筛选条件，也许会有新的发现。',
  action,
}: {
  title?: string;
  description?: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="ff-feedback">
      <FfIcon name="archive" size={34} />
      <h2>{title}</h2>
      <p>{description}</p>
      {action && (
        <button type="button" className="ff-btn-regular" onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  );
}
