export interface PageMeta {
  title?: string;
  description?: string;
  image?: string;
  url?: string;
  type?: string;
  keywords?: string;
}

function absoluteURL(value?: string | null) {
  if (!value) return '';
  try {
    return new URL(value, window.location.origin).toString();
  } catch {
    return value;
  }
}

function setMeta(attribute: 'name' | 'property', key: string, content?: string) {
  const selector = `meta[${attribute}="${key}"]`;
  const existing = document.head.querySelector<HTMLMetaElement>(selector);
  if (!content) {
    existing?.remove();
    return;
  }
  const node = existing ?? document.createElement('meta');
  node.setAttribute(attribute, key);
  node.setAttribute('content', content);
  if (!existing) document.head.appendChild(node);
}

/**
 * 同步页面的描述与社交分享信息。SPA 切页不会重载 head，所以每次路由变化
 * 都需要覆盖或移除上一次写入的标签。
 */
export function applyPageMeta(meta: PageMeta) {
  const title = meta.title?.trim() || '';
  const description = meta.description?.trim() || '';
  const image = absoluteURL(meta.image);
  const url = absoluteURL(meta.url || window.location.href);

  setMeta('name', 'description', description);
  setMeta('name', 'keywords', meta.keywords || '');
  setMeta('property', 'og:title', title);
  setMeta('property', 'og:description', description);
  setMeta('property', 'og:type', meta.type || 'website');
  setMeta('property', 'og:url', url);
  setMeta('property', 'og:image', image);
  setMeta('name', 'twitter:card', image ? 'summary_large_image' : 'summary');
  setMeta('name', 'twitter:title', title);
  setMeta('name', 'twitter:description', description);
  setMeta('name', 'twitter:image', image);
}
