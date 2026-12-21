import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { blogApi } from '../../api/blog';
import { footerConfig, siteConfig } from '../../config/firefly';

export function Footer() {
  const settingsQuery = useQuery({
    queryKey: ['public', 'settings'],
    queryFn: blogApi.settings,
    staleTime: 5 * 60 * 1000,
  });
  const siteName = settingsQuery.data?.site_name || siteConfig.title;
  const year = new Date().getFullYear();

  return (
    <footer className="ff-footer">
      <div className="ff-footer-divider" />
      <div className="ff-footer-inner">
        <div>
          © {year} {footerConfig.copyrightName}. All Rights Reserved.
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
        <div className="ff-footer-powered">
          {siteName} · {footerConfig.poweredBy}
        </div>
      </div>
    </footer>
  );
}
