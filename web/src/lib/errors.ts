import axios from 'axios';

import { ApiError } from './api';

// 后端返回的少量英文业务提示映射为可读中文，其余直接透传后端中文 message。
const knownMessages = new Map<string, string>([
  ['too many requests', '请求过于频繁，请稍后再试。'],
  ['too many login attempts', '登录尝试过于频繁，请稍后再试。'],
  ['missing bearer token', '缺少认证信息，请重新登录。'],
  ['unauthorized', '登录状态已失效，请重新登录。'],
]);

function localize(message: string, fallback: string): string {
  const trimmed = message.trim();
  if (!trimmed || trimmed === 'Internal Server Error') return fallback;
  return knownMessages.get(trimmed.toLowerCase()) ?? trimmed;
}

export function getErrorMessage(error: unknown, fallback = '请求未能完成，请稍后重试。'): string {
  // lib/api 与 lib/admin 的请求拦截器已将 { code, message } 信封转换为 ApiError。
  if (error instanceof ApiError) {
    return localize(error.message, fallback);
  }
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { message?: unknown; error?: { message?: unknown } }
      | undefined;
    const raw = data && typeof data === 'object'
      ? (typeof data.message === 'string' ? data.message : typeof data.error?.message === 'string' ? data.error.message : '')
      : '';
    if (raw) return localize(raw, fallback);
    if (error.response?.status === 401) return '登录状态已失效，请重新登录。';
    if (error.response?.status === 403) return '没有权限执行该操作（CSRF 校验失败或登录已过期）。';
    if (error.response?.status === 429) return '请求过于频繁，请稍后再试。';
    return error.message || fallback;
  }
  if (error instanceof Error && error.message) {
    return localize(error.message, fallback);
  }
  return fallback;
}
