import { beforeEach, describe, expect, it, vi } from 'vitest';
import zlib from 'node:zlib';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';

import { shouldNoReferrer } from '../utils/images';
import { formatInTimezone, timezoneOffsetLabel } from '../utils/time';
import { encodePlantUml, plantumlSvgUrl, plantumlWithTheme } from '../utils/plantuml';
import { adaptSettings } from '../lib/api';
import { SiteConfigProvider } from '../config/site-context';
import { defaultThemeConfig } from '../config/firefly';
import { MarkdownContent } from '../components/MarkdownContent';
import { visibleWidgetsForPage } from '../components/firefly/Sidebar';
import { projectStatusMeta } from '../utils/projects';
import type { ThemeWidget } from '../types';

// Mock mermaid 模块：正常返回 SVG 与模拟失败两种情况可切换，避免 jsdom 缺 SVG getBBox 的问题。
const mermaidMock = vi.hoisted(() => ({
  shouldFail: false,
  render: vi.fn(async (_id: string, _code: string) => {
    if (mermaidMock.shouldFail) throw new Error('Parse error on line 1');
    return { svg: '<svg xmlns="http://www.w3.org/2000/svg" data-mermaid-ok="1"><text>diagram</text></svg>' };
  }),
}));
vi.mock('mermaid', () => ({
  default: {
    initialize: vi.fn(),
    render: mermaidMock.render,
  },
}));

function wrap(themeOverrides: Record<string, unknown>, children: ReactNode) {
  const base = adaptSettings({ features: {} });
  const settings = {
    ...base,
    theme: {
      ...base.theme,
      ...themeOverrides,
    },
  };
  return render(
    <SiteConfigProvider settings={settings} profile={{ id: 1, name: '作者', avatar: '', bio: '' }} ready resolvedMode="light">
      <MemoryRouter>{children}</MemoryRouter>
    </SiteConfigProvider>,
  );
}

describe('图像防盗链与时区工具', () => {
  it('noReferrerDomains 通配符与精确域名匹配，仅作用于外部 http(s) 图片', () => {
    const domains = ['*.hdslb.com', 'img.example.org'];
    expect(shouldNoReferrer('https://i0.hdslb.com/bfs/a.jpg', domains)).toBe(true);
    expect(shouldNoReferrer('https://hdslb.com/a.jpg', domains)).toBe(true);
    expect(shouldNoReferrer('https://evilhdslb.com/a.jpg', domains)).toBe(false);
    expect(shouldNoReferrer('https://img.example.org/x.png', domains)).toBe(true);
    expect(shouldNoReferrer('https://sub.img.example.org/x.png', domains)).toBe(false);
    expect(shouldNoReferrer('/uploads/local.png', domains)).toBe(false);
  });

  it('IANA 时区格式化与 UTC 偏移标识准确', () => {
    const iso = '2026-07-15T08:15:29Z';
    expect(formatInTimezone(iso, 'Asia/Shanghai', 'datetime')).toBe('2026-07-15 16:15:29');
    expect(formatInTimezone(iso, 'UTC', 'datetime')).toBe('2026-07-15 08:15:29');
    expect(timezoneOffsetLabel(iso, 'Asia/Shanghai')).toBe('UTC+8');
    expect(timezoneOffsetLabel(iso, 'UTC')).toBe('UTC');
  });
});

describe('PlantUML 编码与主题注入', () => {
  it('编码后的 6-bit 字符串经标准 zlib.inflateRawSync 解压与原文一致（含中文）', () => {
    const source = '@startuml\nAlice -> Bob: 你好，世界 Hello\n@enduml';
    const encoded = encodePlantUml(source);
    const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';
    const bytes: number[] = [];
    for (let i = 0; i < encoded.length; i += 4) {
      const chunk = encoded.slice(i, i + 4);
      const vals = [...chunk].map((c) => alphabet.indexOf(c));
      // 每 4 个 6-bit 字符对应 3 个字节（末尾 chunk 不足时高位仍有效）
      const b1 = (vals[0] << 2) | ((vals[1] ?? 0) >> 4);
      const b2 = ((vals[1] ?? 0) << 4) | ((vals[2] ?? 0) >> 2);
      const b3 = ((vals[2] ?? 0) << 6) | (vals[3] ?? 0);
      bytes.push(b1 & 0xff);
      if (chunk.length >= 3) bytes.push(b2 & 0xff);
      if (chunk.length >= 4) bytes.push(b3 & 0xff);
    }
    const inflated = zlib.inflateRawSync(Buffer.from(bytes)).toString('utf-8');
    expect(inflated).toBe(source);
  });

  it('已含 !theme 或 backgroundColor 时不重复注入，末尾斜杠自动归一化', () => {
    expect(plantumlWithTheme('@startuml\nA->B\n@enduml', 'cyborg')).toContain('!theme cyborg');
    expect(plantumlWithTheme('@startuml\n!theme plain\nA->B\n@enduml', 'cyborg')).not.toContain('cyborg');
    expect(plantumlWithTheme('@startuml\nskinparam backgroundColor #fff\nA->B\n@enduml', 'cyborg')).not.toContain('!theme');
    expect(plantumlSvgUrl('https://uml.example.com/plantuml/', 'Alice -> Bob', '')).toMatch(/^https:\/\/uml\.example\.com\/plantuml\/svg\//);
  });
});

describe('Markdown 扩展渲染与安全性', () => {
  beforeEach(() => {
    mermaidMock.shouldFail = false;
    mermaidMock.render.mockClear();
  });

  it('支持 GitHub 提醒框、Docusaurus ::: 与（开启后）Python-Markdown !!! 语法，代码块内不转换', () => {
    wrap({ callout_theme: 'obsidian', python_admonitions: true }, (
      <MarkdownContent content={[
        '> [!NOTE] 重要提示',
        '> 注意内容文本',
        '',
        ':::tip[自定义技巧]',
        '容器正文内容',
        ':::',
        '',
        '!!! warning "小心标题"',
        '    Python 缩进内容',
        '',
        '::github{repo="CuteLeaf/Firefly"}',
        '',
        '```text',
        ':::note',
        '代码里的标记',
        ':::',
        '```',
      ].join('\n')} />
    ));
    expect(screen.getByText('重要提示')).toBeInTheDocument();
    expect(screen.getByText('注意内容文本')).toBeInTheDocument();
    expect(screen.getByText('自定义技巧')).toBeInTheDocument();
    expect(screen.getByText('容器正文内容')).toBeInTheDocument();
    expect(screen.getByText('小心标题')).toBeInTheDocument();
    expect(screen.getByText('Python 缩进内容')).toBeInTheDocument();
    expect(document.querySelector('.ff-gh-card')).not.toBeNull();
    // 代码块内的 ::: 保留为文本而不是生成 callout
    const codeBlock = document.querySelector('pre code');
    expect(codeBlock?.textContent).toContain(':::note');
  });

  it('剧透文本点击展开，YouTube/Bilibili iframe 白名单渲染而危险域名与 script 被拦截', async () => {
    const user = userEvent.setup({ delay: null });
    const { container } = wrap({}, (
      <MarkdownContent content={[
        '秘密是 :spoiler[内部 **隐藏** 文本] 完。',
        '',
        '<script>window.__xss=1</script>',
        '<iframe src="https://player.bilibili.com/player.html?bvid=BV1xx" width="100%"></iframe>',
        '<iframe src="https://evil.example.com/pwn"></iframe>',
        '',
        '```html',
        '<iframe src="https://player.bilibili.com/player.html?bvid=BVcode"></iframe>',
        '```',
      ].join('\n')} />
    ));
    const spoiler = container.querySelector('.ff-spoiler') as HTMLElement;
    expect(spoiler).not.toBeNull();
    expect(spoiler.classList.contains('is-revealed')).toBe(false);
    await user.click(spoiler);
    expect(spoiler.classList.contains('is-revealed')).toBe(true);

    const iframes = container.querySelectorAll('iframe');
    expect(iframes).toHaveLength(1);
    expect(iframes[0].src).toContain('player.bilibili.com');
    expect(container.querySelector('script')).toBeNull();
    expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
  });

  it('长代码折叠预览行数并可展开，语言徽章显示语言名', async () => {
    const user = userEvent.setup({ delay: null });
    const code = Array.from({ length: 20 }, (_, i) => `const line${i + 1} = ${i + 1};`).join('\n');
    const { container } = wrap({
      code_block: {
        ...defaultThemeConfig.code_block,
        pluginLanguageBadge: { enable: true },
        pluginCollapsible: { enable: true, lineThreshold: 15, previewLines: 5, defaultCollapsed: true },
      },
    }, <MarkdownContent content={'```go\n' + code + '\n```'} />);

    const surface = container.querySelector('.ff-code-surface') as HTMLElement;
    expect(surface.classList.contains('is-collapsed')).toBe(true);
    const expandBtn = screen.getByRole('button', { name: /展开代码/ });
    expect(expandBtn).toHaveTextContent('共 20 行');
    expect(container.querySelector('.md-code-lang')?.textContent).toBe('go');
    await user.click(expandBtn);
    expect(surface.classList.contains('is-collapsed')).toBe(false);
  });

  it('Mermaid 渲染为 SVG 并在失败时降级为原始代码；PlantUML 关闭时按普通代码高亮', async () => {
    const first = wrap({ mermaid: { enable: true, lightTheme: 'editor-light', darkTheme: 'editor-dark' } },
      <MarkdownContent content={'```mermaid\ngraph TD\nA-->B\n```'} />);
    await waitFor(() => expect(first.container.querySelector('[data-mermaid-ok="1"]')).not.toBeNull());

    mermaidMock.shouldFail = true;
    const second = wrap({ mermaid: { enable: true, lightTheme: 'editor-light', darkTheme: 'editor-dark' } },
      <MarkdownContent content={'```mermaid\ninvalid syntax graph\n```'} />);
    expect(await screen.findByText(/Mermaid 渲染失败，已降级显示原始代码/)).toBeInTheDocument();
    expect(second.container.querySelector('pre code')?.textContent).toContain('invalid syntax graph');

    // PlantUML enable=false → 退化为普通代码块（不输出 PlantUML 图片）
    const third = wrap({ plantuml: { enable: false, server: 'https://www.plantuml.com/plantuml', lightTheme: '', darkTheme: 'cyborg' } },
      <MarkdownContent content={'```plantuml\n@startuml\nA->B\n@enduml\n```'} />);
    expect(third.container.querySelector('.ff-plantuml-canvas')).toBeNull();
    expect(third.container.querySelector('pre code')?.textContent).toContain('A->B');

    // PlantUML enable=true → 输出对应服务地址 SVG 图片
    const fourth = wrap({ plantuml: { enable: true, server: 'https://www.plantuml.com/plantuml', lightTheme: '', darkTheme: 'cyborg' } },
      <MarkdownContent content={'```plantuml\n@startuml\nA->B\n@enduml\n```'} />);
    const img = fourth.container.querySelector('.ff-plantuml-canvas img') as HTMLImageElement;
    expect(img).not.toBeNull();
    expect(img.src).toContain('https://www.plantuml.com/plantuml/svg/');
  });
});

describe('侧边栏组件排序与显隐规则（文档 sidebar / widgets）', () => {
  const mk = (over: Partial<ThemeWidget> & Pick<ThemeWidget, 'type'>): ThemeWidget => ({
    enable: true, collapse_threshold: 0, hide_on_post_page: false, ...over,
  });

  it('position=top 优先于 sticky，文章页与页型隐藏规则正确', () => {
    const list: ThemeWidget[] = [
      mk({ type: 'tags', position: 'sticky' }),
      mk({ type: 'profile', position: 'top' }),
      mk({ type: 'categories', position: 'top' }),
      mk({ type: 'announcement', position: 'sticky', hide_on_non_post_page: true }),
      mk({ type: 'stats', position: 'sticky', show_on_post_page: false, hide_on_post_page: true }),
      mk({ type: 'sidebar_toc', position: 'sticky', hide_on_non_post_page: true }),
    ];
    const onPost = visibleWidgetsForPage(list, true).map((w) => w.type);
    // top 组 profile/categories 保持原相对顺序排在前面；sticky 组中 stats 文章页隐藏被过滤。
    expect(onPost).toEqual(['profile', 'categories', 'tags', 'announcement', 'sidebar_toc']);

    const offPost = visibleWidgetsForPage(list, false).map((w) => w.type);
    // 非文章页：announcement 与 sidebar_toc 隐藏，stats 显示；sidebar_toc 绝不出现。
    expect(offPost).toEqual(['profile', 'categories', 'tags', 'stats']);
  });

  it('音乐组件受 showInSidebar 控制（即使 enable 未开），动态组件跟随 pages.dynamic 关闭隐藏', () => {
    const list: ThemeWidget[] = [
      mk({ type: 'music', enable: false }),
      mk({ type: 'dynamic', enable: true }),
    ];
    expect(visibleWidgetsForPage(list, false, { ...defaultThemeConfig.features, dynamic: true }, false).map((w) => w.type)).toEqual(['dynamic']);
    const onlyDynamic = visibleWidgetsForPage(list, false, { ...defaultThemeConfig.features, dynamic: true }, true);
    expect(onlyDynamic.map((w) => w.type)).toEqual(['music', 'dynamic']);

    const dynamicOff = visibleWidgetsForPage(list, false, { ...defaultThemeConfig.features, dynamic: false }, true);
    expect(dynamicOff.map((w) => w.type)).toEqual(['music']);
  });

  it('项目状态元数据区分标准 key 与自定义状态', () => {
    expect(projectStatusMeta('published').label).toBe('已发布');
    expect(projectStatusMeta('custom-review').known).toBe(false);
    expect(projectStatusMeta('custom-review').label).toBe('custom-review');
  });
});
