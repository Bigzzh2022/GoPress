import axios, { type AxiosRequestConfig } from 'axios';

import type {
  AdminComment,
  AdminCommentQuery,
  AdminPostQuery,
  AuthPayload,
  BatchAction,
  Category,
  DashboardData,
  MediaItem,
  MediaQuery,
  Paginated,
  PasswordPayload,
  PostDetail,
  PostPayload,
  PostStatus,
  PostSummary,
  SiteSettings,
  Tag,
  UpdateStatus,
  User,
} from '../types';
import {
  ApiError,
  fetchProfile,
  fetchSettings,
  fetchCategories,
  fetchTags,
  parsePostDetail,
  parsePostPage,
  parsePostSummary,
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

export async function login(username: string, password: string): Promise<AuthPayload> {
  const data = await request<{ token: string; csrfToken: string; expiresAt: string }>({
    method: 'POST', url: '/auth/login', data: { username, password },
  });
  token = data.token;
  csrfToken = data.csrfToken;
  writeStorage(TOKEN_KEY, token);
  writeStorage(CSRF_KEY, csrfToken);
  return {
    access_token: token,
    user: { id: 1, name: username, email: '', avatar: '', bio: '', role: 'admin' },
  };
}

export async function restoreSession(): Promise<AuthPayload | null> {
  if (!token) return null;
  try {
    const data = await request<{ authenticated: boolean; username: string; csrfToken: string }>({
      method: 'GET', url: '/auth/session',
    });
    csrfToken = data.csrfToken;
    writeStorage(CSRF_KEY, csrfToken);
    return {
      access_token: token,
      user: { id: 1, name: data.username, email: '', avatar: '', bio: '', role: 'admin' },
    };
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

// 新后端以 slug 作为文章主键，这里保留旧页面使用的数字 ID 映射。
const postIds = new Map<number, string>();
const mediaIds = new Map<number, string>();

function rememberPost(post: PostSummary | PostDetail) {
  postIds.set(post.id, post.slug);
}

function slugOf(id: number): string {
  const slug = postIds.get(id);
  if (!slug) throw new ApiError('文章标识已失效，请刷新列表后重试', 10004, 404);
  return slug;
}

function rememberMedia(id: number, rawId: string) {
  mediaIds.set(id, rawId);
}

function mediaIdOf(id: number): string {
  const raw = mediaIds.get(id);
  if (!raw) throw new ApiError('媒体标识已失效，请刷新列表后重试', 10004, 404);
  return raw;
}

type EditorPayload = PostPayload & { category_name?: string; tag_names?: string[] };

function createBody(payload: EditorPayload) {
  return {
    slug: payload.slug || undefined,
    title: payload.title,
    content: payload.content_md,
    frontmatter: {
      description: payload.excerpt,
      image: payload.cover_image,
      category: payload.category_name ?? '',
      tags: payload.tag_names ?? [],
      draft: payload.status === 'draft',
      published: payload.published_at || undefined,
    },
  };
}

// PATCH 使用扁平字段（PatchInput），未提供的字段保持原值。
function patchBody(payload: EditorPayload) {
  return {
    slug: payload.slug || undefined,
    title: payload.title,
    content: payload.content_md,
    description: payload.excerpt,
    image: payload.cover_image,
    category: payload.category_name ?? '',
    tags: payload.tag_names ?? [],
    draft: payload.status === 'draft',
    published: payload.published_at || undefined,
  };
}

const unsupported = <T,>(message: string): Promise<T> =>
  Promise.reject(new ApiError(message, 10001, 400));

export const adminApi = {
  dashboard: async (): Promise<DashboardData> => {
    const data = await request<Record<string, number>>({ method: 'GET', url: '/admin/dashboard' });
    const [categories, tags, recent, trash] = await Promise.all([
      fetchCategories(), fetchTags(),
      adminApi.posts({ page: 1, page_size: 5 }),
      request<{ total: number }>({ method: 'GET', url: '/admin/posts/trash' }).catch(() => ({ total: 0 })),
    ]);
    return {
      post_count: data.postCount ?? 0,
      published_count: Math.max(0, (data.postCount ?? 0)),
      draft_count: data.draftCount ?? 0,
      trash_count: trash.total ?? 0,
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
    const post = parsePostDetail(await request({ method: 'GET', url: `/admin/posts/${encodeURIComponent(slugOf(id))}` }));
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
      method: 'PATCH', url: `/admin/posts/${encodeURIComponent(slugOf(id))}`, data: patchBody(payload),
    }));
    rememberPost(post);
    return post;
  },
  deletePost: (id: number) => request({ method: 'DELETE', url: `/admin/posts/${encodeURIComponent(slugOf(id))}` }),
  restorePost: async (id: number): Promise<PostDetail> => {
    const post = parsePostDetail(await request({
      method: 'POST', url: `/admin/posts/${encodeURIComponent(slugOf(id))}/restore`,
    }));
    rememberPost(post);
    return post;
  },
  purgePost: (id: number) => {
    void id;
    return unsupported<{ deleted: boolean }>('新后端不支持彻底删除，请清理 content/trash 下的文件');
  },
  batchPosts: (action: BatchAction, ids: number[]) => {
    void action; void ids;
    return unsupported<{ affected: number }>('新后端暂不支持批量操作，请逐篇处理');
  },
  setPostStatus: async (id: number, status: PostStatus): Promise<PostDetail> =>
    parsePostDetail(await request({
      method: 'PATCH', url: `/admin/posts/${encodeURIComponent(slugOf(id))}`,
      data: { draft: status === 'draft' },
    })),
  preview: async (content: string) =>
    request<{ html: string }>({ method: 'POST', url: '/admin/markdown/preview', data: { content } }),
  categories: async (): Promise<Category[]> => fetchCategories(),
  createCategory: (_payload: Pick<Category, 'name' | 'slug' | 'description'>) =>
    unsupported<Category>('分类由文章 frontmatter 决定，请在文章中填写分类名'),
  updateCategory: (_id: number, _payload: Pick<Category, 'name' | 'slug' | 'description'>) =>
    unsupported<Category>('分类由文章 frontmatter 决定，请在文章中填写分类名'),
  deleteCategory: (_id: number) =>
    unsupported<{ deleted: boolean }>('分类由文章 frontmatter 决定，删除对应文章中的分类即可'),
  tags: async (): Promise<Tag[]> => fetchTags(),
  createTag: (_payload: Pick<Tag, 'name' | 'slug'>) =>
    unsupported<Tag>('标签由文章 frontmatter 决定，请在文章中填写标签'),
  updateTag: (_id: number, _payload: Pick<Tag, 'name' | 'slug'>) =>
    unsupported<Tag>('标签由文章 frontmatter 决定，请在文章中填写标签'),
  deleteTag: (_id: number) =>
    unsupported<{ deleted: boolean }>('标签由文章 frontmatter 决定，删除文章中的标签即可'),
  profile: async (): Promise<User> => {
    const profile = await fetchProfile();
    return { id: profile.id, name: profile.name, email: '', avatar: profile.avatar, bio: profile.bio, role: 'admin' };
  },
  updateProfile: async (payload: Pick<User, 'name' | 'email' | 'avatar' | 'bio'>): Promise<User> => {
    await request({
      method: 'PUT', url: '/admin/configs/profile',
      data: { name: payload.name, avatar: payload.avatar, bio: payload.bio },
    });
    return { ...(await adminApi.profile()) };
  },
  changePassword: (payload: PasswordPayload) => {
    void payload;
    return unsupported<{ updated: boolean }>('管理员密码由服务端环境变量 FIREFLY_ADMIN_PASSWORD 控制');
  },
  settings: (): Promise<SiteSettings> => fetchSettings(),
  updateSettings: async (payload: SiteSettings): Promise<SiteSettings> => {
    const theme = payload.theme;
    await Promise.all([
      request({ method: 'PUT', url: '/admin/configs/site', data: {
        title: payload.site_name, subtitle: payload.site_tagline, description: payload.site_description,
        startDate: theme.site_start_date,
      } }),
      request({ method: 'PUT', url: '/admin/configs/navbar', data: {
        title: theme.navbar_title,
        links: theme.nav_links.map((link) => ({ name: link.name, url: link.url, icon: link.icon, external: link.external })),
      } }),
      request({ method: 'PUT', url: '/admin/configs/sidebar', data: {
        enable: theme.sidebar_enabled, position: theme.sidebar_position,
      } }),
      request({ method: 'PUT', url: '/admin/configs/backgroundWallpaper', data: {
        desktop: theme.banner.desktop, mobile: theme.banner.mobile,
      } }),
      request({ method: 'PUT', url: '/admin/configs/announcement', data: {
        enable: theme.announcement.enable, title: theme.announcement.title, content: theme.announcement.content,
      } }),
      request({ method: 'PUT', url: '/admin/configs/displaySettings', data: {
        theme: theme.default_mode, hue: theme.theme_hue, postsPerPage: theme.posts_per_page,
      } }),
      request({ method: 'PUT', url: '/admin/configs/comment', data: { enabled: theme.comments_enabled } }),
    ]);
    return fetchSettings();
  },
  comments: (params: AdminCommentQuery): Promise<Paginated<AdminComment>> => {
    const page = params.page ?? 1;
    const pageSize = params.page_size ?? 20;
    return Promise.resolve({ items: [], total: 0, page, page_size: pageSize, total_pages: 0 });
  },
  commentsConfig: () => request<Record<string, unknown>>({ method: 'GET', url: '/comments/config' }),
  updateCommentsConfig: (patch: Record<string, unknown>) =>
    request<Record<string, unknown>>({ method: 'PUT', url: '/admin/comments/config', data: patch }),
  setCommentStatus: (_id: number, _status: 'pending' | 'approved') =>
    unsupported<{ updated: boolean }>('评论由第三方服务承载，新后端不存储评论'),
  deleteComment: (_id: number) =>
    unsupported<{ deleted: boolean }>('评论由第三方服务承载，新后端不存储评论'),
  media: async (params: MediaQuery): Promise<Paginated<MediaItem>> => {
    const payload = parsePostPage(await request({
      method: 'GET', url: '/admin/media',
      params: { page: params.page ?? 1, pageSize: params.page_size ?? 20, type: params.kind || undefined },
    }));
    const items = payload.items.map((item) => {
      const raw = item as { id: string; filename: string; url: string; type: string; size: number; mime: string; createdAt: string };
      const id = Number.parseInt(raw.id.replace(/\D/g, '').slice(0, 8) || '0', 10) || Math.abs(hash(raw.id));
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
    const id = Math.abs(hash(raw.id));
    rememberMedia(id, raw.id);
    return { id, original_name: raw.filename, url: raw.url, mime_type: raw.mime, size: raw.size, created_at: raw.createdAt };
  },
  deleteMedia: (id: number) => request({ method: 'DELETE', url: `/admin/media/${encodeURIComponent(mediaIdOf(id))}` }),
  siteStatus: async (): Promise<SiteBuildStatus> => {
    const data = await request<Record<string, unknown>>({ method: 'GET', url: '/admin/site/status' });
    return {
      building: Boolean(data.building),
      lastBuildAt: typeof data.lastBuildAt === 'string' ? data.lastBuildAt : null,
      lastBuildSuccess: Boolean(data.lastBuildSuccess),
      postCount: Number(data.postCount ?? 0),
      draftCount: Number(data.draftCount ?? 0),
    };
  },
  startBuild: () => request<{ buildId: string }>({ method: 'POST', url: '/admin/site/build' }),
};

export interface SiteBuildStatus {
  building: boolean;
  lastBuildAt: string | null;
  lastBuildSuccess: boolean;
  postCount: number;
  draftCount: number;
}

// SSE 需要携带 Bearer 令牌，EventSource 无法设置请求头，改用 fetch 流式读取。
export async function streamBuildLogs(
  buildId: string,
  handlers: { onLine: (line: string) => void; onDone: () => void },
  signal: AbortSignal,
): Promise<void> {
  const response = await fetch(`${baseURL}/admin/site/build/${encodeURIComponent(buildId)}/logs`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    signal,
  });
  if (!response.ok || !response.body) throw new ApiError('无法连接构建日志流', 10008, response.status);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let boundary = buffer.indexOf('\n\n');
    while (boundary >= 0) {
      const chunk = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      for (const row of chunk.split('\n')) {
        if (row.startsWith('data: ')) handlers.onLine(row.slice(6));
      }
      if (chunk.includes('event: done')) {
        handlers.onDone();
        return;
      }
      boundary = buffer.indexOf('\n\n');
    }
  }
  handlers.onDone();
}

function hash(value: string): number {
  let result = 0;
  for (let index = 0; index < value.length; index += 1) {
    result = (result * 31 + value.charCodeAt(index)) >>> 0;
  }
  return result;
}

export { http as adminHttp, clearSession };
