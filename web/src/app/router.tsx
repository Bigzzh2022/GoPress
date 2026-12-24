import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, isRouteErrorResponse, useRouteError } from 'react-router-dom';

import { AdminLayout } from '../layouts/AdminLayout';
import { PublicLayout } from '../layouts/PublicLayout';
import { blogApi } from '../api/blog';
import { ProtectedRoute } from './ProtectedRoute';
import { queryClient } from './queryClient';

const HomePage = lazy(() => import('../pages/public/HomePage'));
const PostsPage = lazy(() => import('../pages/public/PostsPage'));
const PostDetailPage = lazy(() => import('../pages/public/PostDetailPage'));
const ArchivePage = lazy(() => import('../pages/public/ArchivePage'));
const CategoriesPage = lazy(() => import('../pages/public/CategoriesPage'));
const TagsPage = lazy(() => import('../pages/public/TagsPage'));
const SearchPage = lazy(() => import('../pages/public/SearchPage'));
const AboutPage = lazy(() => import('../pages/public/AboutPage'));
const NotFoundPage = lazy(() => import('../pages/public/NotFoundPage'));
const LoginPage = lazy(() => import('../pages/admin/LoginPage'));
const DashboardPage = lazy(() => import('../pages/admin/DashboardPage'));
const AdminPostsPage = lazy(() => import('../pages/admin/PostsPage'));
const PostEditorPage = lazy(() => import('../pages/admin/PostEditorPage'));
const AdminCategoriesPage = lazy(() => import('../pages/admin/CategoriesPage'));
const AdminTagsPage = lazy(() => import('../pages/admin/TagsPage'));
const CommentsPage = lazy(() => import('../pages/admin/CommentsPage'));
const MediaPage = lazy(() => import('../pages/admin/MediaPage'));
const SettingsPage = lazy(() => import('../pages/admin/SettingsPage'));
const SystemUpdatePage = lazy(() => import('../pages/admin/SystemUpdatePage'));
const ProfilePage = lazy(() => import('../pages/admin/ProfilePage'));

function RouteLoading() {
  return (
    <div className="route-loading" role="status">
      <span className="route-loader-spinner" aria-hidden="true" />
      <span>正在载入页面…</span>
    </div>
  );
}

function load(page: ReactNode) {
  return <Suspense fallback={<RouteLoading />}>{page}</Suspense>;
}

function RouteError() {
  const error = useRouteError();
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error ? error.message : '未知错误';
  return (
    <div className="route-loading" role="alert">
      <strong>页面加载失败</strong>
      <span>{message}</span>
      <a href="/">返回首页</a>
    </div>
  );
}

// loader 复用组件使用的查询键，首屏直接命中缓存，避免重复请求。
function ensure<T>(key: readonly unknown[], fn: () => Promise<T>) {
  return queryClient.ensureQueryData({ queryKey: key as unknown[], queryFn: fn });
}

const siteLoader = async () => {
  await Promise.allSettled([
    ensure(['public', 'settings'], blogApi.settings),
    ensure(['public', 'profile'], blogApi.profile),
  ]);
  return null;
};

const postLoader = async ({ params }: { params: Record<string, string | undefined> }) => {
  const slug = params.slug;
  if (!slug) return null;
  await Promise.allSettled([
    ensure(['public', 'post', slug], () => blogApi.post(slug)),
    ensure(['public', 'related', slug], () => blogApi.related(slug)),
  ]);
  return null;
};

export const router = createBrowserRouter([
  {
    element: <PublicLayout />,
    errorElement: <RouteError />,
    loader: siteLoader,
    children: [
      { index: true, element: load(<HomePage />) },
      { path: 'posts', element: load(<PostsPage />) },
      { path: 'posts/:slug', loader: postLoader, element: load(<PostDetailPage />) },
      {
        path: 'archive', loader: async () => { await ensure(['public', 'archives'], blogApi.archives); return null; },
        element: load(<ArchivePage />),
      },
      {
        path: 'categories', loader: async () => { await ensure(['public', 'categories'], blogApi.categories); return null; },
        element: load(<CategoriesPage />),
      },
      {
        path: 'tags', loader: async () => { await ensure(['public', 'tags'], blogApi.tags); return null; },
        element: load(<TagsPage />),
      },
      { path: 'search', element: load(<SearchPage />) },
      { path: 'about', element: load(<AboutPage />) },
      { path: '*', element: load(<NotFoundPage />) },
    ],
  },
  { path: '/admin/login', element: load(<LoginPage />) },
  {
    element: <ProtectedRoute />,
    errorElement: <RouteError />,
    children: [
      {
        path: '/admin',
        element: <AdminLayout />,
        children: [
          { index: true, element: load(<DashboardPage />) },
          { path: 'posts', element: load(<AdminPostsPage />) },
          { path: 'posts/new', element: load(<PostEditorPage />) },
          { path: 'posts/:id/edit', element: load(<PostEditorPage />) },
          { path: 'categories', element: load(<AdminCategoriesPage />) },
          { path: 'tags', element: load(<AdminTagsPage />) },
          { path: 'comments', element: load(<CommentsPage />) },
          { path: 'media', element: load(<MediaPage />) },
          { path: 'settings', element: load(<SettingsPage />) },
          { path: 'update', element: load(<SystemUpdatePage />) },
          { path: 'profile', element: load(<ProfilePage />) },
          { path: '*', element: load(<NotFoundPage />) },
        ],
      },
    ],
  },
]);
