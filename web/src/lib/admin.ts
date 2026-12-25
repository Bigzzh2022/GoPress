import axios, { type AxiosRequestConfig } from 'axios';

import type {
  AdminPostQuery,
  Category,
  DashboardData,
  MediaItem,
  MediaQuery,
  Paginated,
  PostDetail,
  PostPayload,
  PostStatus,
  PostSummary,
  SiteSettings,
  SyncTask,
  Tag,
  TaxonomyDeleteOptions,
  UpdateOverview,
  UpdateStatus,
  } from '../types';
import {
  ApiError,
  adaptSettings,
  parseAdminCategories,
  parseAdminTags,
  parsePostDetail,
  parsePostPage,
  parsePostSummary,
  settingsToModules,
} from './api';

const baseURL = (import.meta.env?.VITE_API_BASE as string | undefined) ?? '/api/v1';
const TOKEN_KEY = 'firefly.admin.token';
const CSRF_KEY = 'firefly.admin.csrf';

function readStorage(key: string): string {
  try {
    return window.localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function writeStorage(key: string, value: string) {
  try {
    if (value) window.localStorage.setItem(key, value);
    else window.localStorage.removeItem(key);
  } catch {
    // 隐私模式写入失败时仅保留内存态。
  }
}

let token = readStorage(TOKEN_KEY);
let csrfToken = readStorage(CSRF_KEY);

const http = axios.create({ baseURL, timeout: 20000 });

http.interceptors.request.use((config) => {
  if (token) config.headers.Authorization = `Bearer ${token}`;
  const method = (config.method ?? 'get').toUpperCase();
  if (csrfToken && method !== 'GET' && method !== 'HEAD') {
    config.headers['X-CSRF-Token'] = csrfToken;
  }
  return config;
});

http.interceptors.response.use(
  (response) => {
    const body = response.data as { code?: number; message?: string; data?: unknown } | undefined;
    if (body && typeof body === 'object' && typeof body.code === 'number') {
      if (body.code !== 0) throw new ApiError(body.message || '请求未能完成', body.code, response.status);
      return body.data as never;
    }
    return response.data as never;
  },
  (error: unknown) => {
    if (error instanceof ApiError) throw error;
    if (axios.isAxiosError(error)) {
      const body = error.response?.data as { code?: number; message?: string } | undefined;
      if (error.response?.status === 401 || body?.code === 10002) clearSession();
      throw new ApiError(
        body?.message || error.message || '网络异常，请稍后重试',
        body?.code ?? 10008,
        error.response?.status ?? 0,
      );
    }
    throw error;
  },
);

async function request<T>(config: AxiosRequestConfig): Promise<T> {
  return (await http.request(config)) as unknown as T;
}

function clearSession() {
  token = '';
  csrfToken = '';
  writeStorage(TOKEN_KEY, '');
  writeStorage(CSRF_KEY, '');
}

export function hasSession(): boolean {
  return Boolean(token);
}

export interface SessionInfo {
  token: string;
  username: string;
}

export async function login(username: string, password: string): Promise<SessionInfo> {
  const data = await request<{ token: string; csrfToken: string; expiresAt: string }>({
    method: 'POST', url: '/auth/login', data: { username, password },
  });
  token = data.token;
  csrfToken = data.csrfToken;
  writeStorage(TOKEN_KEY, token);
  writeStorage(CSRF_KEY, csrfToken);
  return { token: data.token, username };
}

export async function restoreSession(): Promise<SessionInfo | null> {
  if (!token) return null;
  try {
    const data = await request<{ authenticated: boolean; username: string; csrfToken: string }>({
      method: 'GET', url: '/auth/session',
    });
    csrfToken = data.csrfToken;
    writeStorage(CSRF_KEY, csrfToken);
    return { token, username: data.username };
  } catch {
    clearSession();
    return null;
  }
}

export async function logout(): Promise<void> {
  try {
    await request({ method: 'POST', url: '/auth/logout' });
  } finally {
    clearSession();
  }
}

// 新后端以 slug 作为文章主键；同时通过 slug 哈希映射保持既有数字路由可用。
const postIds = new Map<number, string>();
const mediaIds = new Map<number, string>();

function rememberPost(post: PostSummary | PostDetail) {
  postIds.set(post.id, post.slug);
}

async function slugOf(id: number): Promise<string> {
  const cached = postIds.get(id);
  if (cached) return cached;
  // 页面刷新或直接打开 /admin/posts/:id/edit 时内存映射为空，分页查找对应的 slug。
  for (let page = 1; page <= 20; page += 1) {
    const payload = parsePostPage(await request({
      method: 'GET', url: '/admin/posts', params: { page, pageSize: 100 },
    }));
    for (const item of payload.items) {
      const post = parsePostSummary(item);
      rememberPost(post);
      if (post.id === id) return post.slug;
    }
    if (payload.items.length === 0 || page * payload.pageSize >= payload.total) break;
  }
  throw new ApiError('文章不存在或已被移除，请返回文章列表重试', 10004, 404);
}

function rememberMedia(id: number, rawId: string) {
  mediaIds.set(id, rawId);
}

function mediaIdOf(id: number): string {
  const raw = mediaIds.get(id);
  if (!raw) throw new ApiError('媒体标识已失效，请刷新列表后重试', 10004, 404);
  return raw;
}

export interface PostExtraFields {
  password?: string;
  clear_password?: boolean;
  password_hint?: string;
  author?: string;
  series?: string;
  series_order?: number | null;
  license_name?: string;
  license_url?: string;
  source_link?: string;
}

export type EditorPayload = PostPayload & { category_name?: string; tag_names?: string[] } & PostExtraFields;

function createBody(payload: EditorPayload) {
  const byName = payload.category_name !== undefined || payload.tag_names !== undefined;
  return {
    slug: payload.slug || undefined,
    title: payload.title,
    content: payload.content_md,
    ...(byName ? {} : { category_id: payload.category_id, tag_ids: payload.tag_ids ?? [] }),
    category: payload.category_name ?? '',
    tags: payload.tag_names ?? [],
    description: payload.excerpt,
    image: payload.cover_image,
    draft: payload.status === 'draft',
    published: payload.published_at || undefined,
    ...(payload.password ? { password: payload.password } : {}),
    passwordHint: payload.password_hint ?? '',
    author: payload.author ?? '',
    series: payload.series ?? '',
    ...(typeof payload.series_order === 'number' ? { seriesOrder: payload.series_order } : {}),
    licenseName: payload.license_name ?? '',
    licenseUrl: payload.license_url ?? '',
    sourceLink: payload.source_link ?? '',
  };
}

function patchBody(payload: EditorPayload) {
  const byName = payload.category_name !== undefined || payload.tag_names !== undefined;
  // 密码：未输入且未勾选清除时不传 password 字段，后端保留原密码；勾选清除传空字符串清除加密。
  const passwordPatch = payload.clear_password
    ? { password: '' }
    : payload.password ? { password: payload.password } : {};
  return {
    slug: payload.slug || undefined,
    title: payload.title,
    content: payload.content_md,
    description: payload.excerpt,
    image: payload.cover_image,
    ...(byName ? {} : { category_id: payload.category_id, tag_ids: payload.tag_ids ?? [] }),
    category: payload.category_name ?? '',
    tags: payload.tag_names ?? [],
    draft: payload.status === 'draft',
    published: payload.published_at || undefined,
    ...passwordPatch,
    passwordHint: payload.password_hint ?? '',
    author: payload.author ?? '',
    series: payload.series ?? '',
    ...(typeof payload.series_order === 'number' ? { seriesOrder: payload.series_order } : { clearSeriesOrder: true }),
    licenseName: payload.license_name ?? '',
    licenseUrl: payload.license_url ?? '',
    sourceLink: payload.source_link ?? '',
  };
}

export const adminApi = {
  dashboard: async (): Promise<DashboardData> => {
    const data = await request<Record<string, number>>({ method: 'GET', url: '/admin/dashboard' });
    const [categories, tags, recent] = await Promise.all([
      adminApi.categories(), adminApi.tags(), adminApi.posts({ page: 1, page_size: 5 }),
    ]);
    return {
      post_count: data.postCount ?? 0,
      published_count: data.publishedCount ?? data.postCount ?? 0,
      draft_count: data.draftCount ?? 0,
      trash_count: data.trashCount ?? 0,
      category_count: categories.length,
      tag_count: tags.length,
      recent_posts: recent.items,
    };
  },
  posts: async (params: AdminPostQuery): Promise<Paginated<PostSummary>> => {
    if ((params.status as string) === 'trash') {
      const trash = await request<{ items: unknown[]; total: number }>({ method: 'GET', url: '/admin/posts/trash' });
      const all = trash.items.map((item) => {
        const post = parsePostSummary(item);
        rememberPost(post);
        return post;
      });
      const page = params.page ?? 1;
      const pageSize = params.page_size ?? 10;
      const start = (page - 1) * pageSize;
      return {
        items: all.slice(start, start + pageSize),
        total: all.length,
        page,
        page_size: pageSize,
        total_pages: Math.max(1, Math.ceil(all.length / Math.max(1, pageSize))),
      };
    }
    const payload = parsePostPage(await request({
      method: 'GET', url: '/admin/posts',
      params: {
        page: params.page ?? 1,
        pageSize: params.page_size ?? 10,
        keyword: params.keyword || undefined,
        status: params.status && params.status !== 'trash' ? params.status : undefined,
        category: params.category || undefined,
        tag: params.tag || undefined,
      },
    }));
    const items = payload.items.map((item) => {
      const post = parsePostSummary(item);
      rememberPost(post);
      return post;
    });
    return {
      items,
      total: payload.total,
      page: payload.page,
      page_size: payload.pageSize,
      total_pages: Math.max(1, Math.ceil(payload.total / Math.max(1, payload.pageSize))),
    };
  },
  post: async (id: number): Promise<PostDetail> => {
    const post = parsePostDetail(await request({ method: 'GET', url: `/admin/posts/${encodeURIComponent(await slugOf(id))}` }));
    rememberPost(post);
    return post;
  },
  createPost: async (payload: EditorPayload): Promise<PostDetail> => {
    const post = parsePostDetail(await request({ method: 'POST', url: '/admin/posts', data: createBody(payload) }));
    rememberPost(post);
    return post;
  },
  updatePost: async (id: number, payload: EditorPayload): Promise<PostDetail> => {
    const post = parsePostDetail(await request({
      method: 'PATCH', url: `/admin/posts/${encodeURIComponent(await slugOf(id))}`, data: patchBody(payload),
    }));
    rememberPost(post);
    return post;
  },
  deletePost: async (id: number) => request({ method: 'DELETE', url: `/admin/posts/${encodeURIComponent(await slugOf(id))}` }),
  restorePost: async (id: number): Promise<PostDetail> => {
    const post = parsePostDetail(await request({
      method: 'POST', url: `/admin/posts/${encodeURIComponent(await slugOf(id))}/restore`,
    }));
    rememberPost(post);
    return post;
  },
  setPostStatus: async (id: number, status: PostStatus): Promise<PostDetail> =>
    parsePostDetail(await request({
      method: 'PATCH', url: `/admin/posts/${encodeURIComponent(await slugOf(id))}`,
      data: { draft: status === 'draft' },
    })),
  preview: async (content: string) =>
    request<{ html: string }>({ method: 'POST', url: '/admin/markdown/preview', data: { content } }),

  categories: async (): Promise<Category[]> =>
    parseAdminCategories(await request({ method: 'GET', url: '/admin/categories' })),
  createCategory: async (payload: { name: string; slug?: string; description?: string }): Promise<Category> =>
    parseAdminCategories([await request({ method: 'POST', url: '/admin/categories', data: payload })])[0],
  updateCategory: async (id: number, payload: Partial<Pick<Category, 'name' | 'slug' | 'description'>>): Promise<Category> =>
    parseAdminCategories([await request({ method: 'PUT', url: `/admin/categories/${id}`, data: payload })])[0],
  deleteCategory: async (id: number, options?: TaxonomyDeleteOptions): Promise<{ deleted: boolean; updatedPosts?: number }> =>
    request({
      method: 'DELETE', url: `/admin/categories/${id}`,
      params: {
        force: options?.force ? 'true' : undefined,
        replacement: options?.replacement ? String(options.replacement) : undefined,
      },
    }),

  tags: async (): Promise<Tag[]> =>
    parseAdminTags(await request({ method: 'GET', url: '/admin/tags' })),
  createTag: async (payload: { name: string; slug?: string; description?: string }): Promise<Tag> =>
    parseAdminTags([await request({ method: 'POST', url: '/admin/tags', data: payload })])[0],
  updateTag: async (id: number, payload: Partial<Pick<Tag, 'name' | 'slug' | 'description'>>): Promise<Tag> =>
    parseAdminTags([await request({ method: 'PUT', url: `/admin/tags/${id}`, data: payload })])[0],
  deleteTag: async (id: number, options?: TaxonomyDeleteOptions): Promise<{ deleted: boolean; updatedPosts?: number }> =>
    request({
      method: 'DELETE', url: `/admin/tags/${id}`,
      params: {
        force: options?.force ? 'true' : undefined,
        replacement: options?.replacement ? String(options.replacement) : undefined,
      },
    }),

  settings: async (): Promise<SiteSettings> => adaptSettings(await request<Record<string, unknown>>({
    method: 'GET', url: '/admin/site/settings',
  })),
  updateSettings: async (payload: SiteSettings): Promise<SiteSettings> => {
    const saved = await request<Record<string, unknown>>({
      method: 'PUT', url: '/admin/site/settings', data: settingsToModules(payload), timeout: 30000,
    });
    return adaptSettings(saved);
  },

  media: async (params: MediaQuery): Promise<Paginated<MediaItem>> => {
    const payload = parsePostPage(await request({
      method: 'GET', url: '/admin/media',
      params: { page: params.page ?? 1, pageSize: params.page_size ?? 20, type: params.kind || undefined, keyword: params.keyword || undefined },
    }));
    const items = payload.items.map((item) => {
      const raw = item as { id: string; filename: string; url: string; type: string; size: number; mime: string; createdAt: string };
      const id = numericMediaId(raw.id);
      rememberMedia(id, raw.id);
      return {
        id,
        original_name: raw.filename,
        url: raw.url,
        mime_type: raw.mime,
        size: raw.size,
        created_at: raw.createdAt,
      } as MediaItem;
    });
    return {
      items,
      total: payload.total,
      page: payload.page,
      page_size: payload.pageSize,
      total_pages: Math.max(1, Math.ceil(payload.total / Math.max(1, payload.pageSize))),
    };
  },
  uploadMedia: async (file: File): Promise<MediaItem> => {
    const form = new FormData();
    form.append('file', file);
    const raw = await request<{ id: string; filename: string; url: string; type: string; size: number; mime: string; createdAt: string }>({
      method: 'POST', url: '/admin/media/upload', data: form,
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    const id = numericMediaId(raw.id);
    rememberMedia(id, raw.id);
    return { id, original_name: raw.filename, url: raw.url, mime_type: raw.mime, size: raw.size, created_at: raw.createdAt };
  },
  deleteMedia: async (id: number, force = false) => request({ method: 'DELETE', url: `/admin/media/${encodeURIComponent(mediaIdOf(id))}`, params: { force: force ? 'true' : undefined } }),

  updateOverview: () => request<UpdateOverview>({ method: 'GET', url: '/admin/updates' }),
  checkUpdate: (force = false) => request<UpdateStatus>({
    method: 'GET', url: '/admin/updates/check',
    params: { force: force ? 'true' : undefined },
    timeout: 30000,
  }),
  startSync: (targetCommit?: string) => request<SyncTask>({
    method: 'POST', url: '/admin/updates/sync',
    data: targetCommit ? { targetCommit } : {},
  }),
  syncTask: (id: string) => request<SyncTask>({
    method: 'GET', url: `/admin/updates/tasks/${encodeURIComponent(id)}`,
  }),

  // ---- 页面内容管理（后台接口不受前台页面开关影响，关闭页面仍可维护数据） ----
  dynamicsPage: (params: { page?: number; pageSize?: number; keyword?: string }) => request<{
    items: RawAdminDynamic[]; total: number; page: number; pageSize: number;
  }>({ method: 'GET', url: '/admin/dynamics', params }),
  createDynamic: (data: Record<string, unknown>) => request<{ id: string }>({ method: 'POST', url: '/admin/dynamics', data }),
  updateDynamic: (id: string, data: Record<string, unknown>) => request<{ updated: boolean }>({ method: 'PATCH', url: `/admin/dynamics/${encodeURIComponent(id)}`, data }),
  deleteDynamic: (id: string) => request<{ deleted: boolean }>({ method: 'DELETE', url: `/admin/dynamics/${encodeURIComponent(id)}` }),

  adminFriends: () => request<RawAdminFriend[]>({ method: 'GET', url: '/admin/friends' }),
  createFriend: (data: Record<string, unknown>) => request<{ id: string }>({ method: 'POST', url: '/admin/friends', data }),
  updateFriend: (id: string, data: Record<string, unknown>) => request<{ updated: boolean }>({ method: 'PATCH', url: `/admin/friends/${encodeURIComponent(id)}`, data }),
  deleteFriend: (id: string) => request<{ deleted: boolean }>({ method: 'DELETE', url: `/admin/friends/${encodeURIComponent(id)}` }),

  adminAlbums: () => request<RawAdminAlbum[]>({ method: 'GET', url: '/admin/gallery/albums' }),
  createAlbum: (data: Record<string, unknown>) => request<{ id: string }>({ method: 'POST', url: '/admin/gallery/albums', data }),
  updateAlbum: (id: string, data: Record<string, unknown>) => request<{ updated: boolean }>({ method: 'PATCH', url: `/admin/gallery/albums/${encodeURIComponent(id)}`, data }),
  deleteAlbum: (id: string) => request<{ deleted: boolean }>({ method: 'DELETE', url: `/admin/gallery/albums/${encodeURIComponent(id)}` }),
  adminPhotos: (albumId: string) => request<RawAdminPhoto[]>({ method: 'GET', url: `/admin/gallery/albums/${encodeURIComponent(albumId)}/photos` }),
  addAlbumPhotos: (albumId: string, urls: string) => request<{ added: number; photos: RawAdminPhoto[] }>({
    method: 'POST', url: `/admin/gallery/albums/${encodeURIComponent(albumId)}/photos`, data: { urls },
  }),
  deleteAlbumPhoto: (photoId: number) => request<{ deleted: boolean }>({ method: 'DELETE', url: `/admin/gallery/photos/${photoId}` }),

  adminProjects: () => request<RawAdminProject[]>({ method: 'GET', url: '/admin/projects' }),
  createProject: (data: Record<string, unknown>) => request<{ slug: string }>({ method: 'POST', url: '/admin/projects', data }),
  updateProject: (slug: string, data: Record<string, unknown>) => request<{ updated: boolean; slug: string }>({ method: 'PATCH', url: `/admin/projects/${encodeURIComponent(slug)}`, data }),
  deleteProject: (slug: string) => request<{ deleted: boolean }>({ method: 'DELETE', url: `/admin/projects/${encodeURIComponent(slug)}` }),
};

export interface RawAdminDynamic {
  id: string; html: string; contentMd: string; images: { alt: string; src: string }[];
  searchText: string; pinned: boolean; location: string; published: string; createdAt: string;
}
export interface RawAdminFriend {
  id: string; name: string; url: string; avatar: string; description: string;
  tags: string[]; weight: number; enabled: boolean;
}
export interface RawAdminAlbum {
  id: string; name: string; description: string; date: string; location: string;
  tags: string[]; cover: string; photoCount: number; passwordProtected: boolean; passwordHint: string;
}
export interface RawAdminPhoto {
  id: number; src: string; alt: string; width: number; height: number;
}
export interface RawAdminProject {
  id: string; slug: string; title: string; published: string; draft: boolean; order: number;
  description: string; image: string; tags: string[]; links: { label: string; icon: string; value: string }[];
  status: string; lang: string; content?: string;
}

function numericMediaId(rawId: string): number {
  return Number.parseInt(rawId.replace(/\D/g, '').slice(0, 8) || '0', 10) || Math.abs(hash(rawId));
}

function hash(value: string): number {
  let result = 0;
  for (let index = 0; index < value.length; index += 1) {
    result = (result * 31 + value.charCodeAt(index)) >>> 0;
  }
  return result;
}
