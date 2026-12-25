import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import { fetchCommentsConfig } from '../lib/api';
import type { CommentConfig } from '../lib/api';

type MountStatus = 'idle' | 'loading' | 'ready' | 'error';

declare global {
  interface Window {
    Waline?: { init: (options: Record<string, unknown>) => unknown };
    twikoo?: { init: (options: Record<string, unknown>) => Promise<unknown> };
    Artalk?: { init: (options: Record<string, unknown>) => unknown };
    DISQUS?: { reset: (options: { reload: boolean; config?: () => void }) => void };
    disqus_config?: () => void;
  }
}

const WALINE_SRC = 'https://unpkg.com/@waline/client@v3/dist/waline.umd.js';
const TWIKOO_DEFAULT_SRC = 'https://cdn.jsdelivr.net/npm/twikoo@1.7.9/dist/twikoo.min.js';
const ARTALK_DEFAULT_SRC = 'https://cdn.jsdelivr.net/npm/artalk@2/dist/Artalk.js';
const ARTALK_DEFAULT_CSS = 'https://cdn.jsdelivr.net/npm/artalk@2/dist/Artalk.css';

function appendScript(source: string, attributes: Record<string, string> = {}) {
  return new Promise<HTMLScriptElement>((resolve, reject) => {
    const exist = document.querySelector<HTMLScriptElement>(`script[src="${CSS.escape(source)}"]`);
    if (exist) {
      if (exist.dataset.loaded === '1') {
        resolve(exist);
        return;
      }
      exist.addEventListener('load', () => resolve(exist), { once: true });
      exist.addEventListener('error', () => reject(new Error(`无法加载 ${source}`)), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = source;
    script.async = true;
    for (const [key, value] of Object.entries(attributes)) script.setAttribute(key, value);
    script.addEventListener('load', () => { script.dataset.loaded = '1'; resolve(script); }, { once: true });
    script.addEventListener('error', () => reject(new Error(`无法加载 ${source}`)), { once: true });
    document.body.appendChild(script);
  });
}

function appendStylesheet(href: string): HTMLLinkElement {
  const exist = document.querySelector<HTMLLinkElement>(`link[href="${CSS.escape(href)}"]`);
  if (exist) return exist;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  link.setAttribute('data-ff-comment-css', href);
  document.head.appendChild(link);
  return link;
}

/** 返回缺失的必填配置项，空数组代表可以挂载。 */
export function missingFields(config: CommentConfig): string[] {
  switch (config.provider) {
    case 'waline':
      return config.waline.serverURL ? [] : ['Waline 服务地址'];
    case 'twikoo':
      return config.twikoo.envId ? [] : ['Twikoo 环境地址'];
    case 'giscus':
      return [
        config.giscus.repo ? '' : '仓库',
        config.giscus.repoId ? '' : '仓库 ID',
        config.giscus.category ? '' : '分类',
        config.giscus.categoryId ? '' : '分类 ID',
      ].filter(Boolean);
    case 'disqus':
      return config.disqus.shortname ? [] : ['Disqus shortname'];
    case 'artalk':
      return config.artalk?.server ? [] : ['Artalk 服务地址'];
    default:
      return [];
  }
}

export function CommentSection({
  slug,
  forceEnabled,
  pagePath,
}: {
  slug?: string;
  forceEnabled?: boolean;
  pagePath?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<MountStatus>('idle');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const configQuery = useQuery({
    queryKey: ['public', 'comments-config'],
    queryFn: fetchCommentsConfig,
    staleTime: 5 * 60 * 1000,
  });
  const config = configQuery.data;
  const missing = config ? missingFields(config) : [];
  const enabled = forceEnabled ?? config?.enabled;
  const active = Boolean(enabled) && config?.provider !== 'none' && missing.length === 0;
  const path = pagePath || `/posts/${slug || ''}`;

  useEffect(() => {
    const element = containerRef.current;
    if (!element || !config || !active) return undefined;
    let cancelled = false;
    const links: HTMLLinkElement[] = [];
    element.innerHTML = '';
    setStatus('loading');
    setError('');

    const mount = async () => {
      switch (config.provider) {
        case 'waline': {
          if (!window.Waline) await appendScript(WALINE_SRC);
          if (cancelled) return;
          window.Waline?.init({
            el: element,
            serverURL: config.waline.serverURL,
            path,
            lang: config.waline.lang || 'zh-CN',
            login: config.waline.login || 'enable',
            emoji: config.waline.emoji?.length ? config.waline.emoji : undefined,
            requiredMeta: ['nick'],
          });
          break;
        }
        case 'twikoo': {
          const src = (config.twikoo.jsUrl || '').trim() || TWIKOO_DEFAULT_SRC;
          const css = (config.twikoo.cssUrl || '').trim();
          if (css) links.push(appendStylesheet(css));
          if (!window.twikoo) await appendScript(src);
          if (cancelled) return;
          await window.twikoo?.init({
            envId: config.twikoo.envId, el: element, path,
            lang: config.twikoo.lang || 'zh-CN',
          });
          break;
        }
        case 'giscus': {
          const holder = document.createElement('div');
          holder.className = 'giscus';
          element.appendChild(holder);
          const script = document.createElement('script');
          script.src = 'https://giscus.app/client.js';
          script.async = true;
          script.crossOrigin = 'anonymous';
          const attrs: Record<string, string> = {
            'data-repo': config.giscus.repo || '',
            'data-repo-id': config.giscus.repoId || '',
            'data-category': config.giscus.category || '',
            'data-category-id': config.giscus.categoryId || '',
            'data-mapping': config.giscus.mapping || 'pathname',
            'data-strict': config.giscus.strict || '0',
            'data-reactions-enabled': config.giscus.reactionsEnabled || '1',
            'data-emit-metadata': config.giscus.emitMetadata || '0',
            'data-input-position': config.giscus.inputPosition || 'bottom',
            'data-theme': 'preferred_color_scheme',
            'data-lang': config.giscus.lang || 'zh-CN',
            'data-loading': config.giscus.loading || 'lazy',
          };
          for (const [k, v] of Object.entries(attrs)) script.setAttribute(k, v);
          await new Promise<void>((resolve, reject) => {
            script.addEventListener('load', () => resolve(), { once: true });
            script.addEventListener('error', () => reject(new Error('无法加载 Giscus 脚本')), { once: true });
            holder.appendChild(script);
          });
          break;
        }
        case 'disqus': {
          const thread = document.createElement('div');
          thread.id = 'disqus_thread';
          element.appendChild(thread);
          window.disqus_config = function disqusConfig() {
            const scope = this as unknown as { page: { url: string; identifier: string } };
            scope.page.url = window.location.href;
            scope.page.identifier = path;
          };
          if (window.DISQUS) {
            window.DISQUS.reset({ reload: true, config: window.disqus_config });
          } else {
            await appendScript(`https://${config.disqus.shortname}.disqus.com/embed.js`, {
              'data-timestamp': String(Date.now()),
            });
          }
          break;
        }
        case 'artalk': {
          if (!config.artalk) return;
          const css = (config.artalk.cssUrl || '').trim() || ARTALK_DEFAULT_CSS;
          const js = (config.artalk.jsUrl || '').trim() || ARTALK_DEFAULT_SRC;
          links.push(appendStylesheet(css));
          if (!window.Artalk) await appendScript(js);
          if (cancelled) return;
          window.Artalk?.init({
            el: element,
            server: config.artalk.server,
            site: '',
            path,
            pageKey: path,
            pageTitle: document.title,
            locale: config.artalk.locale || 'zh-CN',
          });
          break;
        }
        default:
          return;
      }
      if (!cancelled) setStatus('ready');
    };

    mount().catch((reason: unknown) => {
      if (cancelled) return;
      setStatus('error');
      setError(reason instanceof Error ? reason.message : '评论组件加载失败');
    });

    return () => {
      cancelled = true;
      element.innerHTML = '';
      // 仅清理本次挂载额外创建的自定义 CSS（默认共享 CDN 样式保留无害）
      links.forEach((l) => {
        if (l.getAttribute('data-ff-comment-css')) l.remove();
      });
    };
  }, [active, config, path, attempt]);

  if (configQuery.isLoading) {
    return <p className="ff-comments-hint">正在读取评论配置…</p>;
  }
  if (configQuery.isError) {
    return <p className="ff-comments-hint">评论配置加载失败，请稍后刷新页面。</p>;
  }
  if (!enabled || !config || config.provider === 'none') {
    return <p className="ff-comments-hint">本站暂未启用评论。</p>;
  }
  if (missing.length > 0) {
    return <p className="ff-comments-hint">评论尚未配置完整，缺少：{missing.join('、')}。</p>;
  }

  return (
    <div className="ff-comments-sdk">
      {status === 'loading' && <p className="ff-comments-hint">正在加载评论组件…</p>}
      {status === 'error' && (
        <p className="ff-comments-hint" role="alert">
          {error}
          <button type="button" className="ff-comments-retry" onClick={() => setAttempt((value) => value + 1)}>重试</button>
        </p>
      )}
      <div ref={containerRef} className="ff-comments-mount" aria-live="polite" />
    </div>
  );
}
