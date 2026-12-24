import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import { blogApi } from '../api/blog';
import type { CommentConfig } from '../lib/api';

type MountStatus = 'idle' | 'loading' | 'ready' | 'error';

declare global {
  interface Window {
    Waline?: { init: (options: Record<string, unknown>) => unknown };
    twikoo?: { init: (options: Record<string, unknown>) => Promise<unknown> };
    DISQUS?: { reset: (options: { reload: boolean; config?: () => void }) => void };
    disqus_config?: () => void;
  }
}

const WALINE_SRC = 'https://unpkg.com/@waline/client@v3/dist/waline.umd.js';
const TWIKOO_SRC = 'https://cdn.jsdelivr.net/npm/twikoo@1.6.44/dist/twikoo.min.js';

function appendScript(source: string, attributes: Record<string, string> = {}) {
  return new Promise<HTMLScriptElement>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = source;
    script.async = true;
    script.defer = true;
    for (const [key, value] of Object.entries(attributes)) script.setAttribute(key, value);
    script.addEventListener('load', () => resolve(script));
    script.addEventListener('error', () => reject(new Error(`无法加载 ${source}`)));
    document.body.appendChild(script);
  });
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
    default:
      return [];
  }
}

export function CommentSection({ slug }: { slug: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<MountStatus>('idle');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const configQuery = useQuery({
    queryKey: ['public', 'comments-config'],
    queryFn: blogApi.commentsConfig,
    staleTime: 5 * 60 * 1000,
  });
  const config = configQuery.data;
  const missing = config ? missingFields(config) : [];
  const active = Boolean(config?.enabled) && config?.provider !== 'none' && missing.length === 0;
  const path = `/posts/${slug}`;

  useEffect(() => {
    const element = containerRef.current;
    if (!element || !config || !active) return;
    let cancelled = false;
    const scripts: HTMLScriptElement[] = [];
    element.innerHTML = '';
    setStatus('loading');
    setError('');

    const mount = async () => {
      switch (config.provider) {
        case 'waline': {
          if (!window.Waline) scripts.push(await appendScript(WALINE_SRC));
          if (cancelled) return;
          window.Waline?.init({
            el: element,
            serverURL: config.waline.serverURL,
            path,
            lang: 'zh-CN',
            requiredMeta: ['nick'],
          });
          break;
        }
        case 'twikoo': {
          if (!window.twikoo) scripts.push(await appendScript(TWIKOO_SRC));
          if (cancelled) return;
          await window.twikoo?.init({ envId: config.twikoo.envId, el: element, path });
          break;
        }
        case 'giscus': {
          const holder = document.createElement('div');
          holder.className = 'giscus';
          element.appendChild(holder);
          const script = await appendScript('https://giscus.app/client.js', {
            'data-repo': config.giscus.repo || '',
            'data-repo-id': config.giscus.repoId || '',
            'data-category': config.giscus.category || '',
            'data-category-id': config.giscus.categoryId || '',
            'data-mapping': config.giscus.mapping || 'pathname',
            'data-strict': '0',
            'data-reactions-enabled': '1',
            'data-emit-metadata': '0',
            'data-input-position': 'bottom',
            'data-theme': 'preferred_color_scheme',
            'data-lang': config.giscus.lang || 'zh-CN',
            'data-loading': 'lazy',
            crossorigin: 'anonymous',
          });
          scripts.push(script);
          holder.appendChild(script);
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
            scripts.push(await appendScript(`https://${config.disqus.shortname}.disqus.com/embed.js`, {
              'data-timestamp': String(Date.now()),
            }));
          }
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
      for (const script of scripts) script.remove();
      element.innerHTML = '';
    };
  }, [active, config, path, attempt]);

  if (configQuery.isLoading) {
    return <p className="ff-comments-hint">正在读取评论配置…</p>;
  }
  if (configQuery.isError) {
    return <p className="ff-comments-hint">评论配置加载失败，请稍后刷新页面。</p>;
  }
  if (!config?.enabled || config.provider === 'none') {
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
