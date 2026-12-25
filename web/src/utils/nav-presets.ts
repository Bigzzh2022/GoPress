import type { ThemeNavLink } from '../types';

/** Firefly 导航栏预设链接（对应 navBarConfig 文档 LinkPresets）。 */
export const navLinkPresets: { key: string; label: string; link: ThemeNavLink }[] = [
  { key: 'home', label: '主页', link: { name: '主页', url: '/', icon: 'home', external: false } },
  { key: 'archive', label: '归档', link: { name: '归档', url: '/archive', icon: 'archive', external: false, pageKey: 'archive' } },
  { key: 'categories', label: '分类', link: { name: '分类', url: '/categories', icon: 'folder', external: false, pageKey: 'categories' } },
  { key: 'tags', label: '标签', link: { name: '标签', url: '/tags', icon: 'tag', external: false, pageKey: 'tags' } },
  { key: 'series', label: '系列', link: { name: '系列', url: '/series', icon: 'list', external: false, pageKey: 'series' } },
  { key: 'friends', label: '友链', link: { name: '友链', url: '/friends', icon: 'link', external: false, pageKey: 'friends' } },
  { key: 'sponsor', label: '打赏', link: { name: '打赏', url: '/sponsor', icon: 'heart', external: false, pageKey: 'sponsor' } },
  { key: 'guestbook', label: '留言板', link: { name: '留言板', url: '/guestbook', icon: 'message', external: false, pageKey: 'guestbook' } },
  { key: 'about', label: '关于', link: { name: '关于我', url: '/about', icon: 'info', external: false, pageKey: 'about' } },
  { key: 'bangumi', label: '番组计划', link: { name: '番组计划', url: '/bangumi', icon: 'tv', external: false, pageKey: 'bangumi' } },
  { key: 'gallery', label: '相册', link: { name: '相册', url: '/gallery', icon: 'image', external: false, pageKey: 'gallery' } },
  { key: 'dynamic', label: '动态', link: { name: '动态', url: '/dynamic', icon: 'clock', external: false, pageKey: 'dynamic' } },
  { key: 'booknav', label: '书签导航', link: { name: '书签导航', url: '/booknav', icon: 'bookmark', external: false, pageKey: 'booknav' } },
  { key: 'bilibili', label: '哔哩哔哩', link: { name: '哔哩哔哩', url: '/bilibili', icon: 'tv', external: false, pageKey: 'bilibili' } },
  { key: 'vndb', label: 'VNDB', link: { name: 'VNDB', url: '/vndb', icon: 'gamepad', external: false, pageKey: 'vndb' } },
  { key: 'mal', label: 'MyAnimeList', link: { name: 'MyAnimeList', url: '/myanimelist', icon: 'tv', external: false, pageKey: 'mal' } },
  { key: 'projects', label: '项目', link: { name: '项目', url: '/projects', icon: 'code', external: false, pageKey: 'projects' } },
  { key: 'rss', label: '订阅 RSS', link: { name: '订阅', url: '/rss', icon: 'rss', external: false } },
];

export const navGroupPresets: { label: string; link: ThemeNavLink }[] = [
  {
    label: '文章分组（归档 / 分类 / 标签 / 系列）',
    link: {
      name: '文章', url: '#', icon: 'article', external: false,
      children: [
        { name: '归档', url: '/archive', icon: 'archive', external: false, pageKey: 'archive' },
        { name: '分类', url: '/categories', icon: 'folder', external: false, pageKey: 'categories' },
        { name: '标签', url: '/tags', icon: 'tag', external: false, pageKey: 'tags' },
        { name: '系列', url: '/series', icon: 'list', external: false, pageKey: 'series' },
      ],
    },
  },
  {
    label: '社交分组（友链 / 留言板 / 打赏）',
    link: {
      name: '社交', url: '#', icon: 'link', external: false,
      children: [
        { name: '友链', url: '/friends', icon: 'link', external: false, pageKey: 'friends' },
        { name: '留言板', url: '/guestbook', icon: 'message', external: false, pageKey: 'guestbook' },
        { name: '打赏', url: '/sponsor', icon: 'heart', external: false, pageKey: 'sponsor' },
      ],
    },
  },
  {
    label: '我的分组（相册 / 动态 / 番组计划 / 书签导航）',
    link: {
      name: '我的', url: '#', icon: 'user', external: false,
      children: [
        { name: '相册', url: '/gallery', icon: 'image', external: false, pageKey: 'gallery' },
        { name: '动态', url: '/dynamic', icon: 'clock', external: false, pageKey: 'dynamic' },
        { name: '番组计划', url: '/bangumi', icon: 'tv', external: false, pageKey: 'bangumi' },
        { name: '书签导航', url: '/booknav', icon: 'bookmark', external: false, pageKey: 'booknav' },
      ],
    },
  },
  {
    label: '追番收藏分组（番组计划 / VNDB / MyAnimeList / 哔哩哔哩）',
    link: {
      name: '追番收藏', url: '#', icon: 'tv', external: false,
      children: [
        { name: '番组计划', url: '/bangumi', icon: 'tv', external: false, pageKey: 'bangumi' },
        { name: 'VNDB', url: '/vndb', icon: 'gamepad', external: false, pageKey: 'vndb' },
        { name: 'MyAnimeList', url: '/myanimelist', icon: 'tv', external: false, pageKey: 'mal' },
        { name: '哔哩哔哩', url: '/bilibili', icon: 'tv', external: false, pageKey: 'bilibili' },
      ],
    },
  },
];
