import { login, logout, restoreSession } from '../lib/admin';

// 认证已迁移到会话令牌（Bearer + X-CSRF-Token），由 lib/admin.ts 统一管理。
export const authApi = {
  login: (username: string, password: string) => login(username, password),
  logout: () => logout(),
  me: async () => {
    const session = await restoreSession();
    if (!session) throw new Error('登录状态已失效，请重新登录');
    return session.user;
  },
};
