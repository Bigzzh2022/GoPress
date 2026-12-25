import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Outlet, useLocation } from 'react-router-dom';
import { adaptProfile, adaptSettings, fetchPublicConfigs } from '../lib/api';
import { defaultSiteDescription } from '../config/firefly';
import { SiteConfigProvider, resolveTheme, useSiteConfig } from '../config/site-context';
import { useFireflyTheme } from '../hooks/useFireflyTheme';
import { isFeatureOn } from '../utils/features';
import { applyPageMeta } from '../utils/seo';
import { BackToTop } from '../components/firefly/BackToTop';
import { Banner } from '../components/firefly/Banner';
import { CategoryBar } from '../components/firefly/CategoryBar';
import { Footer } from '../components/firefly/Footer';
import { Navbar } from '../components/firefly/Navbar';
import { PageHeroContext, type PageHero } from '../components/firefly/PageHeroContext';
import { SearchOverlay } from '../components/firefly/SearchOverlay';
import { SidebarColumn, visibleWidgetsForPage } from '../components/firefly/Sidebar';
import { DisplayPanel, VisitorDisplayProvider } from '../components/firefly/VisitorDisplay';
import { FontLoader } from '../components/firefly/FontLoader';
import { Analytics } from '../components/firefly/Analytics';
import { SakuraCanvas } from '../components/firefly/SakuraCanvas';
import { PioWidgets } from '../components/firefly/PioWidget';
import { GlobalWallpaperLayer, HeroHomeStage } from '../components/firefly/WallpaperLayer';
import { MusicPlayerProvider } from '../components/music/MusicPlayer';
import type { TocItem } from '../utils/markdown';

const pageTitles: Record<string, string> = {
  '/posts': '文章列表',
  '/archive': '归档',
  '/categories': '分类',
  '/tags': '标签',
  '/series': '文章系列',
  '/search': '搜索',
  '/about': '关于我',
  '/dynamic': '动态',
  '/dynamics': '动态',
  '/friends': '友链',
  '/gallery': '相册',
  '/sponsor': '打赏',
  '/bangumi': '番组计划',
  '/vndb': 'VNDB',
  '/myanimelist': 'MyAnimeList',
  '/bilibili': '哔哩哔哩追番',
  '/booknav': '书签导航',
  '/projects': '项目',
  '/guestbook': '留言板',
  '/rss': 'RSS 订阅',
  '/atom': 'Atom 订阅',
};

const staleTime = 5 * 60 * 1000;

export function PublicLayout() {
  const configsQuery = useQuery({
    queryKey: ['public', 'configs'],
    queryFn: fetchPublicConfigs,
    staleTime,
  });
  const settings = useMemo(
    () => (configsQuery.data ? adaptSettings(configsQuery.data) : undefined),
    [configsQuery.data],
  );
  const profile = useMemo(
    () => (configsQuery.data ? adaptProfile(configsQuery.data) : undefined),
    [configsQuery.data],
  );
  const baseTheme = resolveTheme(settings?.theme);
  const { resolved, toggle } = useFireflyTheme(baseTheme);

  return (
    <SiteConfigProvider
      settings={settings}
      profile={profile}
      ready={settings !== undefined || configsQuery.isError}
      resolvedMode={resolved}
    >
      <VisitorDisplayProvider settings={settings}>
        <MusicPlayerProvider>
          <PublicLayoutContent resolved={resolved} toggle={toggle} />
        </MusicPlayerProvider>
      </VisitorDisplayProvider>
    </SiteConfigProvider>
  );
}

function PublicLayoutContent({
  resolved,
  toggle,
}: {
  resolved: 'light' | 'dark';
  toggle: () => void;
}) {
  const location = useLocation();
  const { theme, settings } = useSiteConfig();
  const [hero, setHero] = useState<PageHero | null>(null);
  const [toc, setToc] = useState<TocItem[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(true);
  const [heroProgressBlur, setHeroProgressBlur] = useState(0);

  const isHome = location.pathname === '/';
  const isPost = /^\/posts\/[^/]+$/.test(location.pathname);
  const bannerCfg = theme.banner;
  const wallpaperOn = bannerCfg.enable && bannerCfg.mode !== 'none';
  const isHeroMode = wallpaperOn && bannerCfg.mode === 'fullscreen' && bannerCfg.fullscreen_layout === 'hero';
  const isOverlayMode = wallpaperOn && bannerCfg.mode === 'overlay';
  const hasGlobalLayer = isHeroMode || isOverlayMode;

  const showCategoryBar =
    theme.category_bar
    && isFeatureOn(theme.features, 'categories')
    && ['/', '/posts', '/archive'].includes(location.pathname);

  const sidebarEnabled = theme.sidebar_enabled;
  const canShowSidebar = sidebarEnabled && (!isPost || !theme.hide_sidebar_on_post_page);
  const leftWidgets = visibleWidgetsForPage(theme.sidebar.left, isPost, theme.features, theme.music.showInSidebar);
  const rightWidgets = visibleWidgetsForPage(theme.sidebar.right, isPost, theme.features, theme.music.showInSidebar);
  const mobileWidgets = visibleWidgetsForPage(theme.sidebar.mobile, isPost, theme.features, theme.music.showInSidebar);
  const primarySide = theme.sidebar_position === 'right' ? 'right' : 'left';
  const leftAutoMusic = canShowSidebar && primarySide === 'left' && theme.music.showInSidebar && !theme.sidebar.left.some((w) => w.type === 'music');
  const rightAutoMusic = canShowSidebar && primarySide === 'right' && theme.music.showInSidebar && !theme.sidebar.right.some((w) => w.type === 'music');
  const showLeft = canShowSidebar && theme.sidebar_position !== 'right' && (leftWidgets.length > 0 || leftAutoMusic);
  const showRight = canShowSidebar && theme.sidebar_position !== 'left' && (rightWidgets.length > 0 || rightAutoMusic);
  const showMobileWidgets = canShowSidebar && mobileWidgets.length > 0;

  const noSidebarWidth = !showLeft && !showRight && theme.no_sidebar_content_width > 0
    ? Math.min(1, theme.no_sidebar_content_width)
    : 0;

  useEffect(() => {
    document.body.classList.add('firefly-body');
    return () => document.body.classList.remove('firefly-body');
  }, []);

  // 多 favicon（支持按 light/dark 主题指定图标）
  useEffect(() => {
    document.querySelectorAll('link[data-ff-favicon]').forEach((n) => n.remove());
    const list = theme.favicons.length ? theme.favicons : [{ src: theme.favicon || '/favicon.svg', theme: '', sizes: '' }];
    for (const f of list) {
      if (!f.src) continue;
      if (f.theme && f.theme !== resolved) continue;
      const link = document.createElement('link');
      link.rel = 'icon';
      link.href = f.src;
      link.setAttribute('data-ff-favicon', '1');
      if (f.sizes) link.setAttribute('sizes', f.sizes);
      document.head.appendChild(link);
    }
  }, [theme.favicons, theme.favicon, resolved]);

  useEffect(() => {
    document.documentElement.lang = theme.site_lang || 'zh-CN';
  }, [theme.site_lang]);

  useEffect(() => {
    const description = settings?.site_description ?? defaultSiteDescription;
    const title = isPost
      ? hero?.meta?.title
      : isHome
        ? settings?.site_name || 'GoPress'
        : pageTitles[location.pathname] || '页面未找到';
    const ogImg = isPost && theme.generate_og_images
      ? `${window.location.origin}/api/v1/og/${encodeURIComponent(location.pathname.split('/').pop() || '')}.svg`
      : isPost
        ? hero?.meta?.image
        : bannerCfg.desktop[0] || bannerCfg.mobile[0];
    applyPageMeta({
      title,
      description,
      image: ogImg,
      keywords: theme.site_keywords.length ? theme.site_keywords.join(', ') : undefined,
      url: window.location.href,
      type: isPost ? 'article' : 'website',
    });
  }, [
    settings?.site_description,
    settings?.site_name,
    bannerCfg.desktop,
    bannerCfg.mobile,
    theme.generate_og_images,
    theme.site_keywords,
    isPost,
    isHome,
    location.pathname,
    hero?.meta?.title,
    hero?.meta?.image,
  ]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    setHeroProgressBlur(0);
  }, [location.pathname, location.search]);

  // hero 布局首页下滑时壁纸从清晰渐变到模糊（blurRamp 开关按当前设备类型读取）。
  useEffect(() => {
    if (!isHeroMode || !isHome) {
      setHeroProgressBlur(isHeroMode ? bannerCfg.overlay_blur : 0);
      return undefined;
    }
    const blurRampOn = window.innerWidth <= 1023 ? bannerCfg.blur_ramp_mobile : bannerCfg.blur_ramp_desktop;
    if (!blurRampOn) {
      setHeroProgressBlur(0);
      return undefined;
    }
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        const vh = Math.max(window.innerHeight, 1);
        const p = Math.min(1, Math.max(0, window.scrollY / (vh * 0.85)));
        setHeroProgressBlur(bannerCfg.overlay_blur * p);
        ticking = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [isHeroMode, isHome, bannerCfg.overlay_blur, bannerCfg.blur_ramp_desktop, bannerCfg.blur_ramp_mobile]);

  useEffect(() => {
    if (!theme.features.search) setSearchOpen(false);
  }, [theme.features.search]);

  useEffect(() => {
    if (!theme.features.search) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [theme.features.search]);

  const bannerNode = useMemo(() => {
    if (!wallpaperOn || hasGlobalLayer) return null;
    if (isHome) return <Banner variant="home" videoPlaying={videoPlaying} />;
    if (isPost && hero?.meta) return <Banner variant="post" meta={hero.meta} videoPlaying={videoPlaying} />;
    const title = hero?.pageTitle || (isPost ? '文章' : pageTitles[location.pathname] || '页面未找到');
    return <Banner variant="page" pageTitle={title} videoPlaying={videoPlaying} />;
  }, [wallpaperOn, hasGlobalLayer, isHome, isPost, hero, location.pathname, videoPlaying, bannerCfg.mode, bannerCfg.fullscreen_layout]);

  const gridClass = [
    'ff-main-grid',
    showLeft ? 'has-left-sidebar' : '',
    showRight ? 'has-right-sidebar' : '',
  ].filter(Boolean).join(' ');

  const cardBgAlpha = isOverlayMode || isHeroMode ? bannerCfg.overlay_card_opacity : 1;
  const isOverlayWallpaperActive = hasGlobalLayer;

  return (
    <PageHeroContext.Provider value={{ hero, setHero, toc, setToc }}>
      <div
        className={[
          'firefly-app',
          isHome ? 'is-home' : '',
          isPost ? 'is-post' : '',
          `wallpaper-mode-${bannerCfg.mode}`,
          isHeroMode ? 'is-hero-layout' : '',
          isOverlayWallpaperActive ? 'has-global-wallpaper' : '',
          theme.card_border ? '' : 'no-card-border',
          theme.card_follow_theme ? 'card-follow-theme' : '',
          `ff-tab-sb-${theme.tablet_sidebar}`,
          `cat-style-${theme.category_style}`,
          `tag-style-${theme.tag_style}`,
          noSidebarWidth ? 'has-no-sidebar-ratio' : '',
        ].filter(Boolean).join(' ')}
        style={{
          '--hue': theme.theme_hue,
          '--page-width': `${theme.page_width}rem`,
          '--post-grid-col-width': `${theme.post_list.column_width}px`,
          '--no-sidebar-w': noSidebarWidth || 1,
          '--overlay-opacity': bannerCfg.overlay_opacity,
          '--overlay-blur': `${bannerCfg.overlay_blur}px`,
          '--hero-current-blur': `${isOverlayMode ? bannerCfg.overlay_blur : heroProgressBlur}px`,
          '--card-opacity': cardBgAlpha,
        } as React.CSSProperties}
      >
        <FontLoader />
        <Analytics />
        {isHeroMode || isOverlayMode ? <GlobalWallpaperLayer videoPlaying={videoPlaying} /> : null}
        <a className="ff-skip-link" href="#main-content">跳到正文</a>
        <Navbar
          resolvedTheme={resolved}
          onToggleTheme={toggle}
          onSearch={() => setSearchOpen(true)}
          videoPlaying={videoPlaying}
          onToggleVideo={() => setVideoPlaying((v) => !v)}
        />
        {isHome && isHeroMode ? <HeroHomeStage /> : bannerNode}
        <div className={`ff-page-shell${isHome ? ' is-home' : ''}`}>
          <div className="ff-container">
            {showCategoryBar && <CategoryBar />}
            <div className={gridClass}>
              {showLeft && (
                <aside className="ff-sidebar ff-sidebar-left">
                  <SidebarColumn side="left" isPostPage={isPost} />
                </aside>
              )}
              <main id="main-content" className="ff-content-column">
                <Outlet />
              </main>
              {showRight && (
                <aside className="ff-sidebar ff-sidebar-right">
                  <SidebarColumn side="right" isPostPage={isPost} />
                </aside>
              )}
            </div>
            {showMobileWidgets && (
              <div className="ff-mobile-widgets">
                <SidebarColumn side="mobile" isPostPage={isPost} />
              </div>
            )}
            <Footer />
          </div>
        </div>
        <BackToTop />
        {isFeatureOn(theme.features, 'search') && <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />}
        <DisplayPanel />
        <SakuraCanvas active={theme.sakura.enable} />
        <PioWidgets />
      </div>
    </PageHeroContext.Provider>
  );
}
