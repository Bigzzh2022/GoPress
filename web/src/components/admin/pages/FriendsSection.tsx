import { useState } from 'react';
import { App, Avatar, Button, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Switch, Table, Tag } from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminApi, type RawAdminFriend } from '../../../lib/admin';
import { getErrorMessage } from '../../../lib/errors';

export function FriendsSection() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<RawAdminFriend | null>(null);
  const [open, setOpen] = useState(false);
  const [form] = Form.useForm();

  const query = useQuery({ queryKey: ['admin', 'friends'], queryFn: adminApi.adminFriends });
  const invalidate = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['admin', 'friends'] }),
      qc.invalidateQueries({ queryKey: ['public', 'friends'] }),
    ]);
  };

  const saveMut = useMutation<unknown, unknown, Record<string, unknown>>({
    mutationFn: async (vals: Record<string, unknown>) => {
      const body = {
        name: String(vals.name || '').trim(),
        url: String(vals.url || '').trim(),
        avatar: String(vals.avatar || '').trim(),
        description: String(vals.description || '').trim(),
        tags: Array.isArray(vals.tags) ? (vals.tags as string[]) : [],
        weight: typeof vals.weight === 'number' ? vals.weight : 0,
        enabled: vals.enabled !== false,
      };
      if (editing) return await adminApi.updateFriend(editing.id, body);
      return await adminApi.createFriend(body);
    },
    onSuccess: async () => {
      message.success(editing ? '友链已更新' : '友链已添加');
      setOpen(false);
      setEditing(null);
      form.resetFields();
      await invalidate();
    },
    onError: (e) => message.error(getErrorMessage(e, '保存友链失败')),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => adminApi.deleteFriend(id),
    onSuccess: async () => { message.success('友链已删除'); await invalidate(); },
    onError: (e) => message.error(getErrorMessage(e)),
  });

  const toggleMut = useMutation({
    mutationFn: (rec: RawAdminFriend) => adminApi.updateFriend(rec.id, {
      name: rec.name, url: rec.url, avatar: rec.avatar, description: rec.description,
      tags: rec.tags || [], weight: rec.weight ?? 0, enabled: !rec.enabled,
    }),
    onSuccess: invalidate,
    onError: (e) => message.error(getErrorMessage(e)),
  });

  const openModal = (rec?: RawAdminFriend) => {
    setEditing(rec || null);
    form.resetFields();
    form.setFieldsValue(rec ? {
      name: rec.name, url: rec.url, avatar: rec.avatar, description: rec.description,
      tags: rec.tags || [], weight: rec.weight ?? 0, enabled: rec.enabled !== false,
    } : { name: '', url: '', avatar: '', description: '', tags: [], weight: 0, enabled: true });
    setOpen(true);
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
        <span className="admin-muted">共 {query.data?.length ?? 0} 条友链 · 权重越大越靠前（开启随机排序配置后忽略权重）</span>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => openModal()}>添加友链</Button>
      </div>
      <Table<RawAdminFriend>
        rowKey="id"
        loading={query.isLoading}
        dataSource={query.data || []}
        pagination={{ pageSize: 12 }}
        columns={[
          {
            title: '友链站点', dataIndex: 'name',
            render: (_: string, rec) => (
              <Space>
                <Avatar src={rec.avatar || undefined} shape="square" size={36}>{rec.name?.slice(0, 1)}</Avatar>
                <div>
                  <strong>{rec.name}</strong>
                  <div className="admin-muted" style={{ fontSize: 12 }}>{rec.url}</div>
                </div>
              </Space>
            ),
          },
          { title: '描述', dataIndex: 'description', ellipsis: true },
          {
            title: '标签', dataIndex: 'tags', width: 180,
            render: (tags: string[]) => (tags || []).map((t) => <Tag key={t}>{t}</Tag>),
          },
          { title: '权重', dataIndex: 'weight', width: 80 },
          {
            title: '启用', dataIndex: 'enabled', width: 80,
            render: (v: boolean, rec) => <Switch size="small" checked={v} onChange={() => toggleMut.mutate(rec)} aria-label="切换启用状态" />,
          },
          {
            title: '操作', width: 160,
            render: (_, rec) => (
              <Space>
                <Button size="small" icon={<EditOutlined />} onClick={() => openModal(rec)}>编辑</Button>
                <Popconfirm title="确认删除该友链？" onConfirm={() => delMut.mutate(rec.id)}>
                  <Button size="small" danger icon={<DeleteOutlined />}>删除</Button>
                </Popconfirm>
              </Space>
            ),
          },
        ]}
      />

      <Modal
        title={editing ? '编辑友链' : '添加友链'}
        open={open}
        onCancel={() => setOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={saveMut.isPending}
        okText="保存"
      >
        <Form form={form} layout="vertical" onFinish={(vals) => saveMut.mutate(vals)}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Form.Item name="name" label="站点名称" rules={[{ required: true, message: '请输入站点名称' }]}>
              <Input placeholder="例如：夏夜流萤" />
            </Form.Item>
            <Form.Item
              name="url" label="站点地址" rules={[
                { required: true, message: '请输入站点地址' },
                { pattern: /^(https?:\/\/|\/)/i, message: '请使用 http(s):// 或 / 开头的地址' },
              ]}
            >
              <Input placeholder="https://blog.example.com" />
            </Form.Item>
          </div>
          <Form.Item name="avatar" label="头像 / 图标 URL">
            <Input placeholder="https://example.com/avatar.png" />
          </Form.Item>
          <Form.Item name="description" label="友链描述">
            <Input.TextArea rows={2} maxLength={500} placeholder="一句话介绍对方站点" />
          </Form.Item>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 12 }}>
            <Form.Item name="tags" label="分组标签（回车添加）" extra="用于前台友链页标签筛选">
              <Select mode="tags" open={false} placeholder="输入后按回车添加" tokenSeparators={[',', '，']} />
            </Form.Item>
            <Form.Item name="weight" label="权重"><InputNumber style={{ width: '100%' }} /></Form.Item>
            <Form.Item name="enabled" label="启用" valuePropName="checked"><Switch /></Form.Item>
          </div>
        </Form>
      </Modal>
    </div>
  );
}
