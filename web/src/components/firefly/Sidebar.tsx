import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { blogApi } from '../../api/blog';
import { useSiteConfig } from '../../config/site-context';
import type { ThemeWidget, ThemeWidgetType } from '../../types';
import { daysSince } from '../../utils/firefly';
import { FfIcon, type IconName } from './Icon';

const widgetTitles: Record<ThemeWidgetType, string> = {
  profile: '关于我',
  announcement: '公告',
  categories: '分类',
  tags: '标签',
  stats: '站点统计',
  site_info: '站点信息',
};

const widgetIcons: Record<ThemeWidgetType, IconName> = {
  profile: 'user',
  announcement: 'info',
  categories: 'folder',
  tags: 'tag',
  stats: 'article',
  site_info: 'list',
};

function announcementStorageKey(title: string, content: string) {
  const input = `${title}\u0000${content}`;
  let hash = 2166136261;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `firefly-announcement-closed-${(hash >>> 0).toString(36)}`;
}

function Widget({
  type,
  title,
  showTitle = true,
  action,
  children,
}: {
  type: ThemeWidgetType;
  title?: string;
  showTitle?: boolean;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="ff-card ff-widget" aria-label={title || widgetTitles[type]}>
      {showTitle && (
        <div className="ff-widget-head">
          <FfIcon name={widgetIcons[type]} size={16} />
          <span>{title || widgetTitles[type]}</span>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

function ProfileWidget() {
  const { profile, theme, contactEmail } = useSiteConfig();
  const name = profile?.name || 'GoPress';
  const bio = profile?.bio || '';
  const avatar = profile?.avatar || '/firefly/avatar.avif';

  return (
    <Widget type="profile" showTitle={false}>
      <Link to="/about" className="ff-profile-avatar" aria-label="前往关于页面">
        <img src={avatar} alt={`${name} 的头像`} loading="lazy" />
      </Link>
      <div className="ff-profile-name">{name}</div>
      <div className="ff-profile-accent" />
      {bio && <p className="ff-profile-bio">{bio}</p>}
      <div className="ff-profile-links">
        {theme.social_links.map((link) => {
          const href = link.icon === 'mail' && contactEmail && (!link.url || link.url === 'mailto:')
            ? `mailto:${contactEmail}`
            : link.url;
          return (
            <a
              key={link.name}
              className="ff-profile-link"
              href={href}
              target={href.startsWith('http') ? '_blank' : undefined}
              rel={href.startsWith('http') ? 'noreferrer noopener' : undefined}
              aria-label={link.name}
              title={link.name}
            >
              <FfIcon name={link.icon as IconName} size={18} />
              {link.show_name && <span>{link.name}</span>}
            </a>
          );
        })}
      </div>
    </Widget>
  );
}

function AnnouncementWidget() {
  const { theme } = useSiteConfig();
  const announcement = theme.announcement;
  const storageKey = announcementStorageKey(announcement.title || '', announcement.content);
  const [closedKey, setClosedKey] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem(storageKey) === '1' ? storageKey : null;
    } catch {
      return null;
    }
  });
  const closed = closedKey === storageKey;
  if (!announcement.enable || !announcement.content.trim() || closed) return null;
  const close = () => {
    setClosedKey(storageKey);
    try {
      window.localStorage.setItem(storageKey, '1');
    } catch {
      // 隐私模式下写入失败时仅关闭当前会话。
    }
  };

  return (
    <Widget type="announcement" title={announcement.title || undefined} showTitle={!!announcement.title}>
      <p className="ff-announcement-text">{announcement.content}</p>
      <div className="ff-announcement-actions">
        <div>
          {announcement.link_enabled && announcement.link_url && (
            announcement.external ? (
              <a className="ff-btn-regular" href={announcement.link_url} target="_blank" rel="noreferrer noopener">
                {announcement.link_text || '了解更多'}
              </a>
            ) : (
              <Link className="ff-btn-regular" to={announcement.link_url}>
                {announcement.link_text || '了解更多'}
              </Link>
            )
          )}
        </div>
        {announcement.closable && (
          <button
            type="button"
            className="ff-announcement-close"
            aria-label="关闭公告"
            onClick={close}
          >
            <FfIcon name="close" size={15} />
          </button>
        )}
      </div>
    </Widget>
  );
}

function Collapsible({
  threshold,
  children,
}: {
  threshold?: number;
  children: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  if (!threshold) return <>{children}</>;
  return (
    <>
      <div className={`ff-widget-collapse${expanded ? '' : ' is-collapsed'}`}>{children}</div>
      <button
        type="button"
        className="ff-widget-more"
        onClick={() => setExpanded((value) => !value)}
        aria-expanded={expanded}
      >
        {expanded ? '收起' : '展开'}
      </button>
    </>
  );
}

function CategoriesWidget({ widget }: { widget: ThemeWidget }) {
  const categoriesQuery = useQuery({
    queryKey: ['public', 'categories'],
    queryFn: blogApi.categories,
  });
  const categories = categoriesQuery.data || [];
  const threshold = widget.collapse_threshold;

  return (
    <Widget
      type="categories"
      action={<Link to="/categories">全部</Link>}
    >
      <Collapsible threshold={threshold && categories.length > threshold ? threshold : undefined}>
        <div className="ff-widget-list">
          {categories.map((category) => (
            <Link
              key={category.id}
              className="ff-widget-item"
              to={`/posts?category=${encodeURIComponent(category.slug)}`}
            >
              <span>{category.name}</span>
              <span className="ff-widget-badge">{category.post_count}</span>
            </Link>
          ))}
          {!categories.length && <p className="ff-toc-empty">暂无分类</p>}
        </div>
      </Collapsible>
    </Widget>
  );
}

function TagsWidget({ widget }: { widget: ThemeWidget }) {
  const tagsQuery = useQuery({ queryKey: ['public', 'tags'], queryFn: blogApi.tags });
  const tags = tagsQuery.data || [];
  const threshold = widget.collapse_threshold;

  return (
    <Widget type="tags" action={<Link to="/tags">全部</Link>}>
      <Collapsible threshold={threshold && tags.length > threshold ? threshold : undefined}>
        <div className="ff-widget-tags">
          {tags.map((tag) => (
            <Link
              key={tag.id}
              className="ff-tag is-soft"
              to={`/posts?tag=${encodeURIComponent(tag.slug)}`}
            >
              #{tag.name}
            </Link>
          ))}
          {!tags.length && <p className="ff-toc-empty">暂无标签</p>}
        </div>
      </Collapsible>
    </Widget>
  );
}

function StatsWidget() {
  const { theme } = useSiteConfig();
  const postsQuery = useQuery({
    queryKey: ['public', 'posts', 'count'],
    queryFn: () => blogApi.posts({ page: 1, page_size: 1 }),
  });
  const categoriesQuery = useQuery({ queryKey: ['public', 'categories'], queryFn: blogApi.categories });
  const tagsQuery = useQuery({ queryKey: ['public', 'tags'], queryFn: blogApi.tags });

  const items = useMemo(
    () => [
      { label: '文章', value: postsQuery.data?.total ?? 0 },
      { label: '分类', value: categoriesQuery.data?.length ?? 0 },
      { label: '标签', value: tagsQuery.data?.length ?? 0 },
      { label: '运行天数', value: daysSince(theme.site_start_date) },
    ],
    [postsQuery.data?.total, categoriesQuery.data?.length, tagsQuery.data?.length, theme.site_start_date],
  );

  return (
    <Widget type="stats">
      <div className="ff-stats-grid">
        {items.map((item) => (
          <div className="ff-stat" key={item.label}>
            <strong>{item.value}</strong>
            <span>{item.label}</span>
          </div>
        ))}
      </div>
    </Widget>
  );
}

function SiteInfoWidget() {
  const { theme } = useSiteConfig();
  return (
    <Widget type="site_info">
      <div className="ff-siteinfo">
        <div><span>主题</span><span>Firefly 6.17.0</span></div>
        <div><span>前端</span><span>React 19 · Vite</span></div>
        <div><span>后端</span><span>Go · Gin · MySQL</span></div>
        <div><span>配色</span><span>Hue {theme.theme_hue}</span></div>
      </div>
    </Widget>
  );
}

function WidgetRenderer({ widget, isPostPage }: { widget: ThemeWidget; isPostPage: boolean }) {
  if (!widget.enable) return null;
  if (isPostPage && widget.hide_on_post_page) return null;
  switch (widget.type) {
    case 'profile':
      return <ProfileWidget />;
    case 'announcement':
      return <AnnouncementWidget />;
    case 'categories':
      return <CategoriesWidget widget={widget} />;
    case 'tags':
      return <TagsWidget widget={widget} />;
    case 'stats':
      return <StatsWidget />;
    case 'site_info':
      return <SiteInfoWidget />;
    default:
      return null;
  }
}

export function SidebarColumn({
  side,
  isPostPage,
}: {
  side: 'left' | 'right' | 'mobile';
  isPostPage: boolean;
}) {
  const { theme } = useSiteConfig();
  const components =
    side === 'left'
      ? theme.sidebar.left
      : side === 'right'
        ? theme.sidebar.right
        : theme.sidebar.mobile;

  return (
    <>
      {components.filter((widget) => widget.enable).map((widget, index) => (
        <WidgetRenderer
          key={`${side}-${widget.type}-${index}`}
          widget={widget}
          isPostPage={isPostPage}
        />
      ))}
    </>
  );
}
