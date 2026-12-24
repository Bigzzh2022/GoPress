import { describe, expect, it } from 'vitest';

import { adaptDetail, adaptSettings, adaptSummary } from '../lib/api';

describe('新接口适配', () => {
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

  it('把正文与相邻文章映射到详情结构', () => {
    const detail = adaptDetail({
      slug: 'hello-world',
      title: '你好世界',
      contentHtml: '<p>正文</p>',
      contentRaw: '正文',
      prev: { slug: 'prev', title: '上一篇' },
      next: null,
    });
    expect(detail.content_html).toBe('<p>正文</p>');
    expect(detail.content_md).toBe('正文');
    expect(detail.prev?.slug).toBe('prev');
    expect(detail.next).toBeNull();
  });

  it('把配置模块合并成站点设置与主题默认值', () => {
    const settings = adaptSettings({
      site: { title: '我的站点', subtitle: '副标题', description: '描述', startDate: '2024-01-01' },
      profile: { name: '站长', bio: '简介', links: [{ name: '邮件', icon: 'mail', url: 'mailto:a@b.com' }] },
      navbar: { title: '导航标题', links: [{ name: '归档', url: '/archive' }] },
      sidebar: { enable: false, position: 'left' },
      backgroundWallpaper: { desktop: ['/banner.jpg'], mobile: [] },
      announcement: { enable: true, title: '公告', content: '内容' },
      displaySettings: { theme: 'dark', hue: 200, postsPerPage: 12 },
      comment: { enabled: true },
    });
    expect(settings.site_name).toBe('我的站点');
    expect(settings.contact_email).toBe('a@b.com');
    expect(settings.theme.theme_hue).toBe(200);
    expect(settings.theme.default_mode).toBe('dark');
    expect(settings.theme.posts_per_page).toBe(12);
    expect(settings.theme.sidebar_enabled).toBe(false);
    expect(settings.theme.sidebar_position).toBe('left');
    expect(settings.theme.comments_enabled).toBe(true);
    expect(settings.theme.banner.desktop).toEqual(['/banner.jpg']);
    expect(settings.theme.announcement.enable).toBe(true);
    expect(settings.theme.nav_links[0]).toMatchObject({ name: '归档', url: '/archive' });
    expect(settings.theme.navbar_title).toBe('导航标题');
  });

  it('缺少配置时回退到默认主题', () => {
    const settings = adaptSettings({});
    expect(settings.theme.posts_per_page).toBeGreaterThan(0);
    expect(Array.isArray(settings.theme.nav_links)).toBe(true);
  });
});
