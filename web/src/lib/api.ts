import axios from 'axios';
import { z } from 'zod';

import { defaultThemeConfig } from '../config/firefly';
import type {
  AlbumItem,
  ArchivePost,
  ArchiveYear,
  BilibiliItem,
  Category,
  CollectionItem,
  CommentProvider,
  CommentSettings,
  DynamicItem,
  FriendItem,
  IntegrationResponse,
  Paginated,
  PhotoItem,
  PostDetail,
  PostQuery,
  PostSummary,
  ProjectItem,
  PublicUser,
  SeriesGroup,
  SiteFeatures,
  SiteSettings,
  Tag,
  ThemeConfig,
  ThemeMode,
} from '../types';
import {
  adaptDisplayPanelConfig,
  adaptExtraThemeModules,
  adaptImmersiveReading,
  adaptPageModules,
  asArray,
  asBoolean,
  asEnum,
  asNumber,
  asObject,
  asString,
  mapNavLinks,
  mapWidgets,
  serializeDisplayPanelConfig,
  serializeExtraThemeModules,
  serializeNavLink,
  serializePageModules,
  serializeWidget,
  stringArray,
} from './module-mappers';

const baseURL = (import.meta.env?.VITE_API_BASE as string | undefined) ?? '/api/v1';

const http = axios.create({ baseURL, timeout: 20000 });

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

async function get<T>(url: string, params?: Record<string, unknown>, timeout?: number): Promise<T> {
  return (await http.get(url, { params, ...(timeout ? { timeout } : {}) })) as unknown as T;
}

const termSchema = z.object({ name: z.string(), count: z.number().default(0), url: z.string().optional() });

const adminCategorySchema = z.object({
  id: z.number(), name: z.string(), slug: z.string(), description: z.string().default(''),
  post_count: z.number().default(0), reference_count: z.number().optional(),
  created_at: z.string().default(''), updated_at: z.string().optional(),
});

const adminTagSchema = z.object({
  id: z.number(), name: z.string(), slug: z.string(), description: z.string().optional(),
  post_count: z.number().default(0), reference_count: z.number().optional(),
  created_at: z.string().default(''), updated_at: z.string().optional(),
});

export function parseAdminCategories(raw: unknown): Category[] {
  return z.array(adminCategorySchema).parse(raw);
}

export function parseAdminTags(raw: unknown): Tag[] {
  return z.array(adminTagSchema).parse(raw);
}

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
  comment: z.boolean().nullable().optional(),
  pinned: z.boolean().optional(),
  draft: z.boolean().optional(),
  lang: z.string().optional(),
  wordCount: z.number().optional(),
  readMinutes: z.number().optional(),
  prev: z.object({ slug: z.string(), title: z.string() }).nullable().optional(),
  next: z.object({ slug: z.string(), title: z.string() }).nullable().optional(),
  relatedPosts: z.array(z.unknown()).optional(),
  seriesPosts: z.array(z.unknown()).optional(),
  encrypted: z.boolean().optional(),
  locked: z.boolean().optional(),
  passwordProtected: z.boolean().optional(),
  passwordHint: z.string().optional(),
  licenseName: z.string().optional(),
  licenseUrl: z.string().optional(),
  sourceLink: z.string().optional(),
  author: z.string().optional(),
  series: z.string().optional(),
  seriesOrder: z.number().nullable().optional(),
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

const fallbackAuthor: PublicUser = { id: 1, name: 'Firefly', avatar: '', bio: '' };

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
    author: fallbackAuthor,
    published_at: raw.published ?? null,
    deleted_at: null,
    created_at: published,
    updated_at: raw.updated || published,
    password_protected: Boolean(raw.passwordProtected ?? raw.encrypted),
    series: raw.series || '',
    series_order: raw.seriesOrder ?? null,
  };
}

export function adaptDetail(raw: RawPost): PostDetail {
  return {
    ...adaptSummary(raw),
    content_md: raw.contentRaw || '',
    content_html: raw.contentHtml || '',
    comment_override: raw.comment ?? null,
    prev: raw.prev ?? null,
    next: raw.next ?? null,
    locked: raw.locked ?? Boolean(raw.encrypted),
    password_hint: raw.passwordHint || '',
    license_name: raw.licenseName || '',
    license_url: raw.licenseUrl || '',
    source_link: raw.sourceLink || '',
    author_text: raw.author || '',
    series_posts: (raw.seriesPosts || []).map(asObject).map((item) => ({
      slug: asString(item.slug),
      title: asString(item.title),
      seriesOrder: typeof item.seriesOrder === 'number' ? item.seriesOrder : null,
      published: typeof item.published === 'string' ? item.published : null,
    })),
  };
}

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

export async function fetchPost(slug: string, unlockKey?: string): Promise<PostDetail> {
  const raw = postSchema.parse(await get(
    `/posts/${encodeURIComponent(slug)}`,
    unlockKey ? { unlockKey } : undefined,
  ));
  return adaptDetail(raw);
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

export async function fetchSiteStats(): Promise<{ postCount: number; categoryCount: number; tagCount: number; totalWords: number; visitCount: number }> {
  const raw = asObject(await get('/public/site-stats'));
  return {
    postCount: asNumber(raw.postCount, 0), categoryCount: asNumber(raw.categoryCount, 0),
    tagCount: asNumber(raw.tagCount, 0), totalWords: asNumber(raw.totalWords, 0),
    visitCount: asNumber(raw.visitCount, 0),
  };
}

export async function fetchPostMetaRaw(): Promise<{ slug: string; title: string; published: string }[]> {
  const raw = await get<unknown[]>('/public/post-meta');
  return (Array.isArray(raw) ? raw : []).map(asObject).map((item) => ({
    slug: asString(item.slug),
    title: asString(item.title),
    published: asString(item.published),
  })).filter((item) => item.slug && item.published);
}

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

// ---------------- Firefly 文档页面公开数据 ----------------

export async function fetchDynamics(params?: { page?: number; pageSize?: number; keyword?: string }): Promise<Paginated<DynamicItem>> {
  const page = params?.page ?? 1;
  const pageSize = params?.pageSize ?? 20;
  const raw = pageSchema.parse(await get('/dynamics', {
    page, pageSize, keyword: params?.keyword || undefined,
  }));
  const items = raw.items.map(asObject).map((it): DynamicItem => ({
    id: asString(it.id),
    html: asString(it.html),
    content_md: asString(it.contentMd),
    images: asArray(it.images).map(asObject).map((img) => ({ alt: asString(img.alt), src: asString(img.src) })),
    search_text: asString(it.searchText),
    pinned: asBoolean(it.pinned, false),
    location: asString(it.location),
    published: asString(it.published, asString(it.createdAt)),
    published_ts: asNumber(it.publishedTimestamp, Date.parse(asString(it.published)) || Date.now()),
  }));
  return {
    items, total: raw.total, page: raw.page, page_size: raw.pageSize,
    total_pages: Math.max(1, Math.ceil(raw.total / Math.max(1, raw.pageSize))),
  };
}

export async function fetchFriends(tag?: string): Promise<FriendItem[]> {
  const raw = asArray(await get('/friends', tag ? { tag } : undefined));
  return raw.map(asObject).map((it) => ({
    id: asString(it.id), name: asString(it.name), url: asString(it.url), avatar: asString(it.avatar),
    description: asString(it.description), tags: stringArray(it.tags), weight: asNumber(it.weight, 0),
    enabled: asBoolean(it.enabled, true),
  }));
}

export async function fetchAlbums(): Promise<AlbumItem[]> {
  const raw = asArray(await get('/gallery/albums'));
  return raw.map(asObject).map((it) => ({
    id: asString(it.id), name: asString(it.name), description: asString(it.description),
    date: asString(it.date), location: asString(it.location), tags: stringArray(it.tags),
    cover: asString(it.cover), photoCount: asNumber(it.photoCount, 0),
    passwordProtected: asBoolean(it.passwordProtected, false), passwordHint: asString(it.passwordHint),
  }));
}

export async function fetchAlbumPhotos(albumId: string, password?: string): Promise<PhotoItem[]> {
  const raw = asArray(await get(`/gallery/albums/${encodeURIComponent(albumId)}/photos`, password ? { password } : undefined));
  return raw.map(asObject).map((it) => ({
    id: typeof it.id === 'number' ? it.id : undefined,
    src: asString(it.src), alt: asString(it.alt), width: asNumber(it.width, 0), height: asNumber(it.height, 0),
  }));
}

export async function fetchSeries(): Promise<SeriesGroup[]> {
  const raw = asArray(await get('/series'));
  return raw.map(asObject).map((g) => ({
    name: asString(g.name), count: asNumber(g.count, 0), cover: asString(g.cover), latest: asString(g.latest),
    posts: asArray(g.posts).map(asObject).map((p) => ({
      slug: asString(p.slug), title: asString(p.title),
      series_order: typeof p.seriesOrder === 'number' ? p.seriesOrder : null,
      published: asString(p.published),
    })),
  }));
}

export async function fetchProjects(params?: { status?: string; keyword?: string }): Promise<ProjectItem[]> {
  const raw = asArray(await get('/projects', {
    status: params?.status && params.status !== 'all' ? params.status : undefined,
    keyword: params?.keyword || undefined,
  }));
  return raw.map(adaptProjectItem);
}

function adaptProjectItem(value: unknown): ProjectItem {
  const it = asObject(value);
  return {
    id: asString(it.id, asString(it.slug)), slug: asString(it.slug), title: asString(it.title),
    published: asString(it.published), draft: asBoolean(it.draft, false), order: asNumber(it.order, 0),
    description: asString(it.description), image: asString(it.image), tags: stringArray(it.tags),
    links: asArray(it.links).map(asObject).map((l) => ({ label: asString(l.label), icon: asString(l.icon), value: asString(l.value) })),
    status: asString(it.status, 'published'), statusKnown: asBoolean(it.statusKnown, true), lang: asString(it.lang),
    content: typeof it.content === 'string' ? it.content : undefined,
  };
}

export async function fetchProject(slug: string): Promise<ProjectItem> {
  return adaptProjectItem(await get(`/projects/${encodeURIComponent(slug)}`));
}

export async function fetchIntegration(source: 'bangumi' | 'vndb' | 'mal'): Promise<IntegrationResponse> {
  const raw = asObject(await get(`/integrations/${source}`, undefined, 30000));
  return {
    configured: asBoolean(raw.configured, true),
    items: asArray(raw.items).map(asObject).map((m) => ({
      id: (m.id as string | number) ?? '', kind: asString(m.kind), title: asString(m.title),
      subtitle: asString(m.subtitle), cover: asString(m.cover), url: asString(m.url),
      year: asString(m.year), season: asString(m.season),
      score: asNumber(m.score, 0), userScore: asNumber(m.userScore, 0), votes: asNumber(m.votes, 0),
      status: asString(m.status), statusKey: asString(m.statusKey),
      tags: stringArray(m.tags), note: asString(m.note), progress: asString(m.progress),
      lengthLabel: asString(m.lengthLabel), started: asString(m.started), finished: asString(m.finished),
      mediaType: asString(m.mediaType), nsfw: asBoolean(m.nsfw, false),
    })) as CollectionItem[],
    message: asString(raw.message) || undefined,
    warning: asString(raw.warning) || undefined,
    statuses: Array.isArray(raw.statuses)
      ? raw.statuses.map(asObject).map((s) => ({ name: asString(s.name), count: asNumber(s.count, 0) }))
      : undefined,
    stale: asBoolean(raw.stale, false),
  };
}

export async function fetchBilibili(): Promise<{ configured: boolean; items: BilibiliItem[]; message?: string; warning?: string }> {
  const raw = asObject(await get('/integrations/bilibili', undefined, 30000));
  return {
    configured: asBoolean(raw.configured, true),
    items: asArray(raw.items).map(asObject).map((it) => ({
      id: asNumber(it.id, 0), title: asString(it.title), cover: asString(it.cover), type: asString(it.type),
      score: asNumber(it.score, 0), date: asString(it.date), status: asString(it.status),
      progress: asString(it.progress), summary: asString(it.summary), url: asString(it.url),
    })),
    message: asString(raw.message) || undefined,
    warning: asString(raw.warning) || undefined,
  };
}

export async function fetchGuestbook(): Promise<{ html: string; contentMd: string }> {
  const raw = asObject(await get('/guestbook'));
  return { html: asString(raw.html), contentMd: asString(raw.contentMd) };
}

// ---------------- 配置映射 ----------------

const configSchema = z.record(z.string(), z.unknown());

function mapSocialLinks(value: unknown, fallback: { name: string; icon: string; url: string; show_name: boolean }[]) {
  if (!Array.isArray(value)) return fallback.map((item) => ({ ...item }));
  return value.map(asObject).map((link) => ({
    name: asString(link.name, '链接'),
    icon: asString(link.icon, 'link'),
    url: asString(link.url, '#'),
    show_name: asBoolean(link.showName, asBoolean(link.show_name, false)),
  }));
}

function serializeSocialLinks(items: { name: string; icon: string; url: string; show_name: boolean }[]) {
  return items.map((link) => ({
    name: link.name, icon: link.icon, url: link.url, showName: Boolean(link.show_name),
  }));
}

function adaptCommentSettings(value: unknown): CommentSettings {
  const raw = asObject(value);
  const read = (section: unknown, key: string): string => asString(asObject(section)[key], '');
  const providerValue = asString(raw.provider) || asString(raw.type);
  const defaultProvider: CommentProvider = asEnum(
    providerValue,
    ['none', 'waline', 'twikoo', 'giscus', 'disqus', 'artalk'] as const,
    'none',
  );
  return {
    enabled: asBoolean(raw.enabled, false),
    provider: defaultProvider,
    waline: {
      serverURL: read(raw.waline, 'serverURL'),
      lang: read(raw.waline, 'lang') || 'zh-CN',
      login: read(raw.waline, 'login') || 'enable',
      emoji: stringArray(asObject(raw.waline).emoji),
      visitorCount: asBoolean(asObject(raw.waline).visitorCount, true),
    },
    twikoo: {
      envId: read(raw.twikoo, 'envId'),
      lang: read(raw.twikoo, 'lang') || 'zh-CN',
      visitorCount: asBoolean(asObject(raw.twikoo).visitorCount, true),
      jsUrl: read(raw.twikoo, 'jsUrl') || 'https://cdn.jsdelivr.net/npm/twikoo@1.7.9/dist/twikoo.min.js',
      cssUrl: read(raw.twikoo, 'cssUrl'),
    },
    giscus: {
      repo: read(raw.giscus, 'repo'),
      repoId: read(raw.giscus, 'repoId'),
      category: read(raw.giscus, 'category'),
      categoryId: read(raw.giscus, 'categoryId'),
      mapping: read(raw.giscus, 'mapping') || 'pathname',
      lang: read(raw.giscus, 'lang') || 'zh-CN',
      strict: read(raw.giscus, 'strict') || '0',
      reactionsEnabled: read(raw.giscus, 'reactionsEnabled') || '1',
      emitMetadata: read(raw.giscus, 'emitMetadata') || '0',
      inputPosition: read(raw.giscus, 'inputPosition') || 'bottom',
      loading: read(raw.giscus, 'loading') || 'lazy',
    },
    disqus: { shortname: read(raw.disqus, 'shortname') },
    artalk: {
      server: read(raw.artalk, 'server'),
      locale: read(raw.artalk, 'locale') || 'zh-CN',
      visitorCount: asBoolean(asObject(raw.artalk).visitorCount, true),
      jsUrl: read(raw.artalk, 'jsUrl'),
      cssUrl: read(raw.artalk, 'cssUrl'),
    },
  };
}

export function adaptProfile(configs: Record<string, unknown>): PublicUser {
  const profile = asObject(configs.profile);
  return {
    id: 1,
    name: asString(profile.name, 'Firefly'),
    avatar: asString(profile.avatar, ''),
    bio: asString(profile.bio, ''),
  };
}

/** 后端配置模块 → 前台组件与设置表单共用的完整 SiteSettings。 */
export function adaptSettings(configs: Record<string, unknown>): SiteSettings {
  const site = asObject(configs.site);
  const profile = asObject(configs.profile);
  const navbar = asObject(configs.navbar);
  const sidebar = asObject(configs.sidebar);
  const wallpaper = asObject(configs.backgroundWallpaper);
  const announcement = asObject(configs.announcement);
  const display = asObject(configs.displaySettings);
  const postList = asObject(display.postList);
  const featuresRaw = asObject(configs.features);
  const license = asObject(configs.license);
  const feed = asObject(configs.feed);
  const imageOpt = asObject(configs.imageOptimization);
  const callouts = asObject(site.rehypeCallouts);
  const comment = adaptCommentSettings(configs.comment);
  const extraModules = adaptExtraThemeModules(configs);

  const links = asArray(profile.links).map(asObject);
  const socialLinks = mapSocialLinks(profile.links, defaultThemeConfig.social_links);
  const mailLink = links.find((link) => asString(link.icon) === 'mail');
  const contactEmail = asString(profile.email, '') || (mailLink ? asString(mailLink.url).replace(/^mailto:/, '') : '');

  const position = asEnum(sidebar.position, ['left', 'right', 'both'] as const, defaultThemeConfig.sidebar_position);
  const mode = asEnum(wallpaper.mode, ['banner', 'fullscreen', 'overlay', 'none'] as const, 'banner');
  const displayMode = asEnum(display.theme, ['light', 'dark', 'system'] as const, defaultThemeConfig.default_mode);
  const faviconsRaw = asArray(site.favicons).map(asObject)
    .filter((f) => typeof f.src === 'string' && f.src)
    .map((f) => ({ src: asString(f.src), theme: asString(f.theme), sizes: asString(f.sizes) }));

  const features: SiteFeatures = {
    search: asBoolean(featuresRaw.search, true),
    archive: asBoolean(featuresRaw.archive, true),
    categories: asBoolean(featuresRaw.categories, true),
    tags: asBoolean(featuresRaw.tags, true),
    about: asBoolean(featuresRaw.about, true),
    toc: asBoolean(featuresRaw.toc, true),
    friends: asBoolean(featuresRaw.friends, true),
    sponsor: asBoolean(featuresRaw.sponsor, true),
    guestbook: asBoolean(featuresRaw.guestbook, true),
    bangumi: asBoolean(featuresRaw.bangumi, true),
    vndb: asBoolean(featuresRaw.vndb, true),
    gallery: asBoolean(featuresRaw.gallery, true),
    bilibili: asBoolean(featuresRaw.bilibili, true),
    dynamic: asBoolean(featuresRaw.dynamic, true),
    booknav: asBoolean(featuresRaw.booknav, true),
    mal: asBoolean(featuresRaw.mal, true),
    projects: asBoolean(featuresRaw.projects, true),
    series: asBoolean(featuresRaw.series, true),
  };

  const theme: ThemeConfig = {
    ...defaultThemeConfig,
    ...extraModules,
    theme_hue: asNumber(display.hue, defaultThemeConfig.theme_hue),
    default_mode: displayMode as ThemeMode,
    site_start_date: asString(site.startDate, defaultThemeConfig.site_start_date),
    navbar_title: asString(navbar.title, defaultThemeConfig.navbar_title),
    navbar_logo: asString(navbar.logo, defaultThemeConfig.navbar_logo),
    favicon: asString(navbar.favicon, defaultThemeConfig.favicon),
    copyright_name: asString(site.copyrightName, defaultThemeConfig.copyright_name),
    powered_by: asString(site.poweredBy, defaultThemeConfig.powered_by),
    posts_per_page: asNumber(display.postsPerPage, defaultThemeConfig.posts_per_page),
    post_list: {
      mode: asEnum(postList.mode, ['list', 'grid'] as const, 'list'),
      mobile_mode: asEnum(postList.mobileMode, ['', 'list', 'grid'] as const, ''),
      cover_position: asEnum(postList.coverPosition, ['left', 'right'] as const, 'right'),
      description_lines: asNumber(postList.descriptionLines, 2),
      show_cover: asBoolean(postList.showCover, true),
      show_published: asBoolean(postList.showPublished, true),
      show_category: asBoolean(postList.showCategory, true),
      show_tags: asBoolean(postList.showTags, true),
      tag_count: asNumber(postList.tagCount, 3),
      show_stats: asBoolean(postList.showStats, true),
      show_words: asBoolean(postList.showWords, true),
      show_reading_time: asBoolean(postList.showReadingTime, true),
      meta_show_words: asBoolean(postList.metaShowWords, false),
      stats_show_published: asBoolean(postList.statsShowPublished, false),
      show_stats_icons: asBoolean(postList.showStatsIcons, true),
      tags_position: asEnum(postList.tagsPosition, ['meta', 'bottom'] as const, 'meta'),
      tags_bottom_style: asEnum(postList.tagsBottomStyle, ['chip', 'text'] as const, 'chip'),
      masonry: asBoolean(postList.masonry, false),
      column_width: asNumber(postList.columnWidth, 320),
      cover_full_width: asBoolean(postList.coverFullWidth, false),
    },
    category_bar: asBoolean(display.categoryBar, true),
    fold_article: asBoolean(display.foldArticle, true),
    sidebar_enabled: asBoolean(sidebar.enable, true),
    sidebar_position: position,
    hide_sidebar_on_post_page: asBoolean(sidebar.hideOnPostPage, false),
    post_navigation: asBoolean(display.postNavigation, true),
    related_posts: asBoolean(display.relatedPosts, true),
    share: asBoolean(display.share, true),
    comments_enabled: comment.enabled && comment.provider !== 'none',
    comments_review: false,
    about_content: asString(site.aboutContent, defaultThemeConfig.about_content),
    nav_links: mapNavLinks(navbar.links, defaultThemeConfig.nav_links),
    social_links: socialLinks,
    banner: {
      enable: asBoolean(wallpaper.enable, true),
      mode,
      desktop: stringArray(wallpaper.desktop, defaultThemeConfig.banner.desktop),
      mobile: stringArray(wallpaper.mobile, defaultThemeConfig.banner.mobile),
      dim_opacity: asNumber(wallpaper.dimOpacity, 0.2),
      title: asString(wallpaper.title, ''),
      subtitles: stringArray(wallpaper.subtitles, defaultThemeConfig.banner.subtitles),
      typewriter: asBoolean(wallpaper.typewriter, true),
      interval: asNumber(wallpaper.interval, 5000),
      transition: asEnum(wallpaper.transition, ['fade', 'zoom', 'slide', 'kenburns'] as const, 'fade'),
      player_enable: asBoolean(wallpaper.playerEnable, false),
      player_url: stringArray(wallpaper.playerUrl),
      player_mode: asEnum(wallpaper.playerMode, ['order', 'random'] as const, 'order'),
      home_text_enable: asBoolean(wallpaper.homeTextEnable, true),
      title_size: asString(wallpaper.titleSize, '3.8rem'),
      subtitle_size: asString(wallpaper.subtitleSize, '1.5rem'),
      typewriter_speed: asNumber(wallpaper.typewriterSpeed, 100),
      typewriter_delete_speed: asNumber(wallpaper.typewriterDeleteSpeed, 50),
      typewriter_pause_time: asNumber(wallpaper.typewriterPauseTime, 2000),
      links_enable: asBoolean(wallpaper.linksEnable, true),
      links: mapSocialLinks(wallpaper.links, defaultThemeConfig.banner.links),
      carousel_enable: asBoolean(wallpaper.carouselEnable, false),
      position: asString(wallpaper.position, '0% 20%'),
      post_info_mode: asEnum(wallpaper.postInfoMode, ['description', 'meta'] as const, 'description'),
      navbar_transparent_mode: asEnum(wallpaper.navbarTransparentMode, ['semi', 'semifull', 'none'] as const, 'semi'),
      navbar_blur: asNumber(wallpaper.navbarBlur, 6),
      fullscreen_layout: asEnum(wallpaper.fullscreenLayout, ['classic', 'hero'] as const, 'classic'),
      fullscreen_position: asString(wallpaper.fullscreenPosition, 'center'),
      fullscreen_transparent_mode: asEnum(wallpaper.fullscreenTransparentMode, ['semi', 'semifull', 'none'] as const, 'semifull'),
      fullscreen_blur: asNumber(wallpaper.fullscreenBlur, 6),
      blur_ramp_desktop: asBoolean(wallpaper.blurRampDesktop, true),
      blur_ramp_mobile: asBoolean(wallpaper.blurRampMobile, true),
      waves_desktop: asBoolean(wallpaper.wavesDesktop, true),
      waves_mobile: asBoolean(wallpaper.wavesMobile, true),
      gradient_desktop: asBoolean(wallpaper.gradientDesktop, true),
      gradient_mobile: asBoolean(wallpaper.gradientMobile, true),
      gradient_height: asString(wallpaper.gradientHeight, '15vh'),
      overlay_z_index: asNumber(wallpaper.overlayZIndex, -1),
      overlay_opacity: asNumber(wallpaper.overlayOpacity, 0.8),
      overlay_blur: asNumber(wallpaper.overlayBlur, 10),
      overlay_card_opacity: asNumber(wallpaper.overlayCardOpacity, 0.5),
    },
    announcement: {
      enable: asBoolean(announcement.enable, false),
      title: asString(announcement.title, ''),
      content: asString(announcement.content, ''),
      icon: asString(announcement.icon, ''),
      type: asEnum(announcement.type, ['', 'info', 'warning', 'success', 'error'] as const, ''),
      closable: asBoolean(announcement.closable, true),
      link_enabled: asBoolean(announcement.linkEnabled, false),
      link_text: asString(announcement.linkText, '了解更多'),
      link_url: asString(announcement.linkUrl, '/about'),
      external: asBoolean(announcement.external, false),
    },
    sidebar: {
      left: mapWidgets(sidebar.left, defaultThemeConfig.sidebar.left),
      right: mapWidgets(sidebar.right, defaultThemeConfig.sidebar.right),
      mobile: mapWidgets(sidebar.mobile, defaultThemeConfig.sidebar.mobile),
    },
    features,
    license: {
      enable: asBoolean(license.enable, true),
      name: asString(license.name, 'CC BY-NC-SA 4.0'),
      url: asString(license.url, 'https://creativecommons.org/licenses/by-nc-sa/4.0/'),
    },
    site_url: asString(site.siteURL, ''),
    site_lang: asString(site.lang, 'zh-CN'),
    site_keywords: stringArray(site.keywords),
    timezone: asString(site.timezone, 'Asia/Shanghai'),
    favicons: faviconsRaw,
    page_width: asNumber(display.pageWidth, 100),
    card_border: asBoolean(display.cardBorder, true),
    card_follow_theme: asBoolean(display.cardFollowTheme, false),
    category_style: asEnum(display.categoryStyle, ['pill', 'rectangle'] as const, 'rectangle'),
    tag_style: asEnum(display.tagStyle, ['pill', 'pill-gray', 'rectangle'] as const, 'pill'),
    navbar_logo_dark: asString(navbar.logoDark, ''),
    navbar_logo_type: asEnum(navbar.logoType, ['image', 'url', 'icon'] as const, 'image'),
    navbar_logo_alt: asString(navbar.logoAlt, ''),
    navbar_width_full: asBoolean(navbar.widthFull, false),
    navbar_menu_align: asEnum(navbar.menuAlign, ['left', 'center'] as const, 'center'),
    navbar_follow_theme: asBoolean(navbar.followTheme, false),
    navbar_mode: asEnum(navbar.navbarMode, ['static', 'fixed', 'dynamic'] as const, 'dynamic'),
    tablet_sidebar: asEnum(sidebar.tabletSidebar, ['left', 'right'] as const, 'left'),
    no_sidebar_content_width: asNumber(sidebar.noSidebarContentWidth, 0),
    footer_html: asString(site.footerHtml, ''),
    guestbook_content: asString(site.guestbookContent, ''),
    callout_theme: asEnum(callouts.theme, ['github', 'obsidian', 'vitepress', 'docusaurus'] as const, 'github'),
    python_admonitions: asBoolean(callouts.enablePythonMarkdownAdmonitions, false),
    show_last_modified: asBoolean(display.showLastModified, true),
    outdated_threshold: asNumber(display.outdatedThreshold, 30),
    random_posts: asBoolean(display.randomPosts, true),
    generate_og_images: asBoolean(display.generateOgImages, false),
    feed_content_mode: asEnum(feed.contentMode, ['full', 'summary'] as const, 'full'),
    no_referrer_domains: stringArray(imageOpt.noReferrerDomains, defaultThemeConfig.no_referrer_domains),
    immersive_reading: adaptImmersiveReading(display.immersiveReading),
    display_panel: adaptDisplayPanelConfig(display.panel),
  };

  return {
    site_name: asString(site.title, 'Firefly'),
    site_tagline: asString(site.subtitle, ''),
    site_description: asString(site.description, ''),
    footer_text: asString(site.footerText, ''),
    contact_email: contactEmail,
    profile_name: asString(profile.name, 'Firefly'),
    profile_bio: asString(profile.bio, ''),
    profile_avatar: asString(profile.avatar, ''),
    comments: comment,
    theme,
    page_modules: adaptPageModules(configs),
  };
}

/** SiteSettings → 后端模块补丁；覆盖全部集中设置模块，与 adaptSettings 一一对应。 */
export function settingsToModules(settings: SiteSettings): Record<string, Record<string, unknown>> {
  const theme = settings.theme;
  const c = settings.comments;
  const artalk = c.artalk ?? { server: '', locale: 'zh-CN', visitorCount: true, jsUrl: '', cssUrl: '' };
  return {
    site: {
      title: settings.site_name,
      subtitle: settings.site_tagline,
      description: settings.site_description,
      siteURL: theme.site_url,
      startDate: theme.site_start_date,
      lang: theme.site_lang,
      footerText: settings.footer_text,
      aboutContent: theme.about_content,
      copyrightName: theme.copyright_name,
      poweredBy: theme.powered_by,
      keywords: [...theme.site_keywords],
      timezone: theme.timezone,
      favicons: theme.favicons.map((f) => ({ ...f })),
      footerHtml: theme.footer_html,
      guestbookContent: theme.guestbook_content,
      rehypeCallouts: {
        theme: theme.callout_theme,
        enablePythonMarkdownAdmonitions: theme.python_admonitions,
      },
    },
    profile: {
      name: settings.profile_name,
      bio: settings.profile_bio,
      avatar: settings.profile_avatar,
      email: settings.contact_email,
      links: serializeSocialLinks(theme.social_links),
    },
    navbar: {
      title: theme.navbar_title,
      logo: theme.navbar_logo,
      favicon: theme.favicon,
      links: theme.nav_links.map(serializeNavLink),
      logoDark: theme.navbar_logo_dark,
      logoType: theme.navbar_logo_type,
      logoAlt: theme.navbar_logo_alt,
      widthFull: theme.navbar_width_full,
      menuAlign: theme.navbar_menu_align,
      followTheme: theme.navbar_follow_theme,
      navbarMode: theme.navbar_mode,
    },
    sidebar: {
      enable: theme.sidebar_enabled,
      position: theme.sidebar_position,
      hideOnPostPage: theme.hide_sidebar_on_post_page,
      tabletSidebar: theme.tablet_sidebar,
      noSidebarContentWidth: theme.no_sidebar_content_width,
      left: theme.sidebar.left.map(serializeWidget),
      right: theme.sidebar.right.map(serializeWidget),
      mobile: theme.sidebar.mobile.map(serializeWidget),
    },
    backgroundWallpaper: {
      enable: theme.banner.enable,
      mode: theme.banner.mode,
      desktop: [...theme.banner.desktop],
      mobile: [...theme.banner.mobile],
      dimOpacity: theme.banner.dim_opacity,
      title: theme.banner.title,
      subtitles: [...theme.banner.subtitles],
      typewriter: theme.banner.typewriter,
      interval: theme.banner.interval,
      transition: theme.banner.transition,
      playerEnable: theme.banner.player_enable,
      playerUrl: [...theme.banner.player_url],
      playerMode: theme.banner.player_mode,
      homeTextEnable: theme.banner.home_text_enable,
      titleSize: theme.banner.title_size,
      subtitleSize: theme.banner.subtitle_size,
      typewriterSpeed: theme.banner.typewriter_speed,
      typewriterDeleteSpeed: theme.banner.typewriter_delete_speed,
      typewriterPauseTime: theme.banner.typewriter_pause_time,
      linksEnable: theme.banner.links_enable,
      links: serializeSocialLinks(theme.banner.links),
      carouselEnable: theme.banner.carousel_enable,
      position: theme.banner.position,
      postInfoMode: theme.banner.post_info_mode,
      navbarTransparentMode: theme.banner.navbar_transparent_mode,
      navbarBlur: theme.banner.navbar_blur,
      fullscreenLayout: theme.banner.fullscreen_layout,
      fullscreenPosition: theme.banner.fullscreen_position,
      fullscreenTransparentMode: theme.banner.fullscreen_transparent_mode,
      fullscreenBlur: theme.banner.fullscreen_blur,
      blurRampDesktop: theme.banner.blur_ramp_desktop,
      blurRampMobile: theme.banner.blur_ramp_mobile,
      wavesDesktop: theme.banner.waves_desktop,
      wavesMobile: theme.banner.waves_mobile,
      gradientDesktop: theme.banner.gradient_desktop,
      gradientMobile: theme.banner.gradient_mobile,
      gradientHeight: theme.banner.gradient_height,
      overlayZIndex: theme.banner.overlay_z_index,
      overlayOpacity: theme.banner.overlay_opacity,
      overlayBlur: theme.banner.overlay_blur,
      overlayCardOpacity: theme.banner.overlay_card_opacity,
    },
    announcement: {
      enable: theme.announcement.enable,
      title: theme.announcement.title,
      content: theme.announcement.content,
      icon: theme.announcement.icon,
      type: theme.announcement.type,
      closable: theme.announcement.closable,
      linkEnabled: theme.announcement.link_enabled,
      linkText: theme.announcement.link_text,
      linkUrl: theme.announcement.link_url,
      external: theme.announcement.external,
    },
    displaySettings: {
      theme: theme.default_mode,
      hue: theme.theme_hue,
      postsPerPage: theme.posts_per_page,
      pageWidth: theme.page_width,
      cardBorder: theme.card_border,
      cardFollowTheme: theme.card_follow_theme,
      categoryBar: theme.category_bar,
      categoryStyle: theme.category_style,
      tagStyle: theme.tag_style,
      foldArticle: theme.fold_article,
      postNavigation: theme.post_navigation,
      relatedPosts: theme.related_posts,
      share: theme.share,
      showLastModified: theme.show_last_modified,
      outdatedThreshold: theme.outdated_threshold,
      randomPosts: theme.random_posts,
      generateOgImages: theme.generate_og_images,
      postList: {
        mode: theme.post_list.mode,
        mobileMode: theme.post_list.mobile_mode,
        coverPosition: theme.post_list.cover_position,
        descriptionLines: theme.post_list.description_lines,
        showCover: theme.post_list.show_cover,
        showPublished: theme.post_list.show_published,
        showCategory: theme.post_list.show_category,
        showTags: theme.post_list.show_tags,
        tagCount: theme.post_list.tag_count,
        showStats: theme.post_list.show_stats,
        showWords: theme.post_list.show_words,
        showReadingTime: theme.post_list.show_reading_time,
        metaShowWords: theme.post_list.meta_show_words,
        statsShowPublished: theme.post_list.stats_show_published,
        showStatsIcons: theme.post_list.show_stats_icons,
        tagsPosition: theme.post_list.tags_position,
        tagsBottomStyle: theme.post_list.tags_bottom_style,
        masonry: theme.post_list.masonry,
        columnWidth: theme.post_list.column_width,
        coverFullWidth: theme.post_list.cover_full_width,
      },
      immersiveReading: {
        enable: theme.immersive_reading.enable,
        defaultOn: theme.immersive_reading.defaultOn,
        tocEnabled: theme.immersive_reading.tocEnabled,
        tocPosition: theme.immersive_reading.tocPosition,
      },
      panel: serializeDisplayPanelConfig(theme.display_panel),
    },
    features: {
      search: theme.features.search,
      archive: theme.features.archive,
      categories: theme.features.categories,
      tags: theme.features.tags,
      about: theme.features.about,
      toc: theme.features.toc,
      friends: theme.features.friends ?? true,
      sponsor: theme.features.sponsor ?? true,
      guestbook: theme.features.guestbook ?? true,
      bangumi: theme.features.bangumi ?? true,
      vndb: theme.features.vndb ?? true,
      gallery: theme.features.gallery ?? true,
      bilibili: theme.features.bilibili ?? true,
      dynamic: theme.features.dynamic ?? true,
      booknav: theme.features.booknav ?? true,
      mal: theme.features.mal ?? true,
      projects: theme.features.projects ?? true,
      series: theme.features.series ?? true,
    },
    license: {
      enable: theme.license.enable,
      name: theme.license.name,
      url: theme.license.url,
    },
    comment: {
      enabled: c.enabled,
      provider: c.provider,
      type: c.provider,
      waline: {
        serverURL: c.waline.serverURL, lang: c.waline.lang || 'zh-CN', login: c.waline.login || 'enable',
        emoji: [...(c.waline.emoji ?? [])], visitorCount: c.waline.visitorCount ?? true,
      },
      twikoo: {
        envId: c.twikoo.envId, lang: c.twikoo.lang || 'zh-CN', visitorCount: c.twikoo.visitorCount ?? true,
        jsUrl: c.twikoo.jsUrl ?? '', cssUrl: c.twikoo.cssUrl ?? '',
      },
      giscus: {
        ...c.giscus,
        strict: c.giscus.strict ?? '0', reactionsEnabled: c.giscus.reactionsEnabled ?? '1',
        emitMetadata: c.giscus.emitMetadata ?? '0', inputPosition: c.giscus.inputPosition ?? 'bottom',
        loading: c.giscus.loading ?? 'lazy',
      },
      disqus: { ...c.disqus },
      artalk: {
        server: artalk.server, locale: artalk.locale || 'zh-CN',
        visitorCount: artalk.visitorCount ?? true, jsUrl: artalk.jsUrl ?? '', cssUrl: artalk.cssUrl ?? '',
      },
    },
    ...serializeExtraThemeModules(theme),
    ...serializePageModules(settings.page_modules),
    feed: { contentMode: theme.feed_content_mode },
    imageOptimization: {
      formats: 'webp', quality: 85, noReferrerDomains: [...theme.no_referrer_domains],
    },
  };
}

// 配置请求不做模块级永久缓存：TanStack Query 负责缓存/去重，后台保存后 invalidate 能立即拉取最新值。
export async function fetchPublicConfigs(): Promise<Record<string, unknown>> {
  return configSchema.parse(await get('/public/configs'));
}

export async function fetchSettings(): Promise<SiteSettings> {
  return adaptSettings(await fetchPublicConfigs());
}

export async function fetchProfile(): Promise<PublicUser> {
  return adaptProfile(await fetchPublicConfigs());
}

// 评论由第三方服务承载，前端只读取提供方配置并挂载对应 SDK。
export interface CommentConfig extends Omit<CommentSettings, 'provider'> {
  provider: 'none' | 'waline' | 'twikoo' | 'giscus' | 'disqus' | 'artalk' | string;
}

export async function fetchCommentsConfig(): Promise<CommentConfig> {
  return adaptCommentSettings(await get('/comments/config'));
}
