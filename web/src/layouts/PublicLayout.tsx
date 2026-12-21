import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Outlet, useLocation } from 'react-router-dom';
import { blogApi } from '../api/blog';
import { defaultSiteDescription } from '../config/firefly';
import { SiteConfigProvider, resolveTheme } from '../config/site-context';
import { useFireflyTheme } from '../hooks/useFireflyTheme';
import { BackToTop } from '../components/firefly/BackToTop';
import { Banner } from '../components/firefly/Banner';
import { CategoryBar } from '../components/firefly/CategoryBar';
import { Footer } from '../components/firefly/Footer';
import { Navbar } from '../components/firefly/Navbar';
import {
  PageHeroContext,
  type PageHero,
} from '../components/firefly/PageHeroContext';
import { SearchOverlay } from '../components/firefly/SearchOverlay';
import { SidebarColumn } from '../components/firefly/Sidebar';
import { applyPageMeta } from '../utils/seo';

const pageTitles: Record<string, string> = {
  '/posts': '文章列表',
  '/archive': '归档',
  '/categories': '分类',
  '/tags': '标签',
  '/search': '搜索',
  '/about': '关于我',
};

const staleTime = 5 * 60 * 1000;

export function PublicLayout() {
  const location = useLocation();
  const settingsQuery = useQuery({
    queryKey: ['public', 'settings'],
    queryFn: blogApi.settings,
    staleTime,
  });
  const profileQuery = useQuery({
    queryKey: ['public', 'profile'],
    queryFn: blogApi.profile,
    staleTime,
  });
  const settings = settingsQuery.data;
  const theme = resolveTheme(settings?.theme);
  const { resolved, toggle } = useFireflyTheme(theme);
  const [hero, setHero] = useState<PageHero | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);

  const isHome = location.pathname === '/';
  const isPost = /^\/posts\/[^/]+$/.test(location.pathname);
  const showCategoryBar =
    theme.category_bar
    && ['/', '/posts', '/archive'].includes(location.pathname);
  const sidebarEnabled = theme.sidebar_enabled;
  const showLeft =
    sidebarEnabled
    && theme.sidebar_position !== 'right'
    && (!isPost || !theme.hide_sidebar_on_post_page);
  const showRight =
    sidebarEnabled
    && theme.sidebar_position !== 'left'
    && (!isPost || !theme.hide_sidebar_on_post_page);

  useEffect(() => {
    document.body.classList.add('firefly-body');
    return () => document.body.classList.remove('firefly-body');
  }, []);

  useEffect(() => {
    document.querySelector('link[rel="icon"]')?.setAttribute('href', theme.favicon || '/favicon.svg');
  }, [theme.favicon]);

  useEffect(() => {
    const description = settings?.site_description || defaultSiteDescription;
    const title = isPost
      ? hero?.meta?.title
      : isHome
        ? settings?.site_name || 'GoPress'
        : pageTitles[location.pathname] || '页面未找到';
    const image = isPost
      ? hero?.meta?.image
      : theme.banner.desktop[0] || theme.banner.mobile[0];
    applyPageMeta({
      title,
      description,
      image,
      url: window.location.href,
      type: isPost ? 'article' : 'website',
    });
  }, [
    settings?.site_description,
    settings?.site_name,
    theme.banner.desktop,
    theme.banner.mobile,
    isPost,
    isHome,
    location.pathname,
    hero?.meta?.title,
    hero?.meta?.image,
  ]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [location.pathname, location.search]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const banner = useMemo(() => {
    if (!theme.banner.enable || theme.banner.mode === 'none') return null;
    if (isHome) return <Banner variant="home" />;
    if (isPost && hero?.meta) return <Banner variant="post" meta={hero.meta} />;
    const title = hero?.pageTitle || (isPost ? '文章' : pageTitles[location.pathname] || '页面未找到');
    return <Banner variant="page" pageTitle={title} />;
  }, [isHome, isPost, hero, location.pathname, theme.banner.enable, theme.banner.mode]);

  const gridClass = [
    'ff-main-grid',
    showLeft ? 'has-left-sidebar' : '',
    showRight ? 'has-right-sidebar' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <SiteConfigProvider settings={settings} profile={profileQuery.data}>
      <PageHeroContext.Provider value={{ hero, setHero }}>
        <div
          className={`firefly-app${isHome ? ' is-home' : ''}${isPost ? ' is-post' : ''}`}
          style={{ ['--hue' as string]: theme.theme_hue }}
        >
          <a className="ff-skip-link" href="#main-content">跳到正文</a>
          <Navbar
            resolvedTheme={resolved}
            onToggleTheme={toggle}
            onSearch={() => setSearchOpen(true)}
          />
          {banner}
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
              <div className="ff-mobile-widgets">
                <SidebarColumn side="mobile" isPostPage={isPost} />
              </div>
              <Footer />
            </div>
          </div>
          <BackToTop />
          <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
        </div>
      </PageHeroContext.Provider>
    </SiteConfigProvider>
  );
}
