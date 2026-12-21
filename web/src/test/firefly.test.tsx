import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { FireflyPostCard } from '../components/firefly/PostCard';
import { FfPagination } from '../components/firefly/Pagination';
import { countWords, splitByKeyword } from '../utils/firefly';
import type { PostSummary } from '../types';

const post: PostSummary = {
  id: 1,
  title: '用 Go 构建可观测的 HTTP 服务',
  slug: 'observable-http',
  excerpt: '从约束、取舍到验证的完整记录。',
  cover_image: '',
  status: 'published',
  category_id: 1,
  category: {
    id: 1,
    name: '后端工程',
    slug: 'backend',
    description: '',
    post_count: 1,
    created_at: '2026-01-01T00:00:00Z',
  },
  tags: [
    { id: 1, name: 'Go', slug: 'go', post_count: 1, created_at: '2026-01-01T00:00:00Z' },
    { id: 2, name: '可观测性', slug: 'observability', post_count: 1, created_at: '2026-01-01T00:00:00Z' },
  ],
  author: { id: 1, name: 'XiaYe', avatar: '', bio: '' },
  published_at: '2026-12-18T09:00:00Z',
  deleted_at: null,
  created_at: '2026-12-18T09:00:00Z',
  updated_at: '2026-12-18T09:00:00Z',
};

describe('Firefly 文章卡片', () => {
  it('渲染标题、日期、分类与标签，并链接到详情页', () => {
    render(
      <MemoryRouter>
        <FireflyPostCard post={post} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: post.title })).toHaveAttribute(
      'href',
      '/posts/observable-http',
    );
    expect(screen.getByText('2026-12-18')).toBeInTheDocument();
    expect(screen.getAllByText('后端工程').length).toBeGreaterThan(0);
    expect(screen.getByText('#Go')).toBeInTheDocument();
    expect(screen.getByText('#可观测性')).toBeInTheDocument();
  });
});

describe('Firefly 分页', () => {
  it('点击页码时回传目标页', async () => {
    const onChange = vi.fn();
    render(<FfPagination page={1} totalPages={3} onChange={onChange} />);

    await userEvent.click(screen.getByRole('button', { name: '第 2 页' }));
    expect(onChange).toHaveBeenCalledWith(2);
  });
});

describe('Firefly 文本工具', () => {
  it('统计中英文词数', () => {
    expect(countWords('Hello 世界')).toBe(3);
  });

  it('按关键词拆分并标记命中片段', () => {
    const parts = splitByKeyword('Go 与 React', 'go');
    expect(parts.some((part) => part.match && part.text.toLowerCase() === 'go')).toBe(true);
  });
});
