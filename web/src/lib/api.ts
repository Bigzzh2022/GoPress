import axios from 'axios';
import { z } from 'zod';

import { defaultThemeConfig } from '../config/firefly';
import type {
  ArchivePost,
  ArchiveYear,
  Category,
  CommentItem,
  CommentList,
  CommentPayload,
  Paginated,
  PostDetail,
  PostQuery,
  PostSummary,
  PublicUser,
  SiteSettings,
  Tag,
  ThemeConfig,
  ThemeNavLink,
  ThemeMode,
} from '../types';

const baseURL = (import.meta.env?.VITE_API_BASE as string | undefined) ?? '/api/v1';

const http = axios.create({ baseURL, timeout: 15000 });

export class ApiError extends Error {
  readonly code: number;
  readonly status: number;

  constructor(message: string, code = 10008, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
  }
}

http.interceptors.response.use(
  (response) => {
    const body = response.data as { code?: number; message?: string; data?: unknown } | undefined;
    if (body && typeof body === 'object' && typeof body.code === 'number') {
      if (body.code !== 0) {
        throw new ApiError(body.message || '请求未能完成', body.code, response.status);
      }
      return body.data as never;
    }
    return response.data as never;
  },
  (error: unknown) => {
    if (error instanceof ApiError) throw error;
    if (axios.isAxiosError(error)) {
      const body = error.response?.data as { code?: number; message?: string } | undefined;
      throw new ApiError(
        body?.message || error.message || '网络异常，请稍后重试',
        body?.code ?? 10008,
        error.response?.status ?? 0,
      );
    }
    throw error;
  },
);

async function get<T>(url: string, params?: Record<string, unknown>): Promise<T> {
  return (await http.get(url, { params })) as unknown as T;
}

const termSchema = z.object({ name: z.string(), count: z.number().default(0), url: z.string().optional() });

const postSchema = z.object({
  id: z.union([z.string(), z.number()]).optional(),
  slug: z.string(),
  title: z.string(),
  description: z.string().optional(),
  contentHtml: z.string().optional(),
  contentRaw: z.string().optional(),
  published: z.string().nullable().optional(),
  updated: z.string().optional(),
  image: z.string().optional(),
  category: z.string().optional(),
  tags: z.array(z.string()).optional(),
  pinned: z.boolean().optional(),
  draft: z.boolean().optional(),
  lang: z.string().optional(),
  wordCount: z.number().optional(),
  readMinutes: z.number().optional(),
  prev: z.object({ slug: z.string(), title: z.string() }).nullable().optional(),
  next: z.object({ slug: z.string(), title: z.string() }).nullable().optional(),
  relatedPosts: z.array(z.unknown()).optional(),
  encrypted: z.boolean().optional(),
});

const pageSchema = z.object({
  items: z.array(z.unknown()),
  total: z.number(),
  page: z.number(),
  pageSize: z.number(),
});

type RawPost = z.infer<typeof postSchema>;

function identityOf(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}-]+/gu, '')
    .replace(/-+/g, '-');
}

function toCategory(name?: string): Category | null {
  if (!name) return null;
  return {
    id: identityOf(name), name, slug: slugify(name), description: '',
    post_count: 0, created_at: '',
  };
}

function toTag(name: string, count = 0): Tag {
  return { id: identityOf(name), name, slug: slugify(name), post_count: count, created_at: '' };
}

const author: PublicUser = { id: 1, name: 'Firefly', avatar: '', bio: '' };

export function adaptSummary(raw: RawPost): PostSummary {
  const published = raw.published || new Date().toISOString();
  return {
    id: identityOf(raw.slug),
    title: raw.title,
    slug: raw.slug,
    excerpt: raw.description || '',
    cover_image: raw.image || '',
    word_count: raw.wordCount ?? 0,
    reading_minutes: raw.readMinutes ?? 0,
    status: raw.draft ? 'draft' : 'published',
    category_id: raw.category ? identityOf(raw.category) : null,
    category: toCategory(raw.category),
    tags: (raw.tags || []).map((tag) => toTag(tag)),
    author,
    published_at: raw.published ?? null,
    deleted_at: null,
    created_at: published,
    updated_at: raw.updated || published,
  };
}

export function adaptDetail(raw: RawPost): PostDetail {
  return {
    ...adaptSummary(raw),
    content_md: raw.contentRaw || '',
    content_html: raw.contentHtml || '',
    prev: raw.prev ?? null,
    next: raw.next ?? null,
  };
}

// 供后台数据层复用同一套校验与映射逻辑。
export function parsePostSummary(raw: unknown): PostSummary {
  return adaptSummary(postSchema.parse(raw));
}

export function parsePostDetail(raw: unknown): PostDetail {
  return adaptDetail(postSchema.parse(raw));
}

export function parsePostPage(raw: unknown): { items: unknown[]; total: number; page: number; pageSize: number } {
  return pageSchema.parse(raw);
}

export async function fetchPosts(query: PostQuery): Promise<Paginated<PostSummary>> {
  const page = query.page ?? 1;
  const pageSize = query.page_size ?? 10;
  const payload = pageSchema.parse(await get('/posts', {
    page,
    pageSize,
    search: query.keyword || undefined,
    category: query.category || undefined,
    tag: query.tag || undefined,
  }));
  const items = payload.items.map((item) => adaptSummary(postSchema.parse(item)));
  return {
    items,
    total: payload.total,
    page: payload.page,
    page_size: payload.pageSize,
    total_pages: Math.max(1, Math.ceil(payload.total / Math.max(1, payload.pageSize))),
  };
}

export async function fetchPost(slug: string): Promise<PostDetail> {
  return adaptDetail(postSchema.parse(await get(`/posts/${encodeURIComponent(slug)}`)));
}

export async function fetchRelated(slug: string): Promise<PostSummary[]> {
  const raw = postSchema.parse(await get(`/posts/${encodeURIComponent(slug)}`));
  return (raw.relatedPosts || []).map((item) => adaptSummary(postSchema.parse(item)));
}

export async function fetchCategories(): Promise<Category[]> {
  const items = z.array(termSchema).parse(await get('/categories'));
  return items.map((item) => ({
    id: identityOf(item.name), name: item.name, slug: slugify(item.name),
    description: '', post_count: item.count, created_at: '',
  }));
}

export async function fetchTags(): Promise<Tag[]> {
  const items = z.array(termSchema).parse(await get('/tags'));
  return items.map((item) => toTag(item.name, item.count));
}

const metaSchema = z.object({
  slug: z.string(),
  title: z.string(),
  published: z.string().nullable().optional(),
  category: z.string().optional(),
  tags: z.array(z.string()).optional(),
});

export async function fetchArchives(): Promise<ArchiveYear[]> {
  const items = z.array(metaSchema).parse(await get('/public/post-meta'));
  const groups = new Map<number, ArchivePost[]>();
  for (const item of items) {
    if (!item.published) continue;
    const year = new Date(item.published).getFullYear();
    const posts = groups.get(year) ?? [];
    posts.push({
      slug: item.slug,
      title: item.title,
      published_at: item.published,
      category: toCategory(item.category),
      tags: (item.tags || []).map((tag) => toTag(tag)),
    });
    groups.set(year, posts);
  }
  return [...groups.entries()]
    .sort((left, right) => right[0] - left[0])
    .map(([year, posts]) => ({ year, count: posts.length, posts }));
}

const configSchema = z.record(z.string(), z.unknown());

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}
function asNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}
function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

let configPromise: Promise<Record<string, unknown>> | null = null;

function loadConfigs(): Promise<Record<string, unknown>> {
  if (!configPromise) {
    configPromise = get<Record<string, unknown>>('/public/configs').catch((error) => {
      configPromise = null;
      throw error;
    });
  }
  return configPromise;
}

export function adaptSettings(configs: Record<string, unknown>): SiteSettings {
  const site = asObject(configs.site);
  const profile = asObject(configs.profile);
  const navbar = asObject(configs.navbar);
  const sidebar = asObject(configs.sidebar);
  const wallpaper = asObject(configs.backgroundWallpaper);
  const announcement = asObject(configs.announcement);
  const display = asObject(configs.displaySettings);
  const comment = asObject(configs.comment);
  const links = asArray(profile.links).map(asObject);

  const navLinks: ThemeNavLink[] = asArray(navbar.links).map(asObject).map((link) => {
    const url = asString(link.url, '/');
    return {
      name: asString(link.name, '链接'),
      url,
      icon: asString(link.icon, 'link'),
      external: asBoolean(link.external, /^https?:\/\//.test(url)),
    };
  });

  const theme: ThemeConfig = {
    ...defaultThemeConfig,
    theme_hue: asNumber(display.hue, defaultThemeConfig.theme_hue),
    default_mode: asString(display.theme, defaultThemeConfig.default_mode) as ThemeMode,
    site_start_date: asString(site.startDate, defaultThemeConfig.site_start_date),
    navbar_title: asString(navbar.title, asString(site.title, defaultThemeConfig.navbar_title)),
    posts_per_page: asNumber(display.postsPerPage, defaultThemeConfig.posts_per_page),
    sidebar_enabled: asBoolean(sidebar.enable, defaultThemeConfig.sidebar_enabled),
    sidebar_position: asString(sidebar.position, defaultThemeConfig.sidebar_position) as ThemeConfig['sidebar_position'],
    comments_enabled: asBoolean(comment.enabled, defaultThemeConfig.comments_enabled),
    nav_links: navLinks.length > 0 ? navLinks : defaultThemeConfig.nav_links,
    banner: {
      ...defaultThemeConfig.banner,
      desktop: asArray(wallpaper.desktop).filter((item): item is string => typeof item === 'string'),
      mobile: asArray(wallpaper.mobile).filter((item): item is string => typeof item === 'string'),
      title: asString(site.title, defaultThemeConfig.banner.title),
      subtitles: [asString(site.subtitle)].filter(Boolean),
    },
    announcement: {
      ...defaultThemeConfig.announcement,
      enable: asBoolean(announcement.enable, defaultThemeConfig.announcement.enable),
      title: asString(announcement.title, defaultThemeConfig.announcement.title),
      content: asString(announcement.content, defaultThemeConfig.announcement.content),
    },
  };

  const mailLink = links.find((link) => asString(link.icon) === 'mail');
  const contactEmail = mailLink ? asString(mailLink.url).replace(/^mailto:/, '') : '';

  return {
    site_name: asString(site.title, 'Firefly'),
    site_tagline: asString(site.subtitle, ''),
    site_description: asString(site.description, ''),
    footer_text: '',
    contact_email: contactEmail,
    theme,
  };
}

export async function fetchSettings(): Promise<SiteSettings> {
  return adaptSettings(configSchema.parse(await loadConfigs()));
}

export async function fetchProfile(): Promise<PublicUser> {
  const configs = configSchema.parse(await loadConfigs());
  const profile = asObject(configs.profile);
  return {
    id: 1,
    name: asString(profile.name, 'Firefly'),
    avatar: asString(profile.avatar, ''),
    bio: asString(profile.bio, ''),
  };
}

export async function fetchComments(slug: string, params?: { page?: number; page_size?: number }): Promise<CommentList> {
  void slug;
  const page = params?.page ?? 1;
  const pageSize = params?.page_size ?? 20;
  return {
    items: [], total: 0, comment_count: 0, page, page_size: pageSize, total_pages: 0,
  };
}

// 评论由第三方服务承载，前端只读取提供方配置并挂载对应 SDK。
export interface CommentConfig {
  enabled: boolean;
  provider: 'none' | 'waline' | 'twikoo' | 'giscus' | 'disqus' | string;
  waline: { serverURL?: string };
  twikoo: { envId?: string };
  giscus: {
    repo?: string; repoId?: string; category?: string; categoryId?: string;
    mapping?: string; lang?: string;
  };
  disqus: { shortname?: string };
}

const commentConfigSchema = z.object({
  enabled: z.boolean().optional(),
  provider: z.string().optional(),
  waline: z.unknown().optional(),
  twikoo: z.unknown().optional(),
  giscus: z.unknown().optional(),
  disqus: z.unknown().optional(),
});

export async function fetchCommentsConfig(): Promise<CommentConfig> {
  const raw = commentConfigSchema.parse(await get('/comments/config'));
  const read = (value: unknown, key: string): string => {
    const object = value && typeof value === 'object' ? value as Record<string, unknown> : {};
    const field = object[key];
    return typeof field === 'string' ? field : '';
  };
  return {
    enabled: raw.enabled === true,
    provider: raw.provider ?? 'none',
    waline: { serverURL: read(raw.waline, 'serverURL') },
    twikoo: { envId: read(raw.twikoo, 'envId') },
    giscus: {
      repo: read(raw.giscus, 'repo'),
      repoId: read(raw.giscus, 'repoId'),
      category: read(raw.giscus, 'category'),
      categoryId: read(raw.giscus, 'categoryId'),
      mapping: read(raw.giscus, 'mapping') || 'pathname',
      lang: read(raw.giscus, 'lang') || 'zh-CN',
    },
    disqus: { shortname: read(raw.disqus, 'shortname') },
  };
}

export async function createComment(slug: string, payload: CommentPayload): Promise<CommentItem> {
  // 评论由第三方服务（Waline/Twikoo/Giscus/Disqus）承载，后端不存储评论。
  void slug;
  void payload;
  throw new ApiError('评论由第三方服务承载，请先在站点设置中配置评论提供方', 10001, 400);
}

export { http };
