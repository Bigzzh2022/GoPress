/**
 * Firefly 主题配置。
 *
 * 该文件对应 Firefly 原项目的 src/config 目录：站点、导航栏、个人资料、
 * 公告、侧边栏组件与横幅壁纸的默认值都集中在这里，React 组件只读取
 * 配置，不把文案写死在页面里。后端返回的站点设置和个人资料会覆盖
 * 这里的可覆盖项（站点名、签名、头像、联系方式）。
 */

export type ThemeMode = 'light' | 'dark' | 'system';
export type NavbarMode = 'static' | 'fixed' | 'dynamic';

export interface SiteConfig {
  title: string;
  subtitle: string;
  description: string;
  themeColor: {
    hue: number;
    defaultMode: ThemeMode;
  };
  pageWidth: number;
  navbar: {
    title: string;
    logo: string;
    widthFull: boolean;
    menuAlign: 'left' | 'center';
    navbarMode: NavbarMode;
  };
  siteStartDate: string;
  categoryBar: boolean;
  tagStyle: 'pill' | 'pill-gray' | 'rectangle';
  foldArticle: boolean;
  postListLayout: {
    defaultMode: 'list' | 'grid';
    mobileDefaultMode: 'list' | 'grid';
    coverPosition: 'left' | 'right';
    descriptionLines: number;
    showStatsIcons: boolean;
    tagsPosition: 'meta' | 'bottom';
    tagsBottomStyle: 'chip' | 'text';
    meta: {
      showPublished: boolean;
      showCategory: boolean;
      showTags: boolean;
      tagCount: number;
    };
    stats: {
      showPublished: boolean;
      showWords: boolean;
      showReadingTime: boolean;
    };
    grid: {
      columnWidth: number;
      coverFullWidth: boolean;
    };
  };
  pagination: {
    postsPerPage: number;
  };
  post: {
    showLastModified: boolean;
    outdatedThreshold: number;
    share: boolean;
    postNavigation: boolean;
    relatedPosts: boolean;
  };
}

export interface ProfileLink {
  name: string;
  icon: 'github' | 'mail' | 'rss' | 'atom' | 'link';
  url: string;
  showName?: boolean;
}

export interface ProfileConfig {
  avatar: string;
  name: string;
  bio: string;
  links: ProfileLink[];
}

export interface NavBarLink {
  name: string;
  url: string;
  icon: 'home' | 'article' | 'archive' | 'folder' | 'tag' | 'info' | 'link' | 'github' | 'search';
  external?: boolean;
  children?: NavBarLink[];
}

export interface BannerConfig {
  mode: 'banner' | 'fullscreen' | 'none';
  desktop: string[];
  mobile: string[];
  dimOpacity: number;
  homeText: {
    enable: boolean;
    title: string;
    titleSize: string;
    subtitle: string[];
    subtitleSize: string;
    typewriter: {
      enable: boolean;
      speed: number;
      deleteSpeed: number;
      pauseTime: number;
    };
    linksEnable: boolean;
    links: ProfileLink[];
  };
  carousel: {
    enable: boolean;
    interval: number;
    transitionEffect: 'fade' | 'zoom';
  };
}

export interface AnnouncementConfig {
  title: string;
  content: string;
  closable: boolean;
  link: {
    enable: boolean;
    text: string;
    url: string;
    external: boolean;
  };
}

export type WidgetType = 'profile' | 'announcement' | 'categories' | 'tags' | 'stats' | 'siteInfo';

export interface WidgetConfig {
  type: WidgetType;
  enable: boolean;
  showTitle?: boolean;
  showOnPostPage?: boolean;
  collapseThreshold?: number;
}

export interface SidebarConfig {
  enable: boolean;
  position: 'left' | 'right' | 'both';
  tabletSidebar: 'left' | 'right';
  hideSidebarOnPostPage: boolean;
  leftComponents: WidgetConfig[];
  rightComponents: WidgetConfig[];
  mobileBottomComponents: WidgetConfig[];
}

export const siteConfig: SiteConfig = {
  title: 'GoPress',
  subtitle: 'CODE & CURIOSITY',
  description:
    '基于 Go、React 与 MySQL 的现代全栈博客，记录代码、系统与工程实践。',
  themeColor: {
    hue: 165,
    defaultMode: 'system',
  },
  pageWidth: 100,
  navbar: {
    title: 'Firefly Blog',
    logo: '/firefly/logo-light.png',
    widthFull: false,
    menuAlign: 'center',
    navbarMode: 'dynamic',
  },
  siteStartDate: '2025-01-01',
  categoryBar: true,
  tagStyle: 'pill',
  foldArticle: true,
  postListLayout: {
    defaultMode: 'list',
    mobileDefaultMode: 'grid',
    coverPosition: 'right',
    descriptionLines: 2,
    showStatsIcons: true,
    tagsPosition: 'bottom',
    tagsBottomStyle: 'chip',
    meta: {
      showPublished: true,
      showCategory: true,
      showTags: true,
      tagCount: 3,
    },
    stats: {
      showPublished: true,
      showWords: true,
      showReadingTime: true,
    },
    grid: {
      columnWidth: 320,
      coverFullWidth: false,
    },
  },
  pagination: {
    postsPerPage: 8,
  },
  post: {
    showLastModified: true,
    outdatedThreshold: 30,
    share: true,
    postNavigation: true,
    relatedPosts: true,
  },
};

export const profileConfig: ProfileConfig = {
  avatar: '/firefly/avatar.avif',
  name: 'XiaYe',
  bio: "Hello, I'm XiaYe.",
  links: [
    { name: 'GitHub', icon: 'github', url: 'https://github.com/CuteLeaf' },
    { name: 'Email', icon: 'mail', url: 'mailto:xiaye@msn.com' },
    { name: 'RSS', icon: 'rss', url: '/archive' },
  ],
};

export const navBarConfig: NavBarLink[] = [
  { name: '主页', url: '/', icon: 'home' },
  {
    name: '文章',
    url: '#',
    icon: 'article',
    children: [
      { name: '归档', url: '/archive', icon: 'archive' },
      { name: '分类', url: '/categories', icon: 'folder' },
      { name: '标签', url: '/tags', icon: 'tag' },
    ],
  },
  {
    name: '关于',
    url: '#',
    icon: 'info',
    children: [
      { name: '关于我', url: '/about', icon: 'info' },
      { name: '全部文章', url: '/posts', icon: 'article' },
    ],
  },
  {
    name: '链接',
    url: '#',
    icon: 'link',
    children: [
      {
        name: 'GitHub',
        url: 'https://github.com/CuteLeaf/Firefly',
        icon: 'github',
        external: true,
      },
      {
        name: 'Firefly 主题',
        url: 'https://github.com/CuteLeaf/Firefly',
        icon: 'link',
        external: true,
      },
    ],
  },
];

export const bannerConfig: BannerConfig = {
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
  dimOpacity: 0.2,
  homeText: {
    enable: true,
    title: 'Lovely firefly!',
    titleSize: '4.5rem',
    subtitle: [
      'In Reddened Chrysalis, I Once Rest',
      'From Shattered Sky, I Free Fall',
      'Amidst Silenced Stars, I Deep Sleep',
      'Upon Lighted Fyrefly, I Soon Gaze',
      'From Undreamt Night, I Thence Shine',
      'In Finalized Morrow, I Full Bloom',
    ],
    subtitleSize: '1.5rem',
    typewriter: {
      enable: true,
      speed: 100,
      deleteSpeed: 50,
      pauseTime: 2000,
    },
    linksEnable: true,
    links: [
      {
        name: 'GitHub',
        icon: 'github',
        url: 'https://github.com/CuteLeaf/Firefly',
        showName: true,
      },
      { name: 'Email', icon: 'mail', url: 'mailto:xiaye@msn.com' },
      { name: 'RSS', icon: 'rss', url: '/archive' },
    ],
  },
  carousel: {
    enable: true,
    interval: 6000,
    transitionEffect: 'zoom',
  },
};

export const announcementConfig: AnnouncementConfig = {
  title: '',
  content: '欢迎来到我的博客！这是一则示例公告。',
  closable: true,
  link: {
    enable: true,
    text: '了解更多',
    url: '/about',
    external: false,
  },
};

export const sidebarLayoutConfig: SidebarConfig = {
  enable: true,
  position: 'both',
  tabletSidebar: 'left',
  hideSidebarOnPostPage: false,
  leftComponents: [
    { type: 'profile', enable: true, showOnPostPage: true },
    { type: 'announcement', enable: true, showOnPostPage: true },
    { type: 'categories', enable: true, showOnPostPage: true, collapseThreshold: 5 },
    { type: 'tags', enable: true, showOnPostPage: true, collapseThreshold: 10 },
  ],
  rightComponents: [
    { type: 'stats', enable: true, showOnPostPage: false },
    { type: 'siteInfo', enable: true, showOnPostPage: false },
  ],
  mobileBottomComponents: [
    { type: 'profile', enable: true, showOnPostPage: true },
    { type: 'announcement', enable: true, showOnPostPage: true },
    { type: 'categories', enable: true, showOnPostPage: true, collapseThreshold: 5 },
    { type: 'tags', enable: true, showOnPostPage: true, collapseThreshold: 10 },
    { type: 'stats', enable: true, showOnPostPage: true },
  ],
};

export const footerConfig = {
  copyrightName: 'Firefly',
  poweredBy: 'Powered by GoPress & Firefly',
};
