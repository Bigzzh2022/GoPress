import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { blogApi } from '../../api/blog';
import {
  announcementConfig,
  profileConfig,
  sidebarLayoutConfig,
  siteConfig,
  type WidgetConfig,
  type WidgetType,
} from '../../config/firefly';
import { daysSince } from '../../utils/firefly';
import { FfIcon, type IconName } from './Icon';

const widgetTitles: Record<WidgetType, string> = {
  profile: '关于我',
  announcement: '公告',
  categories: '分类',
  tags: '标签',
  stats: '站点统计',
  siteInfo: '站点信息',
};

const widgetIcons: Record<WidgetType, IconName> = {
  profile: 'user',
  announcement: 'info',
  categories: 'folder',
  tags: 'tag',
  stats: 'article',
  siteInfo: 'list',
};

function Widget({
  type,
  showTitle = true,
  action,
  children,
}: {
  type: WidgetType;
  showTitle?: boolean;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="ff-card ff-widget" aria-label={widgetTitles[type]}>
      {showTitle && (
        <div className="ff-widget-head">
          <FfIcon name={widgetIcons[type]} size={16} />
          <span>{widgetTitles[type]}</span>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

function ProfileWidget() {
  const profileQuery = useQuery({ queryKey: ['public', 'profile'], queryFn: blogApi.profile });
  const settingsQuery = useQuery({
    queryKey: ['public', 'settings'],
    queryFn: blogApi.settings,
    staleTime: 5 * 60 * 1000,
  });
  const profile = profileQuery.data;
  const name = profile?.name || profileConfig.name;
  const bio = profile?.bio || profileConfig.bio;
  const avatar = profile?.avatar || profileConfig.avatar;
  const email = settingsQuery.data?.contact_email;

  return (
    <Widget type="profile" showTitle={false}>
      <Link to="/about" className="ff-profile-avatar" aria-label="前往关于页面">
        <img src={avatar} alt={`${name} 的头像`} loading="lazy" />
      </Link>
      <div className="ff-profile-name">{name}</div>
      <div className="ff-profile-accent" />
      <p className="ff-profile-bio">{bio}</p>
      <div className="ff-profile-links">
        {profileConfig.links.map((link) => (
          <a
            key={link.name}
            className="ff-profile-link"
            href={link.icon === 'mail' && email ? `mailto:${email}` : link.url}
            target={link.url.startsWith('http') ? '_blank' : undefined}
            rel={link.url.startsWith('http') ? 'noreferrer noopener' : undefined}
            aria-label={link.name}
            title={link.name}
          >
            <FfIcon name={link.icon as IconName} size={18} />
            {link.showName && <span>{link.name}</span>}
          </a>
        ))}
      </div>
    </Widget>
  );
}

function AnnouncementWidget() {
  const [closed, setClosed] = useState(() => {
    try {
      return window.localStorage.getItem('firefly-announcement-closed') === '1';
    } catch {
      return false;
    }
  });
  if (closed) return null;
  const close = () => {
    setClosed(true);
    try {
      window.localStorage.setItem('firefly-announcement-closed', '1');
    } catch {
      // 隐私模式下写入失败时仅关闭当前会话。
    }
  };

  return (
    <Widget type="announcement" showTitle={!!announcementConfig.title}>
      <p className="ff-announcement-text">{announcementConfig.content}</p>
      <div className="ff-announcement-actions">
        <div>
          {announcementConfig.link.enable && (
            <Link className="ff-btn-regular" to={announcementConfig.link.url}>
              {announcementConfig.link.text}
            </Link>
          )}
        </div>
        {announcementConfig.closable && (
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

function CategoriesWidget({ widget }: { widget: WidgetConfig }) {
  const categoriesQuery = useQuery({
    queryKey: ['public', 'categories'],
    queryFn: blogApi.categories,
  });
  const categories = categoriesQuery.data || [];
  const threshold = widget.collapseThreshold;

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

function TagsWidget({ widget }: { widget: WidgetConfig }) {
  const tagsQuery = useQuery({ queryKey: ['public', 'tags'], queryFn: blogApi.tags });
  const tags = tagsQuery.data || [];
  const threshold = widget.collapseThreshold;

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
      { label: '运行天数', value: daysSince(siteConfig.siteStartDate) },
    ],
    [postsQuery.data?.total, categoriesQuery.data?.length, tagsQuery.data?.length],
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
  return (
    <Widget type="siteInfo">
      <div className="ff-siteinfo">
        <div><span>主题</span><span>Firefly 6.17.0</span></div>
        <div><span>前端</span><span>React 19 · Vite</span></div>
        <div><span>后端</span><span>Go · Gin · MySQL</span></div>
        <div><span>配色</span><span>Hue {siteConfig.themeColor.hue}</span></div>
      </div>
    </Widget>
  );
}

function WidgetRenderer({ widget, isPostPage }: { widget: WidgetConfig; isPostPage: boolean }) {
  if (!widget.enable) return null;
  if (isPostPage && widget.showOnPostPage === false) return null;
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
    case 'siteInfo':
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
  const config = sidebarLayoutConfig;
  const components =
    side === 'left'
      ? config.leftComponents
      : side === 'right'
        ? config.rightComponents
        : config.mobileBottomComponents;

  return (
    <>
      {components.map((widget, index) => (
        <WidgetRenderer
          key={`${side}-${widget.type}-${index}`}
          widget={widget}
          isPostPage={isPostPage}
        />
      ))}
    </>
  );
}
