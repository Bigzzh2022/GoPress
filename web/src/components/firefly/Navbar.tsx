import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useSiteConfig } from '../../config/site-context';
import type { ThemeNavLink } from '../../types';
import { FfIcon, type IconName } from './Icon';

interface NavbarProps {
  resolvedTheme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSearch: () => void;
}

function isLinkActive(link: ThemeNavLink, pathname: string): boolean {
  if (link.url === '#') {
    return !!link.children?.some((child) => isLinkActive(child, pathname));
  }
  return link.url === '/' ? pathname === '/' : pathname.startsWith(link.url);
}

export function Navbar({ resolvedTheme, onToggleTheme, onSearch }: NavbarProps) {
  const location = useLocation();
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const lastScroll = useRef(0);
  const hoverTimer = useRef<number | null>(null);

  const { theme, siteName, navbarTitle } = useSiteConfig();
  const navLinks = theme.nav_links;

  useEffect(() => {
    setMobileOpen(false);
    setOpenIndex(null);
  }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => {
      const current = window.scrollY;
      setScrolled(current > 50);
      setHidden(current > 260 && current > lastScroll.current);
      lastScroll.current = current;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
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

  return (
    <>
      <header className={`ff-navbar-wrap${hidden ? ' is-hidden' : ''}`}>
        <div
          className={`ff-navbar${scrolled ? ' is-scrolled' : ''}`}
          data-transparent="semi"
        >
          <div className="ff-navbar-inner">
            <Link to="/" className="ff-brand" aria-label={`${siteName} 首页`}>
              <img src={theme.navbar_logo || '/firefly/logo-light.png'} alt="" width={28} height={28} />
              <span>{navbarTitle}</span>
            </Link>

            <nav className="ff-nav-links" aria-label="主导航">
              {navLinks.map((link, index) => {
                const active = isLinkActive(link, location.pathname);
                if (!link.children?.length) {
                  const className = `ff-nav-trigger${active ? ' is-active' : ''}`;
                  return link.external ? (
                    <a
                      key={link.name}
                      className={className}
                      href={link.url}
                      target="_blank"
                      rel="noreferrer noopener"
                    >
                      <FfIcon name={link.icon as IconName} size={16} />
                      {link.name}
                    </a>
                  ) : (
                    <NavLink
                      key={link.name}
                      to={link.url}
                      className={className}
                    >
                      <FfIcon name={link.icon as IconName} size={16} />
                      {link.name}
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
                      <FfIcon name={link.icon as IconName} size={16} />
                      {link.name}
                      <FfIcon name="chevronDown" size={14} />
                    </button>
                    <div className="ff-dropdown" role="menu">
                      {link.children.map((child) =>
                        child.external ? (
                          <a
                            key={child.name}
                            href={child.url}
                            target="_blank"
                            rel="noreferrer noopener"
                            role="menuitem"
                            onClick={() => setOpenIndex(null)}
                          >
                            <FfIcon name={child.icon as IconName} size={15} />
                            {child.name}
                          </a>
                        ) : (
                          <Link
                            key={child.name}
                            to={child.url}
                            role="menuitem"
                            onClick={() => setOpenIndex(null)}
                          >
                            <FfIcon name={child.icon as IconName} size={15} />
                            {child.name}
                          </Link>
                        ),
                      )}
                    </div>
                  </div>
                );
              })}
            </nav>

            <div className="ff-nav-actions">
              <button
                type="button"
                className="ff-icon-btn"
                aria-label="搜索"
                onClick={onSearch}
              >
                <FfIcon name="search" size={19} />
              </button>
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
          <div
            className="ff-mobile-mask"
            role="presentation"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="ff-mobile-panel" aria-label="移动端导航">
            <div className="ff-mobile-panel-head">
              <span>{navbarTitle}</span>
              <button
                type="button"
                className="ff-icon-btn"
                aria-label="关闭导航菜单"
                onClick={() => setMobileOpen(false)}
              >
                <FfIcon name="close" size={20} />
              </button>
            </div>
            {navLinks.map((link) =>
              link.children?.length ? (
                <div className="ff-mobile-group" key={link.name}>
                  <div className="ff-mobile-group-title">{link.name}</div>
                  {link.children.map((child) =>
                    child.external ? (
                      <a
                        key={child.name}
                        className="ff-mobile-link ff-mobile-sub"
                        href={child.url}
                        target="_blank"
                        rel="noreferrer noopener"
                      >
                        <FfIcon name={child.icon as IconName} size={16} />
                        {child.name}
                      </a>
                    ) : (
                      <Link
                        key={child.name}
                        className={`ff-mobile-link ff-mobile-sub${isLinkActive(child, location.pathname) ? ' is-active' : ''}`}
                        to={child.url}
                      >
                        <FfIcon name={child.icon as IconName} size={16} />
                        {child.name}
                      </Link>
                    ),
                  )}
                </div>
              ) : link.external ? (
                <a
                  key={link.name}
                  className="ff-mobile-link"
                  href={link.url}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  <FfIcon name={link.icon as IconName} size={17} />
                  {link.name}
                </a>
              ) : (
                <Link
                  key={link.name}
                  className={`ff-mobile-link${isLinkActive(link, location.pathname) ? ' is-active' : ''}`}
                  to={link.url}
                >
                  <FfIcon name={link.icon as IconName} size={17} />
                  {link.name}
                </Link>
              ),
            )}
            <div className="ff-mobile-group">
              <div className="ff-mobile-group-title">显示</div>
              <button
                type="button"
                className="ff-mobile-link"
                onClick={() => {
                  onToggleTheme();
                }}
              >
                <FfIcon name={resolvedTheme === 'dark' ? 'sun' : 'moon'} size={17} />
                {resolvedTheme === 'dark' ? '切换到亮色模式' : '切换到暗色模式'}
              </button>
              <button
                type="button"
                className="ff-mobile-link"
                onClick={() => {
                  setMobileOpen(false);
                  onSearch();
                }}
              >
                <FfIcon name="search" size={17} />
                搜索文章
              </button>
            </div>
          </aside>
        </>
      )}
    </>
  );
}
