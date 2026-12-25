import { useState } from 'react';
import { Button, Form, Input } from 'antd';
import { ArrowRightOutlined, LockOutlined, UserOutlined, CheckCircleFilled } from '@ant-design/icons';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { login as loginRequest } from '../../lib/admin';
import { getErrorMessage } from '../../lib/errors';
import { useDocumentTitle } from '../../app/hooks';
import { useAuthStore } from '../../stores/authStore';

interface LoginValues { username: string; password: string }

export default function LoginPage() {
  useDocumentTitle('后台登录');
  const { token, setAuth } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [form] = Form.useForm<LoginValues>();
  const [error, setError] = useState('');
  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/admin';
  const login = useMutation({
    mutationFn: ({ username, password }: LoginValues) => loginRequest(username, password),
    onSuccess: ({ token: nextToken, username: nextUser }) => {
      setAuth(nextToken, nextUser);
      navigate(from, { replace: true });
    },
    onError: (reason) => setError(getErrorMessage(reason, '登录失败，请检查用户名和密码。')),
  });

  if (token) return <Navigate to="/admin" replace />;
  return (
    <main className="login-page">
      <section className="login-story">
        <div className="login-story-brand"><span>G</span>GoPress</div>
        <div><p className="login-eyebrow">A QUIET PLACE FOR LOUD IDEAS</p><h1>让每一次思考，<br />都有清晰的归宿。</h1><p>从灵感草稿到正式发布，<br />在一个专注的空间里完成你的技术写作。</p></div>
        <div className="login-quote"><span>“</span><p>写作不是记录已知，<br />而是发现你真正理解了什么。</p></div>
        <small>GOPRESS CONTENT STUDIO · BUILT FOR WRITERS</small>
      </section>
      <section className="login-form-side">
        <div className="login-form-wrap">
          <div className="login-mobile-brand"><span>G</span>GoPress</div>
          <p className="login-form-kicker">WELCOME BACK</p><h2>欢迎回来</h2><p className="login-subtitle">登录内容工作台，继续你的创作。</p>
          <Form form={form} layout="vertical" size="large" onFinish={(values) => { setError(''); login.mutate(values); }} requiredMark={false}>
            <Form.Item name="username" label="用户名" rules={[{ required: true, message: '请输入用户名' }]}><Input prefix={<UserOutlined />} placeholder="admin" autoComplete="username" /></Form.Item>
            <Form.Item name="password" label="密码" rules={[{ required: true, message: '请输入密码' }]}><Input.Password prefix={<LockOutlined />} placeholder="输入你的密码" autoComplete="current-password" /></Form.Item>
            {error && <div className="login-error" role="alert">{error}</div>}
            <Button type="primary" htmlType="submit" block loading={login.isPending} className="login-submit">登录工作台 <ArrowRightOutlined /></Button>
          </Form>
          {import.meta.env.DEV && <div className="demo-account"><CheckCircleFilled /><div><strong>开发环境</strong><p>账号来自 FIREFLY_ADMIN_USER 与 FIREFLY_ADMIN_PASSWORD</p></div></div>}
          <p className="login-security"><LockOutlined /> 登录后使用会话令牌与 CSRF 双提交校验保护写操作。</p>
        </div>
      </section>
    </main>
  );
}
