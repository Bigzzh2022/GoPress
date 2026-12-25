import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, isRouteErrorResponse, Navigate, useRouteError } from 'react-router-dom';

import { AdminLayout } from '../layouts/AdminLayout';
import { PublicLayout } from '../layouts/PublicLayout';
import { fetchPublicConfigs } from '../lib/api';
import { ProtectedRoute } from './ProtectedRoute';
import { FeatureGate } from './FeatureGate';
import { queryClient } from './queryClient';
import type { SiteFeatureKey } from '../types';

const HomePage = lazy(() => import('../pages/public/HomePage'));
const PostsPage = lazy(() => import('../pages/public/PostsPage'));
const PostDetailPage = lazy(() => import('../pages/public/PostDetailPage'));
const ArchivePage = lazy(() => import('../pages/public/ArchivePage'));
const CategoriesPage = lazy(() => import('../pages/public/CategoriesPage'));
const TagsPage = lazy(() => import('../pages/public/TagsPage'));
const SearchPage = lazy(() => import('../pages/public/SearchPage'));
const AboutPage = lazy(() => import('../pages/public/AboutPage'));
const NotFoundPage = lazy(() => import('../pages/public/NotFoundPage'));
const SeriesPage = lazy(() => import('../pages/public/SeriesPage'));
const DynamicPage = lazy(() => import('../pages/public/DynamicPage'));
const FriendsPage = lazy(() => import('../pages/public/FriendsPage'));
const GalleryPage = lazy(() => import('../pages/public/GalleryPage'));
const GalleryDetailPage = lazy(() => import('../pages/public/GalleryDetailPage'));
const SponsorPage = lazy(() => import('../pages/public/SponsorPage'));
const GuestbookPage = lazy(() => import('../pages/public/GuestbookPage'));
const BilibiliPage = lazy(() => import('../pages/public/BilibiliPage'));
const BangumiPage = lazy(() => import('../pages/public/BangumiPage'));
const VndbPage = lazy(() => import('../pages/public/VndbPage'));
const MyAnimeListPage = lazy(() => import('../pages/public/MyAnimeListPage'));
const BooknavPage = lazy(() => import('../pages/public/BooknavPage'));
const ProjectsPage = lazy(() => import('../pages/public/ProjectsPage'));
const ProjectDetailPage = lazy(() => import('../pages/public/ProjectDetailPage'));
const SubscribePage = lazy(() => import('../pages/public/SubscribePage'));

const LoginPage = lazy(() => import('../pages/admin/LoginPage'));
const DashboardPage = lazy(() => import('../pages/admin/DashboardPage'));
const AdminPostsPage = lazy(() => import('../pages/admin/PostsPage'));
const PostEditorPage = lazy(() => import('../pages/admin/PostEditorPage'));
const AdminCategoriesPage = lazy(() => import('../pages/admin/CategoriesPage'));
const AdminTagsPage = lazy(() => import('../pages/admin/TagsPage'));
const MediaPage = lazy(() => import('../pages/admin/MediaPage'));
const SettingsPage = lazy(() => import('../pages/admin/SettingsPage'));
const SystemUpdatePage = lazy(() => import('../pages/admin/SystemUpdatePage'));
const PageContentsPage = lazy(() => import('../pages/admin/PageContentsPage'));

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

function gated(feature: SiteFeatureKey, node: ReactNode) {
  return load(<FeatureGate feature={feature}>{node}</FeatureGate>);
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

const siteLoader = async () => {
  await Promise.allSettled([
    queryClient.ensureQueryData({ queryKey: ['public', 'configs'], queryFn: fetchPublicConfigs }),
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
      { path: 'posts/:slug', element: load(<PostDetailPage />) },
      { path: 'archive', element: gated('archive', <ArchivePage />) },
      { path: 'categories', element: gated('categories', <CategoriesPage />) },
      { path: 'tags', element: gated('tags', <TagsPage />) },
      { path: 'search', element: gated('search', <SearchPage />) },
      { path: 'about', element: gated('about', <AboutPage />) },
      { path: 'series', element: gated('series', <SeriesPage />) },
      { path: 'dynamic', element: gated('dynamic', <DynamicPage />) },
      { path: 'dynamics', element: <Navigate to="/dynamic" replace /> },
      { path: 'friends', element: gated('friends', <FriendsPage />) },
      { path: 'gallery', element: gated('gallery', <GalleryPage />) },
      { path: 'gallery/:id', element: gated('gallery', <GalleryDetailPage />) },
      { path: 'sponsor', element: gated('sponsor', <SponsorPage />) },
      { path: 'guestbook', element: gated('guestbook', <GuestbookPage />) },
      { path: 'bilibili', element: gated('bilibili', <BilibiliPage />) },
      { path: 'bangumi', element: gated('bangumi', <BangumiPage />) },
      { path: 'vndb', element: gated('vndb', <VndbPage />) },
      { path: 'myanimelist', element: gated('mal', <MyAnimeListPage />) },
      { path: 'mal', element: <Navigate to="/myanimelist" replace /> },
      { path: 'booknav', element: gated('booknav', <BooknavPage />) },
      { path: 'projects', element: gated('projects', <ProjectsPage />) },
      { path: 'projects/:slug', element: gated('projects', <ProjectDetailPage />) },
      { path: 'rss', element: load(<SubscribePage kind="rss" />) },
      { path: 'atom', element: load(<SubscribePage kind="atom" />) },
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
          { path: 'comments', element: load(<NavigateToSettings tab="comments" />) },
          { path: 'media', element: load(<MediaPage />) },
          { path: 'pages', element: load(<PageContentsPage />) },
          { path: 'settings', element: load(<SettingsPage />) },
          { path: 'update', element: load(<SystemUpdatePage />) },
          { path: 'profile', element: load(<NavigateToSettings tab="profile" />) },
          { path: '*', element: load(<NotFoundPage />) },
        ],
      },
    ],
  },
]);

function NavigateToSettings({ tab }: { tab: string }) {
  return <Navigate to={`/admin/settings?tab=${tab}`} replace />;
}
