import { describe, expect, it } from 'vitest';

import { adaptDetail, adaptSettings, adaptSummary, settingsToModules } from '../lib/api';
import { defaultThemeConfig } from '../config/firefly';

describe('接口适配与集中配置契约', () => {
  it('把文章摘要映射为既有组件使用的字段', () => {
    const summary = adaptSummary({
      slug: 'hello-world',
      title: '你好世界',
      description: '摘要内容',
      image: '/cover.png',
      category: '技术',
      tags: ['Go', 'React'],
      published: '2025-04-10T00:00:00Z',
      wordCount: 1200,
      readMinutes: 5,
      draft: false,
    });
    expect(summary.excerpt).toBe('摘要内容');
    expect(summary.cover_image).toBe('/cover.png');
    expect(summary.word_count).toBe(1200);
    expect(summary.reading_minutes).toBe(5);
    expect(summary.status).toBe('published');
    expect(summary.category?.name).toBe('技术');
    expect(summary.tags.map((tag) => tag.name)).toEqual(['Go', 'React']);
    expect(summary.slug).toBe('hello-world');
  });

  it('把正文、评论覆盖开关与相邻文章映射到详情结构', () => {
    const detail = adaptDetail({
      slug: 'hello-world',
      title: '你好世界',
      contentHtml: '<p>正文</p>',
      contentRaw: '正文',
      comment: false,
      prev: { slug: 'prev', title: '上一篇' },
      next: null,
    });
    expect(detail.content_html).toBe('<p>正文</p>');
    expect(detail.content_md).toBe('正文');
    expect(detail.comment_override).toBe(false);
    expect(detail.prev?.slug).toBe('prev');
    expect(detail.next).toBeNull();
  });

  it('合并配置模块并正确映射嵌套子菜单、组件、社交链接与评论开关', () => {
    const settings = adaptSettings({
      site: { title: '我的站点', subtitle: '副标题', description: '描述', startDate: '2024-01-01' },
      profile: { name: '站长', bio: '简介', links: [{ name: '邮件', icon: 'mail', url: 'mailto:a@b.com', showName: true }] },
      navbar: {
        title: '导航标题',
        links: [{ name: '文章', url: '#', icon: 'article', external: false, children: [{ name: '归档', url: '/archive' }] }],
      },
      sidebar: { enable: false, position: 'left', hideOnPostPage: true },
      backgroundWallpaper: { desktop: ['/banner.jpg'], mobile: [] },
      announcement: { enable: true, title: '公告', content: '内容' },
      displaySettings: { theme: 'dark', hue: 200, postsPerPage: 12 },
      comment: { enabled: true, provider: 'none' },
    });
    expect(settings.site_name).toBe('我的站点');
    expect(settings.contact_email).toBe('a@b.com');
    expect(settings.theme.theme_hue).toBe(200);
    expect(settings.theme.default_mode).toBe('dark');
    expect(settings.theme.posts_per_page).toBe(12);
    expect(settings.theme.sidebar_enabled).toBe(false);
    expect(settings.theme.sidebar_position).toBe('left');
    expect(settings.theme.hide_sidebar_on_post_page).toBe(true);
    expect(settings.theme.social_links[0].show_name).toBe(true);
    // 提供方是 none 时即使遗留 enabled=true 也不应在文章页渲染空评论区。
    expect(settings.theme.comments_enabled).toBe(false);
    expect(settings.theme.banner.desktop).toEqual(['/banner.jpg']);
    expect(settings.theme.banner.mobile).toEqual([]);
    expect(settings.theme.announcement.enable).toBe(true);
    expect(settings.theme.nav_links[0].children?.[0]).toMatchObject({ name: '归档', url: '/archive' });
    expect(settings.theme.navbar_title).toBe('导航标题');
  });

  it('缺少配置时回退默认主题，但明确清空的数组不回填默认项', () => {
    const settings = adaptSettings({});
    expect(settings.theme.posts_per_page).toBeGreaterThan(0);
    expect(Array.isArray(settings.theme.nav_links)).toBe(true);
    expect(adaptSettings({ navbar: { links: [] } }).theme.nav_links).toEqual([]);
    expect(adaptSettings({ profile: { links: [] } }).theme.social_links).toEqual([]);
  });

  it('SiteSettings → 模块 → SiteSettings 全字段往返一致', () => {
    const base = adaptSettings({});
    const custom = {
      ...base,
      site_name: '集中控制站',
      site_tagline: 'Tagline',
      site_description: '站点描述',
      footer_text: '自定义页脚',
      contact_email: 'owner@example.com',
      profile_name: '公开昵称',
      profile_bio: '作者介绍',
      profile_avatar: '/avatar.png',
      theme: {
        ...base.theme,
        theme_hue: 250,
        default_mode: 'dark' as const,
        navbar_title: '自定义导航标题',
        navbar_logo: '/logo.svg',
        favicon: '/icon.svg',
        copyright_name: '自定义版权方',
        powered_by: 'Powered by Custom Stack',
        site_start_date: '2024-05-06',
        about_content: '## 关于我\n\n自定义正文',
        nav_links: [
          { name: '主页', url: '/', icon: 'home', external: false },
          {
            name: '更多', url: '#', icon: 'link', external: false,
            children: [{ name: '外链', url: 'https://example.com', icon: 'link', external: true }],
          },
        ],
        social_links: [{ name: 'GitHub', icon: 'github', url: 'https://github.com/a', show_name: true }],
        banner: {
          ...base.theme.banner,
          mode: 'overlay' as const, desktop: [], mobile: ['/m.jpg'], title: '主标题', subtitles: ['一句'],
          dim_opacity: 0.4, typewriter: false, interval: 9000, transition: 'kenburns' as const,
          home_text_enable: false, title_size: '3rem', links: [{ name: 'GitHub', icon: 'github', url: 'https://github.com/a', show_name: true }],
          carousel_enable: true, post_info_mode: 'meta' as const, navbar_transparent_mode: 'semifull' as const,
          fullscreen_layout: 'hero' as const, overlay_opacity: 0.75, overlay_blur: 12, player_enable: true, player_url: ['/v1.mp4'], player_mode: 'random' as const,
        },
        post_list: {
          ...base.theme.post_list, mode: 'grid' as const, show_cover: false, tag_count: 5, description_lines: 3,
          show_published: false, show_category: false, show_tags: true, show_stats: false, show_words: false, show_reading_time: true,
          tags_position: 'bottom' as const, tags_bottom_style: 'text' as const, masonry: true, column_width: 360, cover_position: 'left' as const, mobile_mode: 'list' as const,
        },
        sidebar: {
          left: [{ ...base.theme.sidebar.left[0], type: 'tags' as const, enable: false, collapse_threshold: 7, hide_on_post_page: true, show_on_post_page: false }],
          right: [], mobile: [],
        },
        sidebar_enabled: true, sidebar_position: 'left' as const, hide_sidebar_on_post_page: true,
        comments_enabled: true,
        posts_per_page: 15, category_bar: false, fold_article: false,
        post_navigation: false, related_posts: false, share: false,
        features: { ...base.theme.features, search: false, archive: false, categories: true, tags: false, about: false, toc: false, friends: false, sponsor: true, guestbook: false, bangumi: false, vndb: false, gallery: true, bilibili: false, dynamic: true, booknav: false, mal: true, projects: true, series: true },
        license: { enable: true, name: 'MIT', url: 'https://opensource.org/licenses/MIT' },
        site_url: 'https://blog.example.com', site_lang: 'ja', site_keywords: ['Go', '博客'], timezone: 'Asia/Tokyo',
        page_width: 110, card_border: false, card_follow_theme: true, category_style: 'pill' as const, tag_style: 'pill-gray' as const,
        navbar_logo_dark: '/logo-dark.svg', navbar_logo_type: 'url' as const, navbar_width_full: true, navbar_menu_align: 'left' as const, navbar_follow_theme: true, navbar_mode: 'fixed' as const,
        tablet_sidebar: 'right' as const, no_sidebar_content_width: 0.75, footer_html: '<div>ICP</div>', guestbook_content: '欢迎留言',
        callout_theme: 'docusaurus' as const, python_admonitions: true,
        immersive_reading: { enable: true, defaultOn: true, tocEnabled: true, tocPosition: 'right' as const },
        display_panel: { ...base.theme.display_panel, enable: true, wallpaperModeSwitchable: true, overlayBlurSwitchable: false },
        font: { ...base.theme.font, selected: ['--font-inter'], bannerTitleFont: '--font-zen-maru-gothic', codeFont: '--font-jetbrains-mono', fontsList: [{ name: 'Noto Sans SC', cssVariable: '--font-noto', provider: 'google', weights: ['400', '700'], styles: ['normal'], subsets: ['latin'], fallbacks: ['sans-serif'] }] },
        code_block: { ...base.theme.code_block, darkTheme: 'dracula', lightTheme: 'github-light', pluginCollapsible: { ...base.theme.code_block.pluginCollapsible, previewLines: 10, lineThreshold: 20 }, pluginLanguageBadge: { enable: true }, pluginLanguageLogo: { enable: true, color: 'original', excludedLangs: ['text'] } },
        cover_image: { enableInPost: true, enableInPostOverlay: false, showLoading: true, randomCoverImage: { enable: true, apis: ['https://api.example.com/rand'], fallback: '/fallback.jpg' } },
        mermaid: { enable: true, lightTheme: 'ayu-light', darkTheme: 'one-dark' },
        plantuml: { enable: false, server: 'https://uml.example.com/plantuml', lightTheme: 'plain', darkTheme: 'cyborg' },
        sakura: { ...base.theme.sakura, enable: true, sakuraNum: 30, opacity: { min: 0.4, max: 0.9 } },
        analytics: { ...base.theme.analytics, googleAnalyticsId: 'G-TEST123' },
        live2d: { ...base.theme.live2d, enable: false, models: [{ path: '/model.json', volume: 0, scale: 1.2, x: 2, y: -3 }] },
        spine: { ...base.theme.spine, enable: false, model: { path: '/m.json', scale: 0.8, x: 1, y: -2 } },
        no_referrer_domains: ['*.hdslb.com'], feed_content_mode: 'summary' as const,
      },
      comments: {
        enabled: true, provider: 'artalk' as const,
        waline: { ...base.comments.waline!, serverURL: 'https://waline.example.com', lang: 'zh-TW', login: 'force', visitorCount: false, emoji: ['https://emoji.example.com/1'] },
        twikoo: { ...base.comments.twikoo!, envId: 'twikoo-id', lang: 'zh-CN', visitorCount: false, jsUrl: 'https://cdn.example.com/twikoo.js', cssUrl: '/custom/twikoo.css' },
        giscus: { ...base.comments.giscus, repo: 'owner/repo', repoId: 'R1', category: 'General', categoryId: 'C1', strict: '1', inputPosition: 'top', loading: 'eager' },
        disqus: { ...base.comments.disqus, shortname: 'myblog' },
        artalk: { server: 'https://artalk.example.com', locale: 'zh-CN', visitorCount: false, jsUrl: '', cssUrl: '' },
      },
      page_modules: {
        ...base.page_modules,
        dynamic: { ...base.page_modules.dynamic, title: '日常', itemsPerPage: 12, profileUrl: '/about', memos: { enable: true, apiUrl: 'https://memos.example.com', parent: 'users/bob' } },
        friends: { ...base.page_modules.friends, randomizeSort: true, customContent: '## 互换原则', showComment: false },
        gallery: { title: '光影', description: '旅行相册', columnWidth: 300 },
        sponsor: {
          ...base.page_modules.sponsor, showButtonInPost: false, usage: '服务器续费',
          methods: [{ name: 'ko-fi', icon: 'heart', qrCode: '/qr.png', link: 'https://ko-fi.com/x', description: 'buy coffee', enabled: true }],
          sponsors: [{ name: '小明', avatar: '', amount: '¥50', date: '2025-10-01' }],
        },
        bilibili: { uid: '38932988' },
        bangumi: { ...base.page_modules.bangumi, userId: 'alice', mode: 'static' as const, nsfw: 'blur' as const, categoryOrder: ['game', 'anime'] },
        vndb: { ...base.page_modules.vndb, userId: 'u2', apiToken: 'tok-123', nsfw: 'hide' as const },
        mal: { ...base.page_modules.mal, username: 'alice', clientId: 'cid123' },
        booknav: {
          ...base.page_modules.booknav,
          groups: [{ id: 'dev', name: '开发', icon: 'code', desc: '常用', weight: 10, enabled: true, items: [{ title: 'GitHub', url: 'https://github.com', desc: '代码', icon: '', weight: 1, enabled: true }] }],
        },
        projects: { title: '作品', description: '开源项目' },
      },
    };
    const restored = adaptSettings(settingsToModules(custom));
    expect(restored).toEqual(custom);
    expect(custom.theme).not.toEqual(defaultThemeConfig);
  });

  it('Live2D 未配置模型时序列化为 null，且与后端 null/[] 两种存储均往返一致', () => {
    const base = adaptSettings({});
    const next = { ...base, theme: { ...base.theme, live2d: { ...base.theme.live2d, models: [] } } };
    const modules = settingsToModules(next) as Record<string, Record<string, unknown>>;
    expect(modules.live2dWidget.model).toBeNull();
    expect(adaptSettings(modules)).toEqual(next);

    const fromNull = adaptSettings({ ...modules, live2dWidget: { ...modules.live2dWidget, model: null } });
    const fromEmptyArray = adaptSettings({ ...modules, live2dWidget: { ...modules.live2dWidget, model: [] } });
    expect(fromNull.theme.live2d.models).toEqual([]);
    expect(fromEmptyArray.theme.live2d.models).toEqual([]);
  });
});
