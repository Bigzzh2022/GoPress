import { useState } from 'react';
import { App, AutoComplete, Button, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Switch, Table, Tag } from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminApi, type RawAdminProject } from '../../../lib/admin';
import { getErrorMessage } from '../../../lib/errors';
import { projectStatusMeta, projectStatusOrder } from '../../../utils/projects';

export function ProjectsSection() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<RawAdminProject | null>(null);
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm();

  const query = useQuery({ queryKey: ['admin', 'projects'], queryFn: adminApi.adminProjects });
  const invalidate = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['admin', 'projects'] }),
      qc.invalidateQueries({ queryKey: ['public', 'projects'] }),
    ]);
  };

  const saveMut = useMutation({
    mutationFn: (vals: Record<string, unknown>) => {
      const links = (Array.isArray(vals.links) ? vals.links : []).map((l: Record<string, unknown>) => ({
        label: String(l.label || '').trim(), icon: String(l.icon || '').trim(), value: String(l.value || '').trim(),
      })).filter((l) => l.label && l.value);
      const body: Record<string, unknown> = {
        title: String(vals.title || '').trim(),
        slug: String(vals.slug || '').trim() || undefined,
        published: String(vals.published || '').trim() || undefined,
        draft: Boolean(vals.draft),
        order: typeof vals.order === 'number' ? vals.order : 0,
        description: String(vals.description || '').trim(),
        image: String(vals.image || '').trim(),
        tags: Array.isArray(vals.tags) ? vals.tags : [],
        links,
        status: String(vals.status || 'published').trim() || 'published',
        lang: String(vals.lang || '').trim(),
        content: String(vals.content || ''),
      };
      if (editing) return adminApi.updateProject(editing.slug, body);
      return adminApi.createProject(body);
    },
    onSuccess: async () => {
      message.success(editing ? '项目已更新' : '项目已创建');
      setOpen(false);
      setEditing(null);
      form.resetFields();
      await invalidate();
    },
    onError: (e) => message.error(getErrorMessage(e, '保存项目失败')),
  });

  const delMut = useMutation({
    mutationFn: (slug: string) => adminApi.deleteProject(slug),
    onSuccess: async () => { message.success('项目已删除'); await invalidate(); },
    onError: (e) => message.error(getErrorMessage(e)),
  });

  const openModal = (rec?: RawAdminProject) => {
    setEditing(rec || null);
    form.resetFields();
    form.setFieldsValue(rec ? {
      title: rec.title, slug: rec.slug, published: (rec.published || '').slice(0, 10),
      draft: rec.draft, order: rec.order ?? 0, description: rec.description, image: rec.image,
      tags: rec.tags || [], links: rec.links || [], status: rec.status || 'published', lang: rec.lang || '', content: rec.content || '',
    } : {
      title: '', slug: '', published: '', draft: false, order: 0, description: '', image: '',
      tags: [], links: [{ label: 'GitHub', icon: 'github', value: '' }], status: 'published', lang: '', content: '',
    });
    setOpen(true);
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
        <span className="admin-muted">对应内容集合 projects：每个项目包含 README Markdown 正文、状态与外链按钮。</span>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => openModal()}>新建项目</Button>
      </div>

      <Table<RawAdminProject>
        rowKey="slug"
        loading={query.isLoading}
        dataSource={query.data || []}
        pagination={{ pageSize: 10 }}
        columns={[
          {
            title: '项目', dataIndex: 'title',
            render: (_: string, rec) => (
              <div><strong>{rec.title}</strong><div className="admin-muted" style={{ fontSize: 12 }}>slug: {rec.slug}</div></div>
            ),
          },
          {
            title: '项目状态', dataIndex: 'status', width: 120,
            render: (s: string) => {
              const m = projectStatusMeta(s);
              return <Tag color={m.tone === 'green' ? 'green' : m.tone === 'amber' ? 'orange' : 'default'}>{m.label}</Tag>;
            },
          },
          { title: '排序权重', dataIndex: 'order', width: 90 },
          { title: '日期', dataIndex: 'published', width: 120, render: (d: string) => (d || '').slice(0, 10) },
          {
            title: '可见性', dataIndex: 'draft', width: 90,
            render: (d: boolean) => d ? <Tag color="default">草稿隐藏</Tag> : <Tag color="blue">公开</Tag>,
          },
          {
            title: '操作', width: 160,
            render: (_, rec) => (
              <Space>
                <Button size="small" icon={<EditOutlined />} onClick={() => openModal(rec)}>编辑</Button>
                <Popconfirm title="确认删除该项目？" onConfirm={() => delMut.mutate(rec.slug)}>
                  <Button size="small" danger icon={<DeleteOutlined />}>删除</Button>
                </Popconfirm>
              </Space>
            ),
          },
        ]}
      />

      <Modal
        title={editing ? '编辑项目' : '新建项目'}
        open={open}
        onCancel={() => setOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={saveMut.isPending}
        okText="保存项目"
        width={880}
      >
        <Form form={form} layout="vertical" onFinish={(vals) => saveMut.mutate(vals)}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Form.Item name="title" label="项目名称" rules={[{ required: true, message: '请输入项目名称' }]}>
              <Input placeholder="例如：Firefly" />
            </Form.Item>
            <Form.Item name="slug" label="自定义 slug（可选）" rules={[{ pattern: /^$|^[a-z0-9][a-z0-9-]{0,119}$/, message: '小写字母、数字和连字符' }]}>
              <Input placeholder="留空自动按名称拼音生成" />
            </Form.Item>
            <Form.Item name="status" label="项目状态 key" extra="标准 key 支持本地化配色；自定义字符串原样显示">
              <AutoComplete
                options={projectStatusOrder.map((s) => ({ value: s, label: `${s}（${projectStatusMeta(s).label}）` }))}
                placeholder="published"
              />
            </Form.Item>
            <Form.Item name="published" label="日期（YYYY-MM-DD）" rules={[{ pattern: /^$|^\d{4}-\d{2}-\d{2}$/, message: '格式 YYYY-MM-DD' }]}>
              <Input placeholder="2025-10-01（留空使用今天）" />
            </Form.Item>
            <Form.Item name="order" label="排序权重 order" extra="数字越大越靠前；相同则按日期降序"><InputNumber style={{ width: '100%' }} /></Form.Item>
            <Form.Item name="draft" label="草稿（不在公开站显示）" valuePropName="checked"><Switch /></Form.Item>
          </div>
          <Form.Item name="description" label="项目简介"><Input.TextArea rows={2} maxLength={1000} /></Form.Item>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12 }}>
            <Form.Item name="image" label="封面图 URL"><Input placeholder="https://... 或 /uploads/..." /></Form.Item>
            <Form.Item name="lang" label="页面语言（可选）"><Input placeholder="如 zh_CN" /></Form.Item>
          </div>
          <Form.Item name="tags" label="项目标签（搜索筛选用，无需在文章标签库中）">
            <Select mode="tags" open={false} placeholder="回车添加项目标签" tokenSeparators={[',', '，']} />
          </Form.Item>

          <Form.Item label="外链按钮（label / icon / value）">
            <Form.List name="links">
              {(fields, { add, remove }) => (
                <div>
                  {fields.map((f) => (
                    <Space key={f.key} style={{ display: 'flex', marginBottom: 8 }} align="baseline">
                      <Form.Item name={[f.name, 'label']} noStyle rules={[{ required: true, message: '按钮文字' }]}>
                        <Input placeholder="按钮文字，如 GitHub" style={{ width: 150 }} />
                      </Form.Item>
                      <Form.Item name={[f.name, 'icon']} noStyle>
                        <Input placeholder="图标（可选）" style={{ width: 130 }} />
                      </Form.Item>
                      <Form.Item name={[f.name, 'value']} noStyle rules={[{ required: true, message: '链接地址' }]}>
                        <Input placeholder="https://github.com/..." style={{ width: 320 }} />
                      </Form.Item>
                      <Button type="text" danger onClick={() => remove(f.name)}>移除</Button>
                    </Space>
                  ))}
                  <Button type="dashed" size="small" onClick={() => add({ label: '', icon: '', value: '' })}>添加外链按钮</Button>
                </div>
              )}
            </Form.List>
          </Form.Item>

          <Form.Item name="content" label="项目 README 正文（Markdown）">
            <Input.TextArea rows={8} placeholder="# 项目介绍\n\n详细说明、特性与使用方法……" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
