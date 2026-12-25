import { lazy, Suspense, type ReactNode } from 'react';
import { useSiteConfig } from '../config/site-context';
import { isFeatureOn } from '../utils/features';
import type { SiteFeatureKey } from '../types';

const NotFoundPage = lazy(() => import('../pages/public/NotFoundPage'));

/** 在公开布局内按控制端开关拦截已关闭的页面；配置未就绪前不渲染页面或触发其数据请求。 */
export function FeatureGate({ feature, children }: { feature: SiteFeatureKey; children: ReactNode }) {
  const { theme, ready } = useSiteConfig();
  if (!ready) {
    return <div className="ff-card" style={{ padding: '3rem 1.5rem', textAlign: 'center' }} role="status">正在读取站点配置…</div>;
  }
  if (!isFeatureOn(theme.features, feature)) {
    return <Suspense fallback={<div className="ff-card" style={{ padding: '2rem' }} />}><NotFoundPage /></Suspense>;
  }
  return <>{children}</>;
}
