import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App as AntApp } from 'antd';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { ReactNode } from 'react';

import { filterNavLinksByFeatures, localizeNavText } from '../utils/features';
import { defaultThemeConfig } from '../config/firefly';
import { FeatureGate } from '../app/FeatureGate';
import { SiteConfigProvider } from '../config/site-context';
import { adaptSettings } from '../lib/api';
import { TaxonomyManager } from '../components/admin/TaxonomyManager';
import type { PostDetail, SiteFeatures } from '../types';

const mocks = vi.hoisted(() => ({
  createTag: vi.fn(async (payload: { name: string }) => ({
    id: 3, name: payload.name, slug: 'typescript', description: '', post_count: 0, reference_count: 0, created_at: '',
  })),
  deleteTag: vi.fn(async (id: number) => ({ deleted: true, id })),
  createPost: vi.fn(async () => ({
    id: 99, title: '新文章', slug: 'new-post', excerpt: '', cover_image: '', status: 'draft',
    category_id: null, category: null, tags: [], author: { id: 1, name: 'admin', avatar: '', bio: '' },
    published_at: '2026-12-25T00:00:00Z', deleted_at: null, created_at: '2026-12-25T00:00:00Z',
    updated_at: '2026-12-25T00:00:00Z', content_md: '正文', content_html: '<p>正文</p>', prev: null, next: null,
  } satisfies PostDetail)),
}));

vi.mock('../lib/admin', () => ({
  adminApi: {
    tags: vi.fn(async () => [
      { id: 1, name: 'Go', slug: 'go', post_count: 2, reference_count: 3, created_at: '2026-01-01T00:00:00Z' },
      { id: 2, name: 'React', slug: 'react', post_count: 0, reference_count: 0, created_at: '2026-01-01T00:00:00Z' },
    ]),
    categories: vi.fn(async () => [
      { id: 10, name: '技术', slug: 'ji-shu', description: '', post_count: 1, reference_count: 1, created_at: '2026-01-01T00:00:00Z' },
    ]),
    createTag: mocks.createTag,
    deleteTag: mocks.deleteTag,
    createCategory: vi.fn(), updateCategory: vi.fn(), deleteCategory: vi.fn(), updateTag: vi.fn(),
    createPost: mocks.createPost, updatePost: vi.fn(), post: vi.fn(),
    preview: vi.fn(async (content: string) => ({ html: content })),
  },
}));

vi.mock('../components/VditorEditor', () => ({
  VditorEditor: ({ value = '', onChange }: { value?: string; onChange?: (value: string) => void }) => (
    <textarea aria-label="正文编辑器" value={value} onChange={(event) => onChange?.(event.target.value)} />
  ),
}));

import PostEditorPage from '../pages/admin/PostEditorPage';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(['public', 'configs'], { site: { title: '测试站' } });
  client.setQueryData(['public', 'series', 'admin-options'], []);
  return (
    <QueryClientProvider client={client}>
      <AntApp>
        <MemoryRouter initialEntries={['/admin/posts/new']}>
          {children}
        </MemoryRouter>
      </AntApp>
    </QueryClientProvider>
  );
}

describe('控制端功能开关与前端一致性', () => {
  const features: SiteFeatures = {
    search: false, archive: false, categories: true, tags: true, about: false, toc: true,
  };

  it('过滤已关闭功能的站内菜单与空分组，但保留外链和原始菜单配置', () => {
    const links = [
      { name: '主页', url: '/', icon: 'home', external: false },
      {
        name: '内容', url: '#', icon: 'article', external: false,
        children: [
          { name: '归档', url: '/archive', icon: 'archive', external: false },
          { name: '搜索', url: '/search?q=go', icon: 'search', external: false },
          { name: '分类', url: '/categories', icon: 'folder', external: false },
        ],
      },
      { name: '外部归档镜像', url: 'https://other.example/archive', icon: 'link', external: true },
    ];
    const filtered = filterNavLinksByFeatures(links, features);
    // 文档 navbar 规则：父菜单只剩一个可见子项（分类）时直接显示该子项、去除父级包裹。
    expect(filtered.map((item) => item.name)).toEqual(['主页', '分类', '外部归档镜像']);
    // 原数组不被修改，重新打开开关后配置仍在。
    expect(links[1].children).toHaveLength(3);

    // pageKey 显式绑定优先于地址推断；父菜单子项全隐藏时父菜单隐藏。
    const keyed = filterNavLinksByFeatures([
      { name: '分组A', url: '#', icon: 'link', external: false, children: [
        { name: '外链页', url: '/external-mirror', icon: 'link', external: false, pageKey: 'friends' },
      ] },
      { name: '空组', url: '#', icon: 'link', external: false, children: [
        { name: '归档', url: '/archive', icon: 'archive', external: false, pageKey: 'archive' },
      ] },
    ], { ...features, friends: false, archive: false });
    expect(keyed).toHaveLength(0);

    // 多语言菜单名称翻译：预设默认名按语言翻译，自定义名称原样保留。
    expect(localizeNavText('主页', 'en')).toBe('Home');
    expect(localizeNavText('归档', 'ja')).toBe('アーカイブ');
    expect(localizeNavText('我的专属导航', 'en')).toBe('我的专属导航');

    const mostlyOff = filterNavLinksByFeatures(defaultThemeConfig.nav_links, { ...features, archive: false, categories: false, tags: false });
    // 文章组只剩系列(1项)→提升为系列；社交组3项保留；关于组剩项目与全部文章(2项)保留。
    expect(mostlyOff.map((item) => item.name)).toEqual(['主页', '系列', '社交', '我的', '关于']);
  });

  it('FeatureGate 在功能关闭时渲染 404 而不渲染受控页面', async () => {
    const settings = adaptSettings({ features: { ...features } });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(['public', 'configs'], { site: { title: '测试站' } });
  client.setQueryData(['public', 'series', 'admin-options'], []);
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <SiteConfigProvider settings={settings} profile={{ id: 1, name: '站长', avatar: '', bio: '' }} ready>
            <FeatureGate feature="search"><div>搜索框内容</div></FeatureGate>
            <FeatureGate feature="categories"><div>分类页面内容</div></FeatureGate>
          </SiteConfigProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.queryByText('搜索框内容')).toBeNull();
    expect(screen.getByText('分类页面内容')).toBeInTheDocument();
    expect(await screen.findByText('这一页不在路由里')).toBeInTheDocument();
  });
});

describe('文章编辑器只选择已有标签与分类', () => {
  beforeEach(() => {
    mocks.createPost.mockClear();
  });

  it('输入不存在的新标签并回车不会创建选项，提交只包含所选已有项', async () => {
    const user = userEvent.setup({ delay: null });
    render(
      <Routes>
        <Route path="/admin/posts/new" element={<PostEditorPage />} />
        <Route path="/admin/posts" element={<div>已返回文章列表</div>} />
      </Routes>,
      { wrapper },
    );

    expect(await screen.findByRole('heading', { name: '写新文章' })).toBeInTheDocument();

    // 标签 Select 使用 multiple 而非 tags 模式：键入未知标签回车不会生成选择项。
    const tagItem = screen.getByText('文章标签').closest('.ant-form-item') as HTMLElement;
    const tagInput = within(tagItem).getByRole('combobox');
    await user.click(tagInput);
    await user.type(tagInput, '根本不存在的标签');
    expect(await screen.findByText('没有匹配的标签')).toBeInTheDocument();
    await user.keyboard('{Enter}');
    expect(tagItem.querySelectorAll('.ant-select-selection-item')).toHaveLength(0);
    await user.clear(tagInput);
    await user.type(tagInput, 'Go');
    await user.click(await screen.findByText('# Go'));

    const categoryItem = screen.getByText('所属分类（可选）').closest('.ant-form-item') as HTMLElement;
    await user.click(within(categoryItem).getByRole('combobox'));
    const categoryOption = await waitFor(() => {
      const node = document.querySelector('.ant-select-item-option[title="技术"]') as HTMLElement | null;
      expect(node).not.toBeNull();
      return node!;
    });
    await user.click(categoryOption);

    await user.type(screen.getByPlaceholderText('输入一个清晰、准确的标题…'), '仅选已有项');
    await user.type(screen.getByLabelText('正文编辑器'), '正文内容');
    await user.click(screen.getByRole('button', { name: /保存文章/ }));

    await screen.findByText('已返回文章列表');
    expect(mocks.createPost).toHaveBeenCalledWith(expect.objectContaining({
      title: '仅选已有项',
      category_name: '技术',
      tag_names: ['Go'],
      category_id: 10,
    }));
  }, 30000);
});

describe('标签独立管理页', () => {
  beforeEach(() => {
    mocks.createTag.mockClear();
    mocks.deleteTag.mockClear();
  });

  it('支持新建标签，并对被引用标签要求选择替换目标后删除', async () => {
    const user = userEvent.setup({ delay: null });
    render(<TaxonomyManager kind="tag" />, {
      wrapper: ({ children }) => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        client.setQueryData(['public', 'configs'], { site: { title: '测试站' } });
  client.setQueryData(['public', 'series', 'admin-options'], []);
        return (
          <QueryClientProvider client={client}>
            <AntApp><MemoryRouter>{children}</MemoryRouter></AntApp>
          </QueryClientProvider>
        );
      },
    });

    expect(await screen.findByRole('heading', { name: '标签管理' })).toBeInTheDocument();
    expect(await screen.findByText('正在被引用')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /新建标签/ }));
    const createDialog = await screen.findByRole('dialog');
    await user.type(within(createDialog).getByPlaceholderText('例如：Go'), 'TypeScript');
    await user.click(within(createDialog).getByRole('button', { name: '创建标签' }));
    await waitFor(() => expect(mocks.createTag).toHaveBeenCalledWith(expect.objectContaining({ name: 'TypeScript' })));

    await screen.findByText('slug: go', { exact: false });
    const goRow = screen.getAllByRole('row').find(
      (row) => row.textContent?.includes('slug: go') && within(row).queryByRole('button', { name: '删除' }),
    ) as HTMLElement;
    expect(goRow).toBeTruthy();
    await user.click(within(goRow).getByRole('button', { name: '删除' }));
    const deleteDialog = await screen.findByRole('dialog');
    expect(within(deleteDialog).getByText(/有 3 篇文章正在引用它/)).toBeInTheDocument();
    const okButton = within(deleteDialog).getByRole('button', { name: /确认删除/ });
    expect(okButton).toBeDisabled();

    await user.click(within(deleteDialog).getByRole('combobox'));
    const option = await screen.findByText('React', { selector: '.ant-select-item-option-content' });
    await user.click(option);
    await waitFor(() => expect(okButton).toBeEnabled());
    await user.click(okButton);
    await waitFor(() => expect(mocks.deleteTag).toHaveBeenCalledWith(1, { force: true, replacement: 2 }));
  }, 30000);
});
