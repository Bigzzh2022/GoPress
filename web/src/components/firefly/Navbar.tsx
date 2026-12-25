import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useSiteConfig } from '../../config/site-context';
import { filterNavLinksByFeatures, localizeNavText, isFeatureOn } from '../../utils/features';
import type { ThemeNavLink } from '../../types';
import { FfIcon } from './Icon';
import { useVisitorDisplay } from './VisitorDisplay';
import { NavbarMusicControl } from '../music/MusicPlayer';

interface NavbarProps {
  resolvedTheme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSearch: () => void;
  videoAvailable?: boolean;
  videoPlaying?: boolean;
  onToggleVideo?: () => void;
}

function isLinkActive(link: ThemeNavLink, pathname: string): boolean {
  if (link.url === '#') {
    return !!link.children?.some((child) => isLinkActive(child, pathname));
  }
  return link.url === '/' ? pathname === '/' : pathname.startsWith(link.url);
}

export function Navbar({ resolvedTheme, onToggleTheme, onSearch, videoPlaying = true, onToggleVideo }: NavbarProps) {
  const location = useLocation();
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const lastScroll = useRef(0);
  const hoverTimer = useRef<number | null>(null);

  const { theme, siteName, navbarTitle } = useSiteConfig();
  const { setOpen: setDisplayPanelOpen } = useVisitorDisplay();
  const navLinks = useMemo(() => filterNavLinksByFeatures(theme.nav_links, theme.features), [theme.nav_links, theme.features]);
  const lang = theme.site_lang;
  const label = (name: string) => localizeNavText(name, lang);

  useEffect(() => {
    setMobileOpen(false);
    setOpenIndex(null);
  }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => {
      const current = window.scrollY;
      setScrolled(current > 50);
      if (theme.navbar_mode === 'dynamic') {
        setHidden(current > 260 && current > lastScroll.current);
      } else {
        setHidden(false);
      }
      lastScroll.current = current;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, [theme.navbar_mode]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  const openDropdown = (index: number) => {
    if (hoverTimer.current) window.clearTimeout(hoverTimer.current);
    setOpenIndex(index);
  };
  const closeDropdown = () => {
    if (hoverTimer.current) window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => setOpenIndex(null), 120);
  };

  const isHome = location.pathname === '/';
  const transparentMode = theme.banner.mode === 'fullscreen' && theme.banner.fullscreen_layout === 'hero'
    ? theme.banner.fullscreen_transparent_mode
    : theme.banner.navbar_transparent_mode;
  const blurPx = theme.banner.mode === 'fullscreen' ? theme.banner.fullscreen_blur : theme.banner.navbar_blur;
  const transparentState = transparentMode === 'none'
    ? 'solid'
    : transparentMode === 'semifull' && isHome && !scrolled
      ? 'semifull-top'
      : 'semi';

  const logoSrc = resolvedTheme === 'dark' && theme.navbar_logo_dark
    ? theme.navbar_logo_dark
    : theme.navbar_logo;

  const renderDropdownChild = (child: ThemeNavLink, indexKey: string) => {
    if (child.children && child.children.length > 0) {
      return (
        <div className="ff-dropdown-group" key={indexKey}>
          <div className="ff-dropdown-group-label">{label(child.name)}</div>
          {child.children.map((gc, gi) => renderDropdownChild(gc, `${indexKey}-${gi}`))}
        </div>
      );
    }
    return child.external ? (
      <a
        key={indexKey}
        href={child.url}
        target="_blank"
        rel="noreferrer noopener"
        role="menuitem"
        onClick={() => setOpenIndex(null)}
      >
        <FfIcon name={child.icon} size={15} />
        {label(child.name)}
      </a>
    ) : (
      <Link
        key={indexKey}
        to={child.url}
        role="menuitem"
        onClick={() => setOpenIndex(null)}
      >
        <FfIcon name={child.icon} size={15} />
        {label(child.name)}
      </Link>
    );
  };

  const showVideoBtn = theme.banner.player_enable
    && theme.banner.mode !== 'none'
    && theme.banner.player_url.length > 0;

  return (
    <>
      <header className={`ff-navbar-wrap mode-${theme.navbar_mode}${hidden && theme.navbar_mode === 'dynamic' ? ' is-hidden' : ''}`}>
        <div
          className={`ff-navbar${scrolled ? ' is-scrolled' : ''}${theme.navbar_follow_theme ? ' is-follow-theme' : ''}${theme.navbar_width_full ? ' is-width-full' : ''}`}
          data-transparent={transparentState}
          style={{ '--navbar-blur': `${Math.max(blurPx, 0)}px` } as React.CSSProperties}
        >
          <div className={`ff-navbar-inner${theme.navbar_width_full ? ' is-width-full' : ''}`}>
            <Link to="/" className={`ff-brand${theme.navbar_follow_theme ? ' is-follow-theme' : ''}`} aria-label={`${siteName} 首页`}>
              {theme.navbar_logo && theme.navbar_logo_type !== 'icon' && (
                <img src={logoSrc} alt={theme.navbar_logo_alt || ''} width={28} height={28} />
              )}
              {theme.navbar_logo && theme.navbar_logo_type === 'icon' && (
                <FfIcon name={theme.navbar_logo} size={24} />
              )}
              <span style={{ fontFamily: 'var(--font-navbar-title)' }}>{navbarTitle}</span>
            </Link>

            <nav className={`ff-nav-links align-${theme.navbar_menu_align}`} aria-label="主导航">
              {navLinks.map((link, index) => {
                const active = isLinkActive(link, location.pathname);
                if (!link.children?.length) {
                  const className = `ff-nav-trigger${active ? ' is-active' : ''}`;
                  return link.external ? (
                    <a key={link.name} className={className} href={link.url} target="_blank" rel="noreferrer noopener">
                      <FfIcon name={link.icon} size={16} />
                      {label(link.name)}
                    </a>
                  ) : (
                    <NavLink key={link.name} to={link.url} className={className}>
                      <FfIcon name={link.icon} size={16} />
                      {label(link.name)}
                    </NavLink>
                  );
                }
                const open = openIndex === index;
                return (
                  <div
                    key={link.name}
                    className={`ff-nav-item${open ? ' is-open' : ''}`}
                    onMouseEnter={() => openDropdown(index)}
                    onMouseLeave={closeDropdown}
                  >
                    <button
                      type="button"
                      className={`ff-nav-trigger${active ? ' is-active' : ''}`}
                      aria-expanded={open}
                      aria-haspopup="true"
                      onClick={() => setOpenIndex(open ? null : index)}
                    >
                      <FfIcon name={link.icon} size={16} />
                      {label(link.name)}
                      <FfIcon name="chevronDown" size={14} />
                    </button>
                    <div className="ff-dropdown" role="menu">
                      {link.children.map((child, ci) => renderDropdownChild(child, `${index}-${ci}`))}
                    </div>
                  </div>
                );
              })}
            </nav>

            <div className="ff-nav-actions">
              {showVideoBtn && (
                <button
                  type="button"
                  className="ff-icon-btn"
                  aria-label={videoPlaying ? '暂停背景视频' : '播放背景视频'}
                  title={videoPlaying ? '暂停背景视频' : '播放背景视频'}
                  onClick={onToggleVideo}
                >
                  <FfIcon name={videoPlaying ? 'pause' : 'play'} size={18} />
                </button>
              )}
              <NavbarMusicControl />
              {isFeatureOn(theme.features, 'search') && (
                <button type="button" className="ff-icon-btn" aria-label="搜索" onClick={onSearch}>
                  <FfIcon name="search" size={19} />
                </button>
              )}
              {theme.display_panel.enable && (
                <button
                  type="button"
                  className="ff-icon-btn"
                  aria-label="打开显示设置面板"
                  title="显示设置"
                  onClick={() => setDisplayPanelOpen(true)}
                >
                  <FfIcon name="settings" size={19} />
                </button>
              )}
              <button
                type="button"
                className="ff-icon-btn"
                aria-label={resolvedTheme === 'dark' ? '切换到亮色模式' : '切换到暗色模式'}
                onClick={onToggleTheme}
              >
                <FfIcon name={resolvedTheme === 'dark' ? 'sun' : 'moon'} size={19} />
              </button>
              <button
                type="button"
                className="ff-icon-btn ff-menu-btn"
                aria-label="打开导航菜单"
                aria-expanded={mobileOpen}
                onClick={() => setMobileOpen(true)}
              >
                <FfIcon name="list" size={20} />
              </button>
            </div>
          </div>
        </div>
      </header>

      {mobileOpen && (
        <>
          <div className="ff-mobile-mask" role="presentation" onClick={() => setMobileOpen(false)} />
          <aside className="ff-mobile-panel" aria-label="移动端导航">
            <div className="ff-mobile-panel-head">
              <span>{navbarTitle}</span>
              <button type="button" className="ff-icon-btn" aria-label="关闭导航菜单" onClick={() => setMobileOpen(false)}>
                <FfIcon name="close" size={20} />
              </button>
            </div>
            {navLinks.map((link) =>
              link.children?.length ? (
                <div className="ff-mobile-group" key={link.name}>
                  <div className="ff-mobile-group-title">{label(link.name)}</div>
                  {link.children.map((child) =>
                    child.external ? (
                      <a key={child.name} className="ff-mobile-link ff-mobile-sub" href={child.url} target="_blank" rel="noreferrer noopener">
                        <FfIcon name={child.icon} size={16} />{label(child.name)}
                      </a>
                    ) : (
                      <Link key={child.name} className={`ff-mobile-link ff-mobile-sub${isLinkActive(child, location.pathname) ? ' is-active' : ''}`} to={child.url}>
                        <FfIcon name={child.icon} size={16} />{label(child.name)}
                      </Link>
                    ),
                  )}
                </div>
              ) : link.external ? (
                <a key={link.name} className="ff-mobile-link" href={link.url} target="_blank" rel="noreferrer noopener">
                  <FfIcon name={link.icon} size={17} />{label(link.name)}
                </a>
              ) : (
                <Link key={link.name} className={`ff-mobile-link${isLinkActive(link, location.pathname) ? ' is-active' : ''}`} to={link.url}>
                  <FfIcon name={link.icon} size={17} />{label(link.name)}
                </Link>
              ),
            )}
            <div className="ff-mobile-group">
              <div className="ff-mobile-group-title">显示</div>
              <button type="button" className="ff-mobile-link" onClick={onToggleTheme}>
                <FfIcon name={resolvedTheme === 'dark' ? 'sun' : 'moon'} size={17} />
                {resolvedTheme === 'dark' ? '切换到亮色模式' : '切换到暗色模式'}
              </button>
              {theme.features.search && (
                <button type="button" className="ff-mobile-link" onClick={() => { setMobileOpen(false); onSearch(); }}>
                  <FfIcon name="search" size={17} />搜索文章
                </button>
              )}
            </div>
          </aside>
        </>
      )}
    </>
  );
}
