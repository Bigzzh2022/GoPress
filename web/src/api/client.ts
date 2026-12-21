import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { useAuthStore } from '../stores/authStore';
import type { ApiErrorBody, ApiResponse, AuthPayload } from '../types';

export const api = axios.create({
  baseURL: '/api/v1',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

const refreshClient = axios.create({
  baseURL: '/api/v1',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

type RetryableRequest = InternalAxiosRequestConfig & { _retry?: boolean };
let refreshPromise: Promise<string> | null = null;

export function refreshSession(): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = refreshClient
      .post<ApiResponse<AuthPayload>>('/auth/refresh')
      .then((response) => {
        const { access_token, user } = response.data.data;
        useAuthStore.getState().setAuth(access_token, user);
        return access_token;
      })
      .catch((error: unknown) => {
        useAuthStore.getState().clearAuth();
        throw error;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiErrorBody>) => {
    const original = error.config as RetryableRequest | undefined;
    const isAuthRequest = ['/auth/login', '/auth/refresh', '/auth/logout'].includes(original?.url || '');

    if (
      error.response?.status !== 401 ||
      !original ||
      original._retry ||
      isAuthRequest
    ) {
      return Promise.reject(error);
    }

    original._retry = true;
    try {
      const token = await refreshSession();
      original.headers.Authorization = `Bearer ${token}`;
      return api(original);
    } catch (refreshError) {
      if (
        typeof window !== 'undefined' &&
        window.location.pathname.startsWith('/admin') &&
        window.location.pathname !== '/admin/login'
      ) {
        window.location.replace('/admin/login');
      }
      return Promise.reject(refreshError);
    }
  },
);

const backendMessages = new Map<string, string>([
  ['post slug already exists, including posts in the recycle bin', '文章别名已存在，回收站中的文章也会占用该别名。'],
  ['email already exists', '该邮箱已被使用，请更换邮箱。'],
  ['invalid email or password', '邮箱或密码错误。'],
  ['too many login attempts', '登录尝试过于频繁，请稍后再试。'],
  ['too many refresh attempts', '登录状态刷新过于频繁，请稍后再试。'],
  ['invalid comment query', '评论查询参数无效。'],
  ['invalid comment status', '评论状态无效。'],
  ['invalid comment id', '评论 ID 无效。'],
  ['missing bearer token', '缺少认证信息，请重新登录。'],
  ['invalid or expired access token', '认证信息无效或已过期，请重新登录。'],
  ['access token has been revoked', '认证信息已失效，请重新登录。'],
  ['missing refresh token', '缺少登录凭证，请重新登录。'],
  ['invalid refresh token', '登录凭证无效，请重新登录。'],
  ['invalid refresh session', '登录状态无效，请重新登录。'],
]);

function localizeBackendMessage(message: string, config?: InternalAxiosRequestConfig) {
  if (message === 'too many requests') {
    const isCommentCreate = config?.method?.toUpperCase() === 'POST'
      && /^\/posts\/[^/]+\/comments\/?$/.test(config.url || '');
    return isCommentCreate
      ? '评论提交过于频繁，请稍后再试。'
      : '公开内容请求过于频繁，请稍后再试。';
  }
  return backendMessages.get(message) ?? message;
}

export function getErrorMessage(error: unknown, fallback = '请求未能完成，请稍后重试。') {
  if (axios.isAxiosError<ApiErrorBody>(error)) {
    const message = error.response?.data?.error?.message;
    if (message) return localizeBackendMessage(message, error.config);
    return error.message || fallback;
  }
  return error instanceof Error ? error.message : fallback;
}
