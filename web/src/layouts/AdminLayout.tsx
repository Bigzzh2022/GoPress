import { useMemo, useState } from 'react';
import { Avatar, Dropdown, Drawer, Layout, Menu, Button } from 'antd';
import {
  DashboardOutlined, FileTextOutlined, FolderOutlined, TagsOutlined,
  UserOutlined, MenuFoldOutlined, MenuUnfoldOutlined, LogoutOutlined,
  GlobalOutlined, MenuOutlined, SettingOutlined, CloudSyncOutlined,
  PictureOutlined, AppstoreOutlined,
} from '@ant-design/icons';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { logout as logoutRequest } from '../lib/admin';
import { queryClient } from '../app/queryClient';
import { useAuthStore } from '../stores/authStore';
import { useUIStore } from '../stores/uiStore';

const { Header, Sider, Content } = Layout;

const menuItems = [
  { key: '/admin', icon: <DashboardOutlined />, label: '工作台' },
  { key: '/admin/posts', icon: <FileTextOutlined />, label: '文章管理' },
  { key: '/admin/categories', icon: <FolderOutlined />, label: '分类管理' },
  { key: '/admin/tags', icon: <TagsOutlined />, label: '标签管理' },
  { key: '/admin/pages', icon: <AppstoreOutlined />, label: '页面内容' },
  { key: '/admin/media', icon: <PictureOutlined />, label: '媒体库' },
  { key: '/admin/settings', icon: <SettingOutlined />, label: '站点设置' },
  { key: '/admin/update', icon: <CloudSyncOutlined />, label: '检查更新' },
];

const menuItemsConfig: NonNullable<Parameters<typeof Menu>[0]['items']> = [
  menuItems[0],
  {
    type: 'group',
    key: 'group-content',
    label: '内容管理',
    children: [menuItems[1], menuItems[2], menuItems[3], menuItems[4], menuItems[5]],
  },
  {
    type: 'group',
    key: 'group-site',
    label: '站点管理',
    children: [menuItems[6], menuItems[7]],
  },
];

function pageTitle(pathname: string): string {
  if (pathname === '/admin') return '工作台';
  if (pathname === '/admin/posts/new') return '写新文章';
  if (/^\/admin\/posts\/[^/]+\/edit$/.test(pathname)) return '编辑文章';
  if (pathname.startsWith('/admin/posts')) return '文章管理';
  if (pathname.startsWith('/admin/categories')) return '分类管理';
  if (pathname.startsWith('/admin/tags')) return '标签管理';
  if (pathname.startsWith('/admin/pages')) return '页面内容管理';
  if (pathname.startsWith('/admin/media')) return '媒体库';
  if (pathname.startsWith('/admin/update')) return '检查更新';
  if (pathname.startsWith('/admin/settings') || pathname.startsWith('/admin/profile') || pathname.startsWith('/admin/comments')) return '站点设置';
  return '控制端';
}

export function AdminLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { sidebarCollapsed, toggleSidebar } = useUIStore();
  const { username, clearAuth } = useAuthStore();
  const selectedKey = useMemo(() => {
    const path = location.pathname;
    if (path.startsWith('/admin/posts')) return '/admin/posts';
    if (path.startsWith('/admin/pages')) return '/admin/pages';
    if (path.startsWith('/admin/settings') || path.startsWith('/admin/profile') || path.startsWith('/admin/comments')) return '/admin/settings';
    return menuItems.find((item) => item.key !== '/admin' && path.startsWith(item.key))?.key || '/admin';
  }, [location.pathname]);
  const logout = useMutation({
    mutationFn: logoutRequest,
    onSettled: () => {
      clearAuth();
      queryClient.clear();
      navigate('/admin/login', { replace: true });
    },
  });

  const menu = <Menu theme="dark" mode="inline" items={menuItemsConfig} selectedKeys={[selectedKey]} onClick={({ key }) => { navigate(key); setMobileOpen(false); }} />;
  const sidebar = <><Link to="/admin" className="admin-brand"><span>G</span>{!sidebarCollapsed && <div>GoPress<small>CONTENT STUDIO</small></div>}</Link>{menu}<div className="admin-sidebar-note">{!sidebarCollapsed && <><span>管理提示</span><p>文章、标签与站点展示集中在控制端维护，保存后公开站点立即按配置呈现。</p></>}</div></>;

  return (
    <Layout className="admin-shell">
      <Sider className="admin-sider" width={236} collapsedWidth={76} collapsed={sidebarCollapsed} trigger={null} breakpoint="lg">{sidebar}</Sider>
      <Drawer className="admin-mobile-drawer" placement="left" open={mobileOpen} onClose={() => setMobileOpen(false)} width={250} closable={false} styles={{ body: { padding: 0, background: '#202521' } }}>{sidebar}</Drawer>
      <Layout>
        <Header className="admin-header">
          <div className="admin-header-left">
            <Button type="text" className="desktop-collapse" icon={sidebarCollapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />} onClick={toggleSidebar} aria-label="折叠侧边栏" />
            <Button type="text" className="mobile-collapse" icon={<MenuOutlined />} onClick={() => setMobileOpen(true)} aria-label="打开后台导航" />
            <div><strong>{pageTitle(location.pathname)}</strong><span>集中管理内容与公开站点展示</span></div>
          </div>
          <div className="admin-header-actions">
            <Button icon={<GlobalOutlined />} onClick={() => window.open('/', '_blank', 'noopener,noreferrer')}>查看站点</Button>
            <Dropdown menu={{ items: [{ key: 'profile', icon: <UserOutlined />, label: '公开资料设置', onClick: () => navigate('/admin/settings?tab=profile') }, { type: 'divider' }, { key: 'logout', icon: <LogoutOutlined />, label: '退出登录', danger: true, onClick: () => logout.mutate() }] }} placement="bottomRight">
              <button className="admin-user" aria-label="打开用户菜单"><Avatar size={34}>{username?.slice(0, 1) || 'A'}</Avatar><span><strong>{username || '管理员'}</strong><small>admin</small></span></button>
            </Dropdown>
          </div>
        </Header>
        <Content className="admin-content"><Outlet /></Content>
      </Layout>
    </Layout>
  );
}
