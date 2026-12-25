import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { fetchCategories, fetchPosts, fetchTags } from '../../lib/api';
import { fetchPostMetaRaw, fetchSiteStats } from '../../lib/api';
import { fetchDynamicSource } from '../../utils/dynamics-source';
import { useSiteConfig } from '../../config/site-context';
import type { SiteFeatures, ThemeWidget, ThemeWidgetType } from '../../types';
import { daysSince } from '../../utils/firefly';
import { shouldNoReferrer } from '../../utils/images';
import { formatInTimezone } from '../../utils/time';
import { resolveSocialHref } from '../../utils/firefly';
import { FfIcon } from './Icon';
import { usePageHero } from './PageHeroContext';
import { MusicPlayerCard } from '../music/MusicPlayer';

const widgetTitles: Record<ThemeWidgetType, string> = {
  profile: '关于我',
  announcement: '公告',
  categories: '分类',
  tags: '标签',
  stats: '站点统计',
  site_info: '站点信息',
  music: '音乐播放器',
  calendar: '日历',
  sidebar_toc: '文章目录',
  advertisement: '推荐',
  dynamic: '最新动态',
};

const widgetIcons: Record<ThemeWidgetType, string> = {
  profile: 'user',
  announcement: 'info',
  categories: 'folder',
  tags: 'tag',
  stats: 'article',
  site_info: 'list',
  music: 'music',
  calendar: 'calendar',
  sidebar_toc: 'list',
  advertisement: 'sparkles',
  dynamic: 'clock',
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

/**
 * 侧边栏组件在当前页型的可见性过滤与排序：
 * - position: "top" 的组件优先于 "sticky" 渲染；
 * - 文章页受 showOnPostPage（兼容旧 hideOnPostPage）控制，非文章页受 hideOnNonPostPage 控制；
 * - 音乐组件由 musicPlayer.showInSidebar 控制；动态组件跟随 features.dynamic 开关；
 * - sidebar_toc 仅文章详情页可用。
 */
export function visibleWidgetsForPage(
  widgets: ThemeWidget[],
  isPostPage: boolean,
  features?: SiteFeatures,
  musicShowInSidebar = true,
): ThemeWidget[] {
  const filtered = widgets.filter((w) => {
    if (w.type === 'music') {
      if (!musicShowInSidebar) return false;
      const showOnPost = w.show_on_post_page ?? !w.hide_on_post_page;
      if (isPostPage && !showOnPost) return false;
      if (!isPostPage && (w.hide_on_non_post_page ?? false)) return false;
      return true;
    }
    if (!w.enable) return false;
    if (w.type === 'sidebar_toc' && !isPostPage) return false;
    if (w.type === 'dynamic' && features && features.dynamic === false) return false;
    if (isPostPage) return (w.show_on_post_page ?? !w.hide_on_post_page) !== false;
    return !(w.hide_on_non_post_page ?? false);
  });
  return [...filtered].sort((a, b) => {
    const ra = (a.position ?? 'sticky') === 'top' ? 0 : 1;
    const rb = (b.position ?? 'sticky') === 'top' ? 0 : 1;
    return ra - rb;
  });
}

function Widget({
  type,
  title,
  showTitle = true,
  action,
  className = '',
  children,
}: {
  type: ThemeWidgetType;
  title?: string;
  showTitle?: boolean;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`ff-card ff-widget ${className}`.trim()} aria-label={title || widgetTitles[type]}>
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

function ProfileWidget({ showTitle }: { showTitle?: boolean }) {
  const { profile, theme, contactEmail } = useSiteConfig();
  const name = profile?.name || 'GoPress';
  const bio = profile?.bio || '';
  const avatar = profile?.avatar || '/firefly/avatar.avif';

  return (
    <Widget type="profile" showTitle={showTitle ?? false}>
      <Link to={theme.features.about !== false ? '/about' : '/'} className="ff-profile-avatar" aria-label={theme.features.about !== false ? '前往关于页面' : '返回首页'}>
        <img src={avatar} alt={`${name} 的头像`} loading="lazy" referrerPolicy={shouldNoReferrer(avatar, theme.no_referrer_domains) ? 'no-referrer' : undefined} />
      </Link>
      <div className="ff-profile-name">{name}</div>
      <div className="ff-profile-accent" />
      {bio && <p className="ff-profile-bio">{bio}</p>}
      <div className="ff-profile-links">
        {theme.social_links.map((link) => {
          const href = resolveSocialHref(link, contactEmail);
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
              <FfIcon name={link.icon} size={18} />
              {link.show_name && <span>{link.name}</span>}
            </a>
          );
        })}
      </div>
    </Widget>
  );
}

function AnnouncementWidget({ widget }: { widget: ThemeWidget }) {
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
    try { window.localStorage.setItem(storageKey, '1'); } catch { /* 隐私模式仅当前会话生效 */ }
  };
  const typeClass = announcement.type ? ` is-${announcement.type}` : '';

  return (
    <Widget
      type="announcement"
      title={announcement.title || undefined}
      showTitle={widget.show_title === false ? false : Boolean(announcement.title)}
      className={`ff-announcement-widget${typeClass}`}
      action={announcement.closable && widget.show_title !== false ? (
        <button type="button" className="ff-announcement-close" aria-label="关闭公告" onClick={close}>
          <FfIcon name="close" size={15} />
        </button>
      ) : undefined}
    >
      <div className={`ff-announcement-body${typeClass}`}>
        {(announcement.icon || announcement.type) && (
          <div className="ff-announcement-badge">
            <FfIcon name={announcement.icon || (announcement.type === 'warning' ? 'bell' : announcement.type === 'error' ? 'info' : 'info')} size={16} />
            {announcement.title && widget.show_title === false && <strong>{announcement.title}</strong>}
          </div>
        )}
        <p className="ff-announcement-text">{announcement.content}</p>
        <div className="ff-announcement-actions">
          {announcement.link_enabled && announcement.link_url && (
            announcement.external ? (
              <a className="ff-btn-regular" href={announcement.link_url} target="_blank" rel="noreferrer noopener">
                {announcement.link_text || '了解更多'}
              </a>
            ) : (
              <Link className="ff-btn-regular" to={announcement.link_url}>{announcement.link_text || '了解更多'}</Link>
            )
          )}
          {announcement.closable && widget.show_title === false && (
            <button type="button" className="ff-announcement-close" aria-label="关闭公告" onClick={close}>
              <FfIcon name="close" size={14} />
            </button>
          )}
        </div>
      </div>
    </Widget>
  );
}

function Collapsible({ threshold, children }: { threshold?: number; children: React.ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  if (!threshold || threshold <= 0) return <>{children}</>;
  return (
    <>
      <div className={`ff-widget-collapse${expanded ? '' : ' is-collapsed'}`}>{children}</div>
      <button type="button" className="ff-widget-more" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
        {expanded ? '收起' : '展开'}
      </button>
    </>
  );
}

function CategoriesWidget({ widget }: { widget: ThemeWidget }) {
  const { theme } = useSiteConfig();
  const categoriesQuery = useQuery({ queryKey: ['public', 'categories'], queryFn: fetchCategories });
  const categories = categoriesQuery.data || [];
  const threshold = widget.collapse_threshold;

  return (
    <Widget
      type="categories"
      showTitle={widget.show_title ?? true}
      action={theme.features.categories !== false ? <Link to="/categories">全部</Link> : undefined}
    >
      <Collapsible threshold={threshold && categories.length > threshold ? threshold : undefined}>
        <div className="ff-widget-list">
          {categories.map((category) => (
            <Link key={category.id} className="ff-widget-item" to={`/posts?category=${encodeURIComponent(category.name)}`}>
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
  const { theme } = useSiteConfig();
  const tagsQuery = useQuery({ queryKey: ['public', 'tags'], queryFn: fetchTags });
  const tags = tagsQuery.data || [];
  const threshold = widget.collapse_threshold;

  return (
    <Widget
      type="tags"
      showTitle={widget.show_title ?? true}
      action={theme.features.tags !== false ? <Link to="/tags">全部</Link> : undefined}
    >
      <Collapsible threshold={threshold && tags.length > threshold ? threshold : undefined}>
        <div className="ff-widget-tags">
          {tags.map((tag) => (
            <Link key={tag.id} className="ff-tag" to={`/posts?tag=${encodeURIComponent(tag.name)}`}>
              #{tag.name}
            </Link>
          ))}
          {!tags.length && <p className="ff-toc-empty">暂无标签</p>}
        </div>
      </Collapsible>
    </Widget>
  );
}

function StatsWidget({ widget }: { widget: ThemeWidget }) {
  const { theme } = useSiteConfig();
  const statsQuery = useQuery({
    queryKey: ['public', 'site-stats'],
    queryFn: fetchSiteStats,
    staleTime: 60_000,
  });
  const postsQuery = useQuery({ queryKey: ['public', 'posts', 'count'], queryFn: () => fetchPosts({ page: 1, page_size: 1 }) });
  const categoriesQuery = useQuery({ queryKey: ['public', 'categories'], queryFn: fetchCategories });
  const tagsQuery = useQuery({ queryKey: ['public', 'tags'], queryFn: fetchTags });

  const items = useMemo(() => [
    { label: '文章', value: statsQuery.data?.postCount ?? postsQuery.data?.total ?? 0 },
    { label: '分类', value: statsQuery.data?.categoryCount ?? categoriesQuery.data?.length ?? 0 },
    { label: '标签', value: statsQuery.data?.tagCount ?? tagsQuery.data?.length ?? 0 },
    { label: '总字数', value: statsQuery.data?.totalWords ?? 0 },
    { label: '运行天数', value: daysSince(theme.site_start_date) },
  ], [statsQuery.data, postsQuery.data?.total, categoriesQuery.data?.length, tagsQuery.data?.length, theme.site_start_date]);

  return (
    <Widget type="stats" showTitle={widget.show_title ?? true}>
      <div className="ff-stats-grid">
        {items.map((item) => (
          <div className="ff-stat" key={item.label}><strong>{item.value}</strong><span>{item.label}</span></div>
        ))}
      </div>
    </Widget>
  );
}

function SiteInfoWidget({ widget }: { widget: ThemeWidget }) {
  const { theme } = useSiteConfig();
  const specific = (widget.specific_config?.siteInfo ?? {}) as { unknownBuildPlatform?: string };
  const platformText = specific.unknownBuildPlatform?.trim() || 'Unknown CI';
  return (
    <Widget type="site_info" showTitle={widget.show_title ?? true}>
      <div className="ff-siteinfo">
        <div><span>主题</span><span>Firefly 6.x · GoPress</span></div>
        <div><span>前端</span><span>React 19 · Vite</span></div>
        <div><span>后端</span><span>Go · Gin · SQLite</span></div>
        <div><span>构建平台</span><span>{platformText}</span></div>
        <div><span>配色</span><span>Hue {theme.theme_hue}</span></div>
      </div>
    </Widget>
  );
}

function CalendarWidget({ widget }: { widget: ThemeWidget }) {
  const calCfg = (widget.specific_config?.calendar ?? {}) as { showHeatmap?: boolean };
  const showHeatmap = calCfg.showHeatmap ?? true;
  const metaQuery = useQuery({ queryKey: ['public', 'post-meta-raw'], queryFn: fetchPostMetaRaw, staleTime: 120_000 });
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const byDate = useMemo(() => {
    const map = new Map<string, { slug: string; title: string }[]>();
    for (const item of metaQuery.data || []) {
      const key = formatInTimezone(item.published, undefined, 'date');
      const list = map.get(key) ?? [];
      list.push({ slug: item.slug, title: item.title });
      map.set(key, list);
    }
    return map;
  }, [metaQuery.data]);

  const firstDay = new Date(cursor.year, cursor.month, 1);
  const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
  const startOffset = (firstDay.getDay() + 6) % 7; // 周一开头
  const cells: (string | null)[] = [];
  for (let i = 0; i < startOffset; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) {
    cells.push(`${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
  }

  // 年度热力图：最近 52 周 × 7 天。
  const heatmap = useMemo(() => {
    if (!showHeatmap) return [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const end = new Date(today);
    const days = 52 * 7 - 1 - ((today.getDay() + 6) % 7);
    end.setDate(end.getDate() + days);
    const start = new Date(end);
    start.setDate(start.getDate() - 52 * 7 + 1);
    const weeks: { date: string; count: number }[][] = [];
    const cur = new Date(start);
    while (cur <= end) {
      const week: { date: string; count: number }[] = [];
      for (let d = 0; d < 7; d += 1) {
        const key = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
        week.push({ date: key, count: cur > today ? 0 : (byDate.get(key)?.length ?? 0) });
        cur.setDate(cur.getDate() + 1);
      }
      weeks.push(week);
    }
    return weeks;
  }, [showHeatmap, byDate]);

  const moveMonth = (delta: number) => {
    setSelectedDay(null);
    setCursor((c) => {
      const d = new Date(c.year, c.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  };
  const selectedPosts = selectedDay ? byDate.get(selectedDay) ?? [] : [];

  return (
    <Widget type="calendar" title={widget.show_title === false ? undefined : `${cursor.year} 年 ${cursor.month + 1} 月`} showTitle={widget.show_title !== false}>
      {widget.show_title !== false && (
        <div className="ff-cal-nav">
          <button type="button" onClick={() => moveMonth(-1)} aria-label="上个月"><FfIcon name="chevronLeft" size={14} /></button>
          <button type="button" onClick={() => moveMonth(1)} aria-label="下个月"><FfIcon name="chevronRight" size={14} /></button>
        </div>
      )}
      <div className="ff-calendar-grid">
        {['一', '二', '三', '四', '五', '六', '日'].map((d) => <span key={d} className="ff-cal-week">{d}</span>)}
        {cells.map((day, i) => {
          if (!day) return <span key={`empty-${i}`} className="ff-cal-cell is-empty" />;
          const posts = byDate.get(day) || [];
          const dayNum = Number(day.slice(-2));
          return (
            <button
              type="button"
              key={day}
              className={`ff-cal-cell${posts.length ? ' has-posts' : ''}${selectedDay === day ? ' is-selected' : ''}`}
              disabled={!posts.length}
              title={posts.length ? `${day}：${posts.map((p) => p.title).join('、')}` : day}
              onClick={() => setSelectedDay(selectedDay === day ? null : day)}
            >
              {dayNum}
            </button>
          );
        })}
      </div>
      {selectedPosts.length > 0 && (
        <div className="ff-cal-posts">
          {selectedPosts.map((p) => <Link key={p.slug} to={`/posts/${encodeURIComponent(p.slug)}`}>{p.title}</Link>)}
        </div>
      )}
      {showHeatmap && heatmap.length > 0 && (
        <div className="ff-heatmap" aria-label="年度文章热力图">
          {heatmap.map((week, wi) => (
            <div className="ff-heatmap-week" key={wi}>
              {week.map((cell) => (
                <span
                  key={cell.date}
                  className={`ff-heatmap-cell lv-${cell.count === 0 ? 0 : cell.count === 1 ? 1 : cell.count <= 3 ? 2 : 3}`}
                  title={`${cell.date}：${cell.count} 篇`}
                />
              ))}
            </div>
          ))}
        </div>
      )}
    </Widget>
  );
}

function SidebarTocWidget({ widget }: { widget: ThemeWidget }) {
  const { toc } = usePageHero();
  if (!toc.length) return null;
  const jump = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  return (
    <Widget type="sidebar_toc" title="文章目录" showTitle={widget.show_title ?? true}>
      <nav className="ff-sidebar-toc" aria-label="文章目录">
        {toc.map((item) => (
          <a key={item.id} href={`#${item.id}`} className={`is-lv${item.level}`} onClick={(e) => jump(e, item.id)}>
            {item.text}
          </a>
        ))}
      </nav>
    </Widget>
  );
}

interface AdConfigShape {
  title?: string;
  content?: string;
  image?: { src?: string; alt?: string; link?: string; external?: boolean };
  link?: { text?: string; url?: string; external?: boolean };
  closable?: boolean;
  displayCount?: number;
  expireDate?: string;
  padding?: { all?: string; top?: string; right?: string; bottom?: string; left?: string };
}

function adStorageKey(instanceKey: string) {
  let h = 0;
  for (let i = 0; i < instanceKey.length; i += 1) h = (h * 31 + instanceKey.charCodeAt(i)) >>> 0;
  return `ff-ad-state-${h.toString(36)}`;
}

function AdWidget({ widget, instanceIndex }: { widget: ThemeWidget; instanceIndex: number }) {
  const { theme } = useSiteConfig();
  const ad = ((widget.specific_config?.ad ?? {}) as AdConfigShape);
  const key = adStorageKey(`${widget.type}-${instanceIndex}-${ad.title ?? ''}-${ad.content ?? ''}-${ad.image?.src ?? ''}`);
  const [closed, setClosed] = useState(false);

  // 过期判断：纯日期按当天结束过期；ISO 时间按精确时间过期。
  const expired = useMemo(() => {
    const raw = (ad.expireDate || '').trim();
    if (!raw) return false;
    const ts = raw.length === 10 ? Date.parse(`${raw}T23:59:59`) : Date.parse(raw);
    return Number.isFinite(ts) ? Date.now() > ts : false;
  }, [ad.expireDate]);

  const maxCount = ad.displayCount ?? -1;
  useEffect(() => {
    if (expired) return;
    try {
      const raw = window.localStorage.getItem(key);
      const state = raw ? JSON.parse(raw) as { count?: number; closed?: boolean } : { count: 0 };
      if (maxCount >= 0 && (state.count ?? 0) >= maxCount) {
        setClosed(true);
        return;
      }
      if (state.closed) {
        setClosed(true);
        return;
      }
      window.localStorage.setItem(key, JSON.stringify({ ...state, count: (state.count ?? 0) + 1 }));
    } catch { /* localStorage 不可用时正常展示 */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, expired, maxCount]);

  if (expired || closed) return null;
  const close = () => {
    setClosed(true);
    try {
      window.localStorage.setItem(key, JSON.stringify({ count: 999999, closed: true }));
    } catch { /* ignore */ }
  };

  const padStyle: React.CSSProperties = {};
  const pad = ad.padding;
  if (pad) {
    const validLen = (v?: string) => Boolean(v && /^(\d+(\.\d+)?(px|rem|em|%|vh)|0)$/.test(v.trim()));
    if (pad.all && validLen(pad.all)) {
      padStyle.padding = pad.all;
    } else {
      if (validLen(pad.top)) padStyle.paddingTop = pad.top;
      if (validLen(pad.right)) padStyle.paddingRight = pad.right;
      if (validLen(pad.bottom)) padStyle.paddingBottom = pad.bottom;
      if (validLen(pad.left)) padStyle.paddingLeft = pad.left;
    }
  }

  const imgSrc = ad.image?.src || '';
  const refPol = shouldNoReferrer(imgSrc, theme.no_referrer_domains) ? 'no-referrer' : undefined;

  return (
    <section className="ff-card ff-widget ff-ad-widget" aria-label={ad.title || '广告'}>
      {ad.closable && (
        <button type="button" className="ff-ad-close" aria-label="关闭广告" onClick={close}>
          <FfIcon name="close" size={14} />
        </button>
      )}
      <div className="ff-ad-inner" style={padStyle}>
        {ad.title && <div className="ff-ad-title">{ad.title}</div>}
        {imgSrc && (() => {
          const imgLink = (ad.image?.link || '').trim();
          const imgExternal = Boolean(ad.image?.external);
          const imgEl = <img src={imgSrc} alt={ad.image?.alt || '广告'} referrerPolicy={refPol} loading="lazy" className="ff-ad-img" />;
          if (!imgLink) return imgEl;
          if (imgExternal || /^https?:\/\//.test(imgLink)) {
            return <a href={imgLink} target={imgExternal ? '_blank' : undefined} rel={imgExternal ? 'noreferrer noopener' : undefined}>{imgEl}</a>;
          }
          return <Link to={imgLink}>{imgEl}</Link>;
        })()}
        {ad.content && <p className="ff-ad-content">{ad.content}</p>}
        {ad.link?.url && ad.link.text && (
          ad.link.external || /^https?:\/\//.test(ad.link.url) ? (
            <a className="ff-btn-regular" href={ad.link.url} target={ad.link.external ? '_blank' : undefined} rel={ad.link.external ? 'noreferrer noopener' : undefined}>
              {ad.link.text}{ad.link.external && <FfIcon name="external" size={12} />}
            </a>
          ) : (
            <Link className="ff-btn-regular" to={ad.link.url}>{ad.link.text}</Link>
          )
        )}
      </div>
    </section>
  );
}

function DynamicWidget({ widget }: { widget: ThemeWidget }) {
  const { pageModules, theme } = useSiteConfig();
  const dynCfg = pageModules.dynamic;
  const query = useQuery({
    queryKey: ['public', 'dynamics-widget', dynCfg.apiUrl, dynCfg.memos.enable],
    queryFn: () => fetchDynamicSource(dynCfg, 1, 5),
    enabled: theme.features.dynamic !== false,
    staleTime: 60_000,
  });
  if (theme.features.dynamic === false) return null;
  const items = query.data?.items ?? [];
  return (
    <Widget
      type="dynamic"
      showTitle={widget.show_title ?? true}
      action={<Link to="/dynamic">更多</Link>}
    >
      {query.isLoading && <p className="ff-toc-empty">加载中…</p>}
      {!query.isLoading && !items.length && <p className="ff-toc-empty">暂无动态</p>}
      <div className="ff-dyn-widget-list">
        {items.map((d) => {
          const text = (d.content_md || d.search_text || d.html.replace(/<[^>]+>/g, ' ')).trim().slice(0, 90);
          return (
            <Link key={d.id} className="ff-dyn-widget-item" to="/dynamic">
              <p>{text || '查看动态'}</p>
              <small>{formatInTimezone(d.published, theme.timezone, 'date')}</small>
            </Link>
          );
        })}
      </div>
    </Widget>
  );
}

function MusicWidget({ widget }: { widget: ThemeWidget }) {
  return (
    <Widget type="music" showTitle={widget.show_title ?? true}>
      <MusicPlayerCard compact />
    </Widget>
  );
}

function WidgetRenderer({ widget, isPostPage, instanceIndex }: { widget: ThemeWidget; isPostPage: boolean; instanceIndex: number }) {
  switch (widget.type) {
    case 'music':
      return <MusicWidget widget={widget} />;
    case 'profile':
      return widget.enable ? <ProfileWidget showTitle={widget.show_title === true} /> : null;
    case 'announcement':
      return widget.enable ? <AnnouncementWidget widget={widget} /> : null;
    case 'categories':
      return widget.enable ? <CategoriesWidget widget={widget} /> : null;
    case 'tags':
      return widget.enable ? <TagsWidget widget={widget} /> : null;
    case 'stats':
      return widget.enable ? <StatsWidget widget={widget} /> : null;
    case 'site_info':
      return widget.enable ? <SiteInfoWidget widget={widget} /> : null;
    case 'calendar':
      return widget.enable ? <CalendarWidget widget={widget} /> : null;
    case 'sidebar_toc':
      return widget.enable && isPostPage ? <SidebarTocWidget widget={widget} /> : null;
    case 'advertisement':
      return widget.enable ? <AdWidget widget={widget} instanceIndex={instanceIndex} /> : null;
    case 'dynamic':
      return widget.enable ? <DynamicWidget widget={widget} /> : null;
    default:
      return null;
  }
}

export function SidebarColumn({ side, isPostPage }: { side: 'left' | 'right' | 'mobile'; isPostPage: boolean }) {
  const { theme } = useSiteConfig();
  const components =
    side === 'left' ? theme.sidebar.left : side === 'right' ? theme.sidebar.right : theme.sidebar.mobile;
  const visible = visibleWidgetsForPage(components, isPostPage, theme.features, theme.music.showInSidebar);
  // 若主侧边栏未显式列出音乐组件，但 musicPlayer.showInSidebar=true，则在非移动端主侧边栏底部显示音乐组件。
  const primarySide = theme.sidebar_position === 'right' ? 'right' : 'left';
  const autoMusic = side === primarySide
    && theme.music.showInSidebar
    && !components.some((w) => w.type === 'music')
    && (!isPostPage || !theme.hide_sidebar_on_post_page);

  return (
    <>
      {visible.map((widget, index) => (
        <WidgetRenderer key={`${side}-${widget.type}-${index}`} widget={widget} isPostPage={isPostPage} instanceIndex={index} />
      ))}
      {autoMusic && <MusicWidget widget={{ type: 'music', enable: true, collapse_threshold: 0, hide_on_post_page: false, show_title: true }} />}
    </>
  );
}
