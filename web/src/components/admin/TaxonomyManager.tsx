import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert, App, Button, Card, Form, Input, Modal, Radio, Select, Space, Table, Tag as AntTag, Tooltip,
} from 'antd';
import {
  EditOutlined, FolderOutlined, PlusOutlined, SearchOutlined, TagsOutlined,
} from '@ant-design/icons';
import { Link } from 'react-router-dom';
import dayjs from 'dayjs';

import { adminApi } from '../../lib/admin';
import { getErrorMessage } from '../../lib/errors';
import { useDocumentTitle } from '../../app/hooks';
import type { Category, Tag } from '../../types';

type TaxonomyItem = Category | Tag;
type EditorValues = { name: string; slug?: string; description?: string };

interface Props {
  kind: 'category' | 'tag';
}

export function TaxonomyManager({ kind }: Props) {
  const isCategory = kind === 'category';
  const label = isCategory ? '分类' : '标签';
  const queryKey = isCategory ? 'categories' : 'tags';
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [keyword, setKeyword] = useState('');
  const [editing, setEditing] = useState<{ item?: TaxonomyItem } | null>(null);
  const [deleting, setDeleting] = useState<TaxonomyItem | null>(null);
  const [deleteMode, setDeleteMode] = useState<'replace' | 'clear'>('replace');
  const [replacementId, setReplacementId] = useState<number | undefined>();
  const [form] = Form.useForm<EditorValues>();

  useDocumentTitle(`${label}管理`);

  const listQuery = useQuery({
    queryKey: ['admin', queryKey],
    queryFn: isCategory ? adminApi.categories : adminApi.tags,
  });

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'tags'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'posts'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['public', 'categories'] }),
      queryClient.invalidateQueries({ queryKey: ['public', 'tags'] }),
      queryClient.invalidateQueries({ queryKey: ['public', 'posts'] }),
      queryClient.invalidateQueries({ queryKey: ['public', 'post'] }),
      queryClient.invalidateQueries({ queryKey: ['public', 'archives'] }),
    ]);
  };

  const save = useMutation({
    mutationFn: async (values: EditorValues) => {
      const payload = {
        name: values.name.trim(),
        slug: values.slug?.trim() || '',
        description: values.description?.trim() || '',
      };
      if (editing?.item) {
        return isCategory
          ? adminApi.updateCategory(editing.item.id, payload)
          : adminApi.updateTag(editing.item.id, payload);
      }
      return isCategory ? adminApi.createCategory(payload) : adminApi.createTag(payload);
    },
    onSuccess: async (saved) => {
      message.success(editing?.item ? `${label}「${saved.name}」已更新` : `${label}「${saved.name}」已创建`);
      setEditing(null);
      form.resetFields();
      await invalidateAll();
    },
    onError: (error) => message.error(getErrorMessage(error, `${label}保存失败`)),
  });

  const remove = useMutation({
    mutationFn: async () => {
      if (!deleting) throw new Error('未选择要删除的项目');
      const hasReferences = (deleting.reference_count ?? 0) > 0;
      const options = {
        force: hasReferences || deleteMode === 'replace',
        replacement: deleteMode === 'replace' ? replacementId : undefined,
      };
      return isCategory
        ? adminApi.deleteCategory(deleting.id, options)
        : adminApi.deleteTag(deleting.id, options);
    },
    onSuccess: async () => {
      message.success(`${label}已删除，相关文章引用已同步处理`);
      setDeleting(null);
      await invalidateAll();
    },
    onError: async (error) => {
      message.error(getErrorMessage(error, `删除${label}失败`));
      await listQuery.refetch();
    },
  });

  const items = useMemo(() => {
    const query = keyword.trim().toLowerCase();
    return [...(listQuery.data || [])]
      .filter((item) => !query
        || item.name.toLowerCase().includes(query)
        || item.slug.toLowerCase().includes(query)
        || (item.description || '').toLowerCase().includes(query))
      .sort((left, right) => right.post_count - left.post_count || left.name.localeCompare(right.name, 'zh-CN'));
  }, [listQuery.data, keyword]);

  const allItems = listQuery.data || [];
  const unusedCount = allItems.filter((item) => (item.reference_count ?? 0) === 0).length;
  const candidates = useMemo(
    () => allItems.filter((item) => item.id !== deleting?.id),
    [allItems, deleting],
  );

  const openCreate = () => {
    form.resetFields();
    setEditing({});
  };
  const openEdit = (item: TaxonomyItem) => {
    form.setFieldsValue({ name: item.name, slug: item.slug, description: item.description || '' });
    setEditing({ item });
  };
  const openDelete = (item: TaxonomyItem) => {
    setDeleting(item);
    setDeleteMode('replace');
    setReplacementId(undefined);
  };

  const references = deleting?.reference_count ?? 0;
  const deleteNeedsReplacement = deleteMode === 'replace';
  const deleteConfirmDisabled = Boolean(deleting && references > 0 && deleteNeedsReplacement && !replacementId);

  return (
    <div className="admin-page taxonomy-admin-page">
      <div className="admin-page-heading">
        <div>
          <p>{isCategory ? 'CONTENT TAXONOMY' : 'KEYWORD TAXONOMY'}</p>
          <h1>{label}管理</h1>
          <span>在这里统一新增、重命名和清理{label}；文章编辑器只能从已存在的{label}中选择。</span>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>新建{label}</Button>
      </div>

      <div className="taxonomy-summary-grid">
        <Card size="small"><span>全部{label}</span><strong>{allItems.length}</strong></Card>
        <Card size="small"><span>正在被引用</span><strong>{allItems.length - unusedCount}</strong></Card>
        <Card size="small"><span>暂未使用</span><strong>{unusedCount}</strong></Card>
      </div>

      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="重命名与删除的保护规则"
        description={isCategory
          ? '修改分类名称会自动更新所有引用文章（含草稿与回收站）的 frontmatter，正文与修改时间不变。删除仍被引用的分类时，需指定目标分类接收文章，或明确设为未分类。'
          : '修改标签名称会自动更新所有引用文章（含草稿与回收站），正文不变。删除仍被引用的标签时，可合并到其他标签，或确认从文章中移除该标签。'}
      />

      <Card className="admin-table-card">
        <div className="table-filters is-compact" style={{ marginBottom: 16 }}>
          <Input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder={`搜索${label}名称、slug 或描述`}
            prefix={<SearchOutlined />}
            allowClear
            style={{ maxWidth: 360 }}
          />
        </div>
        <Table<TaxonomyItem>
          rowKey="id"
          dataSource={items}
          loading={listQuery.isLoading}
          pagination={{ pageSize: 20, showSizeChanger: true, hideOnSinglePage: true }}
          scroll={{ x: 820 }}
          locale={{ emptyText: keyword ? `没有匹配的${label}` : `还没有${label}，点击右上角「新建${label}」开始整理` }}
          columns={[
            {
              title: label, dataIndex: 'name', width: 300,
              render: (_, item) => (
                <div className="taxonomy-name">
                  <span>{isCategory ? <FolderOutlined /> : <TagsOutlined />}</span>
                  <div>
                    <strong>{isCategory ? item.name : <AntTag color="orange">#{item.name}</AntTag>}</strong>
                    <small>slug: {item.slug}{item.description ? ` · ${item.description}` : ''}</small>
                  </div>
                </div>
              ),
            },
            {
              title: '公开文章', dataIndex: 'post_count', width: 140,
              render: (count: number, item) => {
                const refs = item.reference_count ?? count;
                return (
                  <Tooltip title={refs !== count ? `含草稿与回收站在内共 ${refs} 篇文章引用` : '公开可见文章数'}>
                    <span>{count} 篇{refs !== count && <small className="admin-muted">（引用 {refs}）</small>}</span>
                  </Tooltip>
                );
              },
            },
            {
              title: '创建时间', dataIndex: 'created_at', width: 130,
              render: (value: string) => value ? dayjs(value).format('YYYY-MM-DD') : '—',
            },
            {
              title: '操作', key: 'actions', fixed: 'right', width: 230,
              render: (_, item) => (
                <Space size={4} wrap>
                  <Link to={`/admin/posts?${isCategory ? 'category' : 'tag'}=${encodeURIComponent(item.name)}`}>查看文章</Link>
                  <Button type="link" size="small" icon={<EditOutlined />} onClick={() => openEdit(item)}>编辑</Button>
                  <Button type="link" size="small" danger onClick={() => openDelete(item)}>删除</Button>
                </Space>
              ),
            },
          ]}
        />
      </Card>

      <Modal
        title={editing?.item ? `编辑${label}` : `新建${label}`}
        open={editing !== null}
        onCancel={() => { if (!save.isPending) setEditing(null); }}
        onOk={() => form.submit()}
        okText={editing?.item ? '保存修改' : `创建${label}`}
        confirmLoading={save.isPending}
        destroyOnHidden
      >
        <Form<EditorValues> form={form} layout="vertical" requiredMark={false} onFinish={(values) => save.mutate(values)} initialValues={{ name: '', slug: '', description: '' }}>
          <Form.Item name="name" label={`${label}名称`} rules={[
            { required: true, whitespace: true, message: `请输入${label}名称` },
            { max: 50, message: '不能超过 50 个字符' },
          ]}>
            <Input maxLength={50} placeholder={isCategory ? '例如：后端工程' : '例如：Go'} />
          </Form.Item>
          <Form.Item
            name="slug"
            label="Slug（可选）"
            extra="留空时按名称自动生成（中文转拼音）。修改名称而不改 slug 时 URL 保持不变。"
            rules={[{ pattern: /^[a-z0-9][a-z0-9-]{0,119}$/, message: '仅使用小写字母、数字和连字符，且以字母或数字开头' }]}
          >
            <Input placeholder={isCategory ? 'backend' : 'golang'} />
          </Form.Item>
          <Form.Item name="description" label="描述（可选）" rules={[{ max: 300 }]}>
            <Input.TextArea rows={3} maxLength={300} showCount placeholder={`补充这个${label}的用途说明`} />
          </Form.Item>
          {editing?.item && <Alert type="info" showIcon message="若修改了名称，保存后会同步更新所有引用文章中的对应字段。" />}
        </Form>
      </Modal>

      <Modal
        title={`删除${label}「${deleting?.name || ''}」？`}
        open={deleting !== null}
        onCancel={() => { if (!remove.isPending) setDeleting(null); }}
        onOk={() => remove.mutate()}
        okText="确认删除"
        okButtonProps={{ danger: true, disabled: deleteConfirmDisabled }}
        confirmLoading={remove.isPending}
      >
        {deleting && references === 0 && (
          <p>该{label}当前没有被任何文章（含草稿与回收站）引用，可以直接安全删除。</p>
        )}
        {deleting && references > 0 && (
          <Space direction="vertical" size={16} className="w-full">
            <Alert
              type="warning"
              showIcon
              message={`有 ${references} 篇文章正在引用它（含草稿与回收站）`}
              description="文章本身和正文都不会被删除，你只需要选择如何处理文章上的这项关联。"
            />
            <Radio.Group
              value={deleteMode}
              onChange={(event) => { setDeleteMode(event.target.value); setReplacementId(undefined); }}
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
              options={isCategory ? [
                { value: 'replace', label: '移动到其他已有分类（推荐）' },
                { value: 'clear', label: '清空这些文章的分类（设为未分类）' },
              ] : [
                { value: 'replace', label: '合并到其他已有标签（文章已有该标签时自动去重）' },
                { value: 'clear', label: '从引用文章中移除此标签' },
              ]}
            />
            {deleteNeedsReplacement && (
              <Select<number>
                className="w-full"
                style={{ width: '100%' }}
                placeholder={`选择接收文章的目标${label}`}
                showSearch
                optionFilterProp="label"
                value={replacementId}
                onChange={(value) => setReplacementId(value)}
                options={candidates.map((item) => ({ value: item.id, label: item.name }))}
                notFoundContent={`没有其他可选${label}，请选择不替换的选项`}
              />
            )}
          </Space>
        )}
      </Modal>
    </div>
  );
}
