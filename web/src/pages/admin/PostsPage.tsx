import { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { App, Button, Card, Input, Select, Space, Table, Tabs, Tag } from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined, SearchOutlined, UndoOutlined } from '@ant-design/icons';
import { useNavigate, useSearchParams } from 'react-router-dom';
import dayjs from 'dayjs';
import { adminApi } from '../../lib/admin';
import { getErrorMessage } from '../../lib/errors';
import { useDocumentTitle } from '../../app/hooks';
import type { AdminPostQuery, PostStatus, PostSummary } from '../../types';

const statusText: Record<PostStatus, string> = { published: '已发布', draft: '草稿' };

export default function AdminPostsPage() {
  useDocumentTitle('文章管理');
  const navigate = useNavigate();
  const { message, modal } = App.useApp();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const [filters, setFilters] = useState<AdminPostQuery>(() => ({
    page: 1, page_size: 10, keyword: '', status: '',
    category: searchParams.get('category') || '',
    tag: searchParams.get('tag') || '',
  }));
  const [keyword, setKeyword] = useState('');
  const isTrash = filters.status === 'trash';

  useEffect(() => {
    const category = searchParams.get('category') || '';
    const tag = searchParams.get('tag') || '';
    setFilters((current) => (
      current.category === category && current.tag === tag
        ? current
        : { ...current, page: 1, category, tag }
    ));
  }, [searchParams]);

  const postsQuery = useQuery({ queryKey: ['admin', 'posts', filters], queryFn: () => adminApi.posts(filters), placeholderData: keepPreviousData });
  const categoriesQuery = useQuery({ queryKey: ['admin', 'categories'], queryFn: adminApi.categories });
  const tagsQuery = useQuery({ queryKey: ['admin', 'tags'], queryFn: adminApi.tags });
  const dashboardQuery = useQuery({ queryKey: ['admin', 'dashboard'], queryFn: adminApi.dashboard });
  const dashboard = dashboardQuery.data;

  const invalidatePosts = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin', 'posts'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'tags'] }),
      queryClient.invalidateQueries({ queryKey: ['public', 'posts'] }),
      queryClient.invalidateQueries({ queryKey: ['public', 'post'] }),
      queryClient.invalidateQueries({ queryKey: ['public', 'related'] }),
      queryClient.invalidateQueries({ queryKey: ['public', 'categories'] }),
      queryClient.invalidateQueries({ queryKey: ['public', 'tags'] }),
    ]);
  };
  const deleteMutation = useMutation({
    mutationFn: adminApi.deletePost,
    onSuccess: async () => { message.success('文章已移入回收站'); await invalidatePosts(); },
    onError: (error) => message.error(getErrorMessage(error)),
  });
  const restoreMutation = useMutation({
    mutationFn: adminApi.restorePost,
    onSuccess: async () => { message.success('文章已恢复'); await invalidatePosts(); },
    onError: (error) => message.error(getErrorMessage(error)),
  });
  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: PostStatus }) => adminApi.setPostStatus(id, status),
    onSuccess: async (_, variables) => { message.success(`状态已更新为「${statusText[variables.status]}」`); await invalidatePosts(); },
    onError: (error) => message.error(getErrorMessage(error)),
  });

  const changeFilter = (changes: Partial<AdminPostQuery>) => {
    setFilters((current) => ({ ...current, page: 1, ...changes }));
  };
  const confirmDelete = (post: PostSummary) => modal.confirm({
    title: '将这篇文章移入回收站？',
    content: `「${post.title}」会保留在回收站中，你可以随时恢复它。`,
    okText: '移入回收站', cancelText: '取消', okButtonProps: { danger: true },
    onOk: () => deleteMutation.mutateAsync(post.id).then(() => undefined),
  });

  const tabLabel = (label: string, count?: number) => (
    <span className="list-tab-label">{label}{dashboard && <small>{count ?? 0}</small>}</span>
  );
  const tabItems = [
    { key: '', label: tabLabel('全部', dashboard?.post_count) },
    { key: 'published', label: tabLabel('已发布', dashboard?.published_count) },
    { key: 'draft', label: tabLabel('草稿', dashboard?.draft_count) },
    { key: 'trash', label: tabLabel('回收站', dashboard?.trash_count) },
  ];

  return (
    <div className="admin-page">
      <div className="admin-page-heading"><div><p>CONTENT LIBRARY</p><h1>文章管理</h1><span>创作、编辑并管理你的全部文章。</span></div><Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/admin/posts/new')}>写新文章</Button></div>
      <Card className="admin-table-card">
        <Tabs className="admin-list-tabs" activeKey={filters.status || ''} onChange={(key) => changeFilter({ status: key as AdminPostQuery['status'] })} items={tabItems} />
        <div className="table-filters">
          <Input value={keyword} onChange={(event) => setKeyword(event.target.value)} onPressEnter={() => changeFilter({ keyword })} placeholder="搜索文章标题或摘要" prefix={<SearchOutlined />} allowClear />
          <Select value={filters.category} onChange={(category) => changeFilter({ category })} options={[{ value: '', label: '全部分类' }, ...(categoriesQuery.data?.map((item) => ({ value: item.name, label: item.name })) || [])]} aria-label="筛选文章分类" />
          <Select value={filters.tag} onChange={(tag) => changeFilter({ tag })} options={[{ value: '', label: '全部标签' }, ...(tagsQuery.data?.map((item) => ({ value: item.name, label: `#${item.name}` })) || [])]} aria-label="筛选文章标签" />
          <Button type="primary" ghost icon={<SearchOutlined />} onClick={() => changeFilter({ keyword })}>查询</Button>
        </div>
        {isTrash && (
          <p className="admin-muted" style={{ marginBottom: 12 }}>回收站中的 Markdown 文件保存在 content/trash，可在这里直接恢复；为避免误删正文，不提供网页端永久删除。</p>
        )}
        <Table<PostSummary>
          rowKey="id" dataSource={postsQuery.data?.items} loading={postsQuery.isLoading} scroll={{ x: 980 }}
          locale={{ emptyText: isTrash ? '回收站是空的' : '还没有文章，开始写一篇吧' }}
          pagination={{ current: postsQuery.data?.page || filters.page, pageSize: filters.page_size, total: postsQuery.data?.total, showSizeChanger: true, showTotal: (total) => `共 ${total} 篇`, onChange: (page, page_size) => setFilters((current) => ({ ...current, page, page_size })) }}
          columns={[
            {
              title: '文章', dataIndex: 'title', width: 300,
              render: (title: string, post) => isTrash
                ? <div className="admin-post-cell is-static"><strong>{title}</strong><span>/{post.slug}</span></div>
                : <button className="admin-post-cell" onClick={() => navigate(`/admin/posts/${post.id}/edit`)}><strong>{title}</strong><span>/{post.slug}</span></button>,
            },
            { title: '分类', dataIndex: 'category', width: 110, render: (_, post) => post.category?.name || <span className="muted">未分类</span> },
            { title: '标签', dataIndex: 'tags', width: 160, render: (tags: PostSummary['tags']) => <div className="table-tags">{tags?.slice(0, 2).map((tag) => <Tag key={tag.id}>{tag.name}</Tag>)}{tags?.length > 2 && <span>+{tags.length - 2}</span>}</div> },
            {
              title: '状态', dataIndex: 'status', width: 160,
              render: (status: PostStatus, post) => {
                if (isTrash) return <Tag color="default">回收站</Tag>;
                const scheduled = status === 'published' && post.published_at && dayjs(post.published_at).isAfter(dayjs());
                return <div className="status-cell"><Select<PostStatus> size="small" value={status} loading={statusMutation.isPending && statusMutation.variables?.id === post.id} onChange={(next) => {
                  if (next === status) return;
                  const action = next === 'published' ? '发布' : '转为草稿';
                  modal.confirm({
                    title: `确认${action}？`,
                    content: next === 'published'
                      ? `《${post.title}》到达设定发布时间后公开显示。`
                      : `《${post.title}》将从公开站点下线，仅保留在后台。`,
                    okText: `确认${action}`,
                    cancelText: '取消',
                    onOk: () => new Promise<void>((resolve) => {
                      statusMutation.mutate({ id: post.id, status: next }, { onSettled: () => resolve() });
                    }),
                  });
                }} options={Object.entries(statusText).map(([value, label]) => ({ value, label }))} aria-label={`修改 ${post.title} 状态`} />{scheduled && <Tag className="status-scheduled">定时</Tag>}</div>;
              },
            },
            {
              title: isTrash ? '删除时间' : '更新时间', dataIndex: isTrash ? 'deleted_at' : 'updated_at', width: 130,
              render: (date: string | null) => date ? <span className="table-date">{dayjs(date).format('YYYY-MM-DD')}<small>{dayjs(date).format('HH:mm')}</small></span> : <span className="muted">—</span>,
            },
            {
              title: '操作', key: 'actions', fixed: 'right', width: 110,
              render: (_, post) => isTrash
                ? <Button type="link" size="small" icon={<UndoOutlined />} loading={restoreMutation.isPending} onClick={() => restoreMutation.mutate(post.id)}>恢复</Button>
                : <Space><Button type="text" icon={<EditOutlined />} onClick={() => navigate(`/admin/posts/${post.id}/edit`)} aria-label={`编辑 ${post.title}`} /><Button type="text" danger icon={<DeleteOutlined />} onClick={() => confirmDelete(post)} aria-label={`删除 ${post.title}`} /></Space>,
            },
          ]}
        />
      </Card>
    </div>
  );
}
