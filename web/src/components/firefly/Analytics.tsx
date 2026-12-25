import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useSiteConfig } from '../../config/site-context';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    clarity?: (...args: unknown[]) => void;
    umami?: { track?: (event?: string, data?: Record<string, unknown>) => void; trackView?: (url?: string, referrer?: string, title?: string) => void };
    LA?: { init?: (config: Record<string, unknown>) => void };
  }
}

function ensureScript(key: string, src: string, attrs: Record<string, string> = {}): HTMLScriptElement {
  const exist = document.querySelector<HTMLScriptElement>(`script[data-ff-sdk="${key}"]`);
  if (exist) return exist;
  const el = document.createElement('script');
  el.src = src;
  el.async = true;
  el.setAttribute('data-ff-sdk', key);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  document.head.appendChild(el);
  return el;
}

/**
 * 按站点设置的 analytics 模块加载 GA4 / Clarity / Umami（含会话回放参数）/ 51la，
 * 并处理 SPA 路由切换页面浏览上报与 Umami 站外链接点击事件。
 */
export function Analytics() {
  const { theme } = useSiteConfig();
  const cfg = theme.analytics;
  const location = useLocation();
  const gaId = cfg.googleAnalyticsId.trim();
  const clId = cfg.microsoftClarityId.trim();
  const umami = cfg.umamiAnalytics;
  const la = cfg.la51Analytics;

  useEffect(() => {
    if (gaId) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = window.gtag || function gtag(...args: unknown[]) { window.dataLayer?.push(args); };
      window.gtag('js', new Date());
      window.gtag('config', gaId, { send_page_view: false });
      ensureScript('ga4', `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`);
    }
    if (clId) {
      window.clarity = window.clarity || function clarity(...args: unknown[]) {
        const c = window.clarity as unknown as { q?: unknown[] };
        (c.q = c.q || []).push(args);
      };
      ensureScript('clarity', `https://www.clarity.ms/tag/${encodeURIComponent(clId)}`);
    }
    if (umami.websiteId.trim()) {
      const attrs: Record<string, string> = {
        'data-website-id': umami.websiteId.trim(),
        'data-domains': window.location.hostname,
      };
      if (umami.collectWebVitals) attrs['data-performance'] = 'true';
      ensureScript('umami', umami.scriptUrl || 'https://cloud.umami.is/script.js', attrs);
      if (umami.replays.enabled) {
        const repAttrs: Record<string, string> = {
          'data-website-id': umami.websiteId.trim(),
          'data-sample-rate': String(umami.replays.sampleRate),
          'data-mask-level': umami.replays.maskLevel,
          'data-max-duration': String(umami.replays.maxDuration),
        };
        if (umami.replays.blockSelector.trim()) repAttrs['data-block-selector'] = umami.replays.blockSelector.trim();
        ensureScript('umami-replay', umami.replaysScriptUrl || 'https://cloud.umami.is/recorder.js', repAttrs);
      }
    }
    if (la.Id.trim()) {
      const src = la.sdkUrl.trim() || `https://sdk.51.la/js-sdk-pro.min.js?id=${encodeURIComponent(la.Id.trim())}&ck=${encodeURIComponent(la.ck.trim())}`;
      const el = ensureScript('la51', src, la.Id.trim() ? { 'data-51la-id': la.Id.trim(), 'data-51la-ck': la.ck.trim() } : {});
      el.onload = () => {
        try {
          window.LA?.init?.({
            id: la.Id.trim(), ck: la.ck.trim(),
            autoTrack: la.autoTrack, hashMode: la.hashMode, screenRecord: la.screenRecord,
          });
        } catch {
          // SDK 不支持重复 init 时忽略
        }
      };
    }
  }, [
    gaId, clId, la.Id, la.sdkUrl, la.ck, la.autoTrack, la.hashMode, la.screenRecord,
    umami.websiteId, umami.scriptUrl, umami.replaysScriptUrl, umami.collectWebVitals,
    umami.replays.enabled, umami.replays.sampleRate, umami.replays.maskLevel, umami.replays.maxDuration, umami.replays.blockSelector,
  ]);

  // SPA 页面切换时上报虚拟页面浏览。
  useEffect(() => {
    if (gaId) {
      try {
        window.gtag?.('event', 'page_view', {
          page_title: document.title,
          page_location: window.location.href,
          page_path: location.pathname + location.search,
        });
      } catch { /* 第三方脚本不可用时忽略 */ }
    }
    if (umami.websiteId.trim() && window.umami?.track) {
      try {
        window.umami.track('pageview');
      } catch { /* ignore */ }
    }
  }, [location.pathname, location.search, gaId, umami.websiteId]);

  // Umami 站外链接点击追踪（trackOutboundLinks）。
  useEffect(() => {
    if (!umami.websiteId.trim() || !umami.trackOutboundLinks) return undefined;
    const onClick = (event: MouseEvent) => {
      const target = (event.target as HTMLElement | null)?.closest('a');
      if (!target) return;
      const href = target.href;
      if (!href || !/^https?:\/\//i.test(href)) return;
      try {
        if (new URL(href).hostname !== window.location.hostname) {
          window.umami?.track?.('outbound-link', { url: href });
        }
      } catch { /* ignore */ }
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [umami.websiteId, umami.trackOutboundLinks]);

  return null;
}
