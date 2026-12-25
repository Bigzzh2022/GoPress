import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Spin } from 'antd';
import { restoreSession } from '../lib/admin';
import { useAuthStore } from '../stores/authStore';

export function ProtectedRoute() {
  const { token, authReady, setAuth, setAuthReady } = useAuthStore();
  const location = useLocation();

  useEffect(() => {
    if (!token && !authReady) {
      restoreSession()
        .then((session) => {
          if (session) setAuth(session.token, session.username);
          else setAuthReady(true);
        })
        .catch(() => setAuthReady(true));
    }
  }, [token, authReady, setAuth, setAuthReady]);

  if (!authReady) return <div className="admin-boot"><Spin size="large" fullscreen tip="正在恢复登录状态" /></div>;
  if (!token) return <Navigate to="/admin/login" replace state={{ from: location }} />;
  return <Outlet />;
}
