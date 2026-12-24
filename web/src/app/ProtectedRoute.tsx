import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Spin } from 'antd';
import { restoreSession } from '../lib/admin';
import { useAuthStore } from '../stores/authStore';

export function ProtectedRoute() {
  const { accessToken, authReady, setAuth, setAuthReady } = useAuthStore();
  const location = useLocation();

  useEffect(() => {
    if (!accessToken && !authReady) {
      restoreSession()
        .then((session) => {
          if (session) setAuth(session.access_token, session.user);
          else setAuthReady(true);
        })
        .catch(() => setAuthReady(true));
    }
  }, [accessToken, authReady, setAuth, setAuthReady]);

  if (!authReady) return <div className="admin-boot"><Spin size="large" tip="正在恢复登录状态" /></div>;
  if (!accessToken) return <Navigate to="/admin/login" replace state={{ from: location }} />;
  return <Outlet />;
}
