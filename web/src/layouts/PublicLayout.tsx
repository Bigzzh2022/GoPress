import { useEffect, useMemo, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { bannerConfig, sidebarLayoutConfig } from '../config/firefly';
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

const pageTitles: Record<string, string> = {
  '/posts': '文章列表',
  '/archive': '归档',
  '/categories': '分类',
  '/tags': '标签',
  '/search': '搜索',
  '/about': '关于我',
};

export function PublicLayout() {
  const location = useLocation();
  const { resolved, toggle } = useFireflyTheme();
  const [hero, setHero] = useState<PageHero | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);

  const isHome = location.pathname === '/';
  const isPost = /^\/posts\/[^/]+$/.test(location.pathname);
  const showCategoryBar =
    sidebarLayoutConfig.enable
    && ['/', '/posts', '/archive'].includes(location.pathname);
  const sidebarEnabled = sidebarLayoutConfig.enable;
  const showLeft =
    sidebarEnabled
    && sidebarLayoutConfig.position !== 'right'
    && (!isPost || !sidebarLayoutConfig.hideSidebarOnPostPage);
  const showRight =
    sidebarEnabled
    && sidebarLayoutConfig.position !== 'left'
    && !isPost
    && (!isPost || !sidebarLayoutConfig.hideSidebarOnPostPage);

  useEffect(() => {
    document.body.classList.add('firefly-body');
    return () => document.body.classList.remove('firefly-body');
  }, []);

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
    if (bannerConfig.mode === 'none') return null;
    if (isHome) return <Banner variant="home" />;
    if (isPost && hero?.meta) return <Banner variant="post" meta={hero.meta} />;
    const title = hero?.pageTitle || (isPost ? '文章' : pageTitles[location.pathname] || '页面未找到');
    return <Banner variant="page" pageTitle={title} />;
  }, [isHome, isPost, hero, location.pathname]);

  const gridClass = [
    'ff-main-grid',
    showLeft ? 'has-left-sidebar' : '',
    showRight ? 'has-right-sidebar' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <PageHeroContext.Provider value={{ hero, setHero }}>
      <div className={`firefly-app${isHome ? ' is-home' : ''}${isPost ? ' is-post' : ''}`}>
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
  );
}
