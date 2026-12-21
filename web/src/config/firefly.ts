/**
 * Firefly 主题默认配置。
 *
 * 运行时真正的配置来自后台「站点设置」接口返回的 theme 字段；
 * 这里的 defaultThemeConfig 仅作为接口不可用或旧版本数据缺失时的兜底，
 * 以及后台表单的初始值。组件不要直接读取本文件，统一使用
 * useSiteConfig()/SiteConfigProvider。
 */

import type { ThemeConfig } from '../types';

export const defaultSiteName = 'GoPress';
export const defaultSiteTagline = 'CODE & CURIOSITY';
export const defaultSiteDescription =
  '基于 Go、React 与 MySQL 的现代全栈博客，记录代码、系统与工程实践。';

export const defaultThemeConfig: ThemeConfig = {
  theme_hue: 165,
  default_mode: 'system',
  site_start_date: '2025-01-01',
  navbar_title: '',
  navbar_logo: '/firefly/logo-light.png',
  favicon: '/favicon.svg',
  copyright_name: '',
  powered_by: 'Powered by GoPress & Firefly',
  posts_per_page: 8,
  post_list: {
    mode: 'list',
    description_lines: 2,
    show_cover: true,
    show_published: true,
    show_category: true,
    show_tags: true,
    tag_count: 3,
    show_stats: true,
    show_words: true,
    show_reading_time: true,
  },
  category_bar: true,
  fold_article: true,
  sidebar_enabled: true,
  sidebar_position: 'both',
  hide_sidebar_on_post_page: false,
  post_navigation: true,
  related_posts: true,
  share: true,
  comments_enabled: true,
  comments_review: false,
  about_content: `## 关于这个站点

这是一个使用 Go、React 与 MySQL 构建的全栈博客。公开阅读站点采用 Firefly 主题的视觉语言：横幅壁纸、玻璃拟态导航栏、个人资料侧栏、卡片式文章列表，以及覆盖归档、分类、标签和搜索的完整阅读路径。

## 我在做什么

- 用 Go 构建可维护的后端服务，关注边界、可观测性与失败处理。
- 把前端当作产品来打磨，重视可访问性、响应式与阅读体验。
- 持续写作与复盘，让经验可以被检索、被讨论，也被时间检验。

## 联系我

如果你对文章内容有疑问，或者想聊聊工程实践，欢迎通过侧栏或页脚的联系方式与我交流。`,
  nav_links: [
    { name: '主页', url: '/', icon: 'home', external: false },
    {
      name: '文章',
      url: '#',
      icon: 'article',
      external: false,
      children: [
        { name: '归档', url: '/archive', icon: 'archive', external: false },
        { name: '分类', url: '/categories', icon: 'folder', external: false },
        { name: '标签', url: '/tags', icon: 'tag', external: false },
      ],
    },
    {
      name: '关于',
      url: '#',
      icon: 'info',
      external: false,
      children: [
        { name: '关于我', url: '/about', icon: 'info', external: false },
        { name: '全部文章', url: '/posts', icon: 'article', external: false },
      ],
    },
  ],
  social_links: [
    { name: 'Email', icon: 'mail', url: 'mailto:', show_name: false },
    { name: 'RSS', icon: 'rss', url: '/archive', show_name: false },
  ],
  banner: {
    enable: true,
    mode: 'banner',
    desktop: [
      '/firefly/wallpaper/d1.avif',
      '/firefly/wallpaper/d2.avif',
      '/firefly/wallpaper/d3.avif',
      '/firefly/wallpaper/d4.avif',
      '/firefly/wallpaper/d5.avif',
      '/firefly/wallpaper/d6.avif',
    ],
    mobile: [
      '/firefly/mobile/m1.avif',
      '/firefly/mobile/m2.avif',
      '/firefly/mobile/m3.avif',
      '/firefly/mobile/m4.avif',
      '/firefly/mobile/m5.avif',
      '/firefly/mobile/m6.avif',
    ],
    dim_opacity: 0.2,
    title: '',
    subtitles: ['记录代码、系统与工程实践', '保持好奇，持续构建', '把经验写下来，让时间检验'],
    typewriter: true,
    interval: 6000,
    transition: 'zoom',
  },
  announcement: {
    enable: false,
    title: '',
    content: '',
    closable: true,
    link_enabled: false,
    link_text: '了解更多',
    link_url: '/about',
    external: false,
  },
  sidebar: {
    left: [
      { type: 'profile', enable: true, collapse_threshold: 0, hide_on_post_page: false },
      { type: 'announcement', enable: true, collapse_threshold: 0, hide_on_post_page: false },
      { type: 'categories', enable: true, collapse_threshold: 5, hide_on_post_page: false },
      { type: 'tags', enable: true, collapse_threshold: 10, hide_on_post_page: false },
    ],
    right: [
      { type: 'stats', enable: true, collapse_threshold: 0, hide_on_post_page: false },
      { type: 'site_info', enable: true, collapse_threshold: 0, hide_on_post_page: false },
    ],
    mobile: [
      { type: 'profile', enable: true, collapse_threshold: 0, hide_on_post_page: false },
      { type: 'announcement', enable: true, collapse_threshold: 0, hide_on_post_page: false },
      { type: 'categories', enable: true, collapse_threshold: 5, hide_on_post_page: false },
      { type: 'tags', enable: true, collapse_threshold: 10, hide_on_post_page: false },
      { type: 'stats', enable: true, collapse_threshold: 0, hide_on_post_page: false },
    ],
  },
};
