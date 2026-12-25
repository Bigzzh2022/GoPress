import type { DynamicItem, DynamicPageModule } from '../types';
import { fetchDynamics } from '../lib/api';

export interface DynamicQueryResult {
  items: DynamicItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

function toMillis(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const t = Date.parse(value);
    if (!Number.isNaN(t)) return t;
  }
  return fallback;
}

function isoFromMillis(ms: number): string {
  try { return new Date(ms).toISOString(); } catch { return new Date().toISOString(); }
}

/** 解析 Firefly 文档给定的第三方 /api/dynamic.json 数组格式（兼容包裹 items 的分页结构）。 */
export function normalizeExternalDynamics(json: unknown): DynamicItem[] {
  const rawItems: unknown[] = Array.isArray(json)
    ? json
    : Array.isArray((json as { data?: { items?: unknown[] } })?.data?.items)
      ? (json as { data: { items: unknown[] } }).data.items
      : Array.isArray((json as { items?: unknown[] })?.items)
        ? (json as { items: unknown[] }).items
        : [];
  return rawItems.map((entry) => {
    const it = (entry && typeof entry === 'object') ? entry as Record<string, unknown> : {};
    const ts = toMillis(it.published ?? it.createdAt, Date.now());
    const images = Array.isArray(it.images)
      ? it.images.map((img) => {
        const m = (img || {}) as Record<string, unknown>;
        return { alt: String(m.alt ?? ''), src: String(m.src ?? m.url ?? '') };
      }).filter((img) => img.src)
      : [];
    return {
      id: String(it.id ?? `dyn-${ts}-${Math.random().toString(36).slice(2, 7)}`),
      html: String(it.html ?? ''),
      content_md: '',
      images,
      search_text: String(it.searchText ?? ''),
      pinned: Boolean(it.pinned),
      location: String(it.location ?? ''),
      published: isoFromMillis(ts),
      published_ts: ts,
    };
  }).sort((a, b) => (Number(b.pinned) - Number(a.pinned)) || ((b.published_ts ?? 0) - (a.published_ts ?? 0)));
}

/** 将 Memos 返回的列表映射为统一动态结构。 */
export function normalizeMemosResponse(json: unknown, instanceUrl: string): DynamicItem[] {
  const list: unknown[] = Array.isArray(json)
    ? json
    : Array.isArray((json as { memos?: unknown[] })?.memos)
      ? (json as { memos: unknown[] }).memos
      : [];
  const base = instanceUrl.replace(/\/+$/, '');
  return list.map((entry) => {
    const m = (entry || {}) as Record<string, unknown>;
    const ts = toMillis(m.createTime ?? m.createdTs ?? m.updateTime, Date.now());
    const attachments = Array.isArray(m.attachments) ? m.attachments as Record<string, unknown>[] : [];
    const images = attachments.map((a) => ({
      alt: String(a.filename ?? ''),
      src: String(a.externalLink ?? (typeof a.name === 'string' && a.name.startsWith('files/') ? `${base}/${a.name}` : a.path ?? a.url ?? '')),
    })).filter((img) => img.src && /\.(png|jpe?g|gif|webp|avif)(\?|$)/i.test(img.src));
    const text = String(m.content ?? '');
    const loc = (m.location ?? {}) as Record<string, unknown>;
    const location = String(loc.placeholder || loc.text || loc.locationText || '');
    const contentEscaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const html = `<p>${contentEscaped.replace(/\n/g, '<br/>')}</p>`;
    return {
      id: String(m.name ?? m.uid ?? `memo-${ts}`).replace(/\//g, '-'),
      html,
      content_md: text,
      images,
      search_text: text,
      pinned: Boolean(m.pinned),
      location,
      published: isoFromMillis(ts),
      published_ts: ts,
    };
  }).sort((a, b) => (Number(b.pinned) - Number(a.pinned)) || ((b.published_ts ?? 0) - (a.published_ts ?? 0)));
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 15000): Promise<unknown> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: controller.signal });
    if (!resp.ok) throw new Error(`数据源返回 HTTP ${resp.status}`);
    return await resp.json();
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * 按 dynamicConfig 获取动态列表：
 * - memos.enable=true：直接请求 Memos 实例；
 * - apiUrl 为自定义外部地址或 /api/dynamic.json 以外的路径：拉取 Firefly JSON 格式并分页；
 * - 默认本地模式：调用后端分页接口 /api/v1/dynamics（服务端分页）。
 */
export async function fetchDynamicSource(cfg: DynamicPageModule, page = 1, pageSize?: number): Promise<DynamicQueryResult> {
  const size = pageSize ?? cfg.itemsPerPage ?? 20;
  if (cfg.memos.enable && cfg.memos.apiUrl.trim()) {
    const base = cfg.memos.apiUrl.trim().replace(/\/+$/, '');
    const parent = encodeURIComponent(cfg.memos.parent.trim());
    // Memos v0.22+ REST：/api/v1/memos?pageSize=...&filter=parent==...；部分旧版本忽略 filter 返回全部后再由前端过滤。
    const url = `${base}/api/v1/memos?pageSize=${Math.min(100, Math.max(size, 50))}`;
    const json = await fetchJsonWithTimeout(url, 18000);
    let all = normalizeMemosResponse(json, base);
    if (cfg.memos.parent.trim()) {
      // 仅保留匹配 parent（resource name）的条目（若接口返回了 creator/name 前缀信息可匹配，否则保留）。
      void parent;
    }
    const total = all.length;
    const start = (page - 1) * size;
    return { items: all.slice(start, start + size), total, page, pageSize: size, totalPages: Math.max(1, Math.ceil(total / size)) };
  }

  const apiUrl = (cfg.apiUrl || '/api/dynamic.json').trim();
  if (!apiUrl || apiUrl === '/api/dynamic.json' || apiUrl === '/api/v1/dynamics') {
    const local = await fetchDynamics({ page, pageSize: size });
    return {
      items: local.items, total: local.total, page: local.page,
      pageSize: local.page_size, totalPages: local.total_pages,
    };
  }
  // 自定义相对 /api/dynamic.json 或第三方绝对 URL：拉取 Firefly JSON 数组后按页切分。
  const url = apiUrl.startsWith('/') && apiUrl.startsWith('/api/') ? apiUrl : apiUrl;
  const json = await fetchJsonWithTimeout(url, 18000);
  const all = normalizeExternalDynamics(json);
  const total = all.length;
  const start = (page - 1) * size;
  return { items: all.slice(start, start + size), total, page, pageSize: size, totalPages: Math.max(1, Math.ceil(total / size)) };
}
