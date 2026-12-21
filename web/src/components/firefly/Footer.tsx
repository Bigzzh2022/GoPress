import { Link } from 'react-router-dom';
import { useSiteConfig } from '../../config/site-context';

export function Footer() {
  const { settings, theme, siteName, copyrightName } = useSiteConfig();
  const year = new Date().getFullYear();
  const tagline = settings?.footer_text || `${siteName} · ${theme.powered_by}`;

  return (
    <footer className="ff-footer">
      <div className="ff-footer-divider" />
      <div className="ff-footer-inner">
        <div>
          © {year} {copyrightName}. All Rights Reserved.
        </div>
        <div>
          <Link to="/archive">归档</Link>
          <span aria-hidden="true"> / </span>
          <Link to="/categories">分类</Link>
          <span aria-hidden="true"> / </span>
          <Link to="/tags">标签</Link>
          <span aria-hidden="true"> / </span>
          <Link to="/about">关于</Link>
        </div>
        <div className="ff-footer-powered">{tagline}</div>
      </div>
    </footer>
  );
}
