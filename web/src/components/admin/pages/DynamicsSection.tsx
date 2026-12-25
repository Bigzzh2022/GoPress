import { useState } from 'react';
import { App, Button, DatePicker, Form, Input, Modal, Popconfirm, Space, Switch, Table, Tag } from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { adminApi, type RawAdminDynamic } from '../../../lib/admin';
import { getErrorMessage } from '../../../lib/errors';
import { formatInTimezone } from '../../../utils/time';

export function DynamicsSection() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState('');
  const [keywordInput, setKeywordInput] = useState('');
  const [editing, setEditing] = useState<RawAdminDynamic | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [form] = Form.useForm();

  const query = useQuery({
    queryKey: ['admin', 'dynamics', { page, keyword }],
    queryFn: () => adminApi.dynamicsPage({ page, pageSize: 10, keyword }),
  });

  const invalidate = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['admin', 'dynamics'] }),
      qc.invalidateQueries({ queryKey: ['public', 'dynamics'] }),
      qc.invalidateQueries({ queryKey: ['public', 'dynamics-widget'] }),
    ]);
  };

  const saveMut = useMutation({
    mutationFn: async (vals: Record<string, unknown>) => {
      const imagesLines = String(vals.extraImages || '').split('\n').map((s) => s.trim()).filter(Boolean);
      const body: Record<string, unknown> = {
        content: String(vals.content || '').trim(),
        location: String(vals.location || '').trim(),
        pinned: Boolean(vals.pinned),
      };
      if (imagesLines.length) body.images = imagesLines.map((src) => ({ src, alt: '' }));
      if (vals.published) body.published = (vals.published as dayjs.Dayjs).toISOString();
      if (editing) return adminApi.updateDynamic(editing.id, body);
      return adminApi.createDynamic(body);
    },
    onSuccess: async () => {
      message.success(editing ? '动态已更新' : '动态已发布');
      setModalOpen(false);
      setEditing(null);
      form.resetFields();
      await invalidate();
    },
    onError: (e) => message.error(getErrorMessage(e, '保存动态失败')),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => adminApi.deleteDynamic(id),
    onSuccess: async () => { message.success('动态已删除'); await invalidate(); },
    onError: (e) => message.error(getErrorMessage(e, '删除失败')),
  });

  const pinMut = useMutation({
    mutationFn: ({ id, pinned }: { id: string; pinned: boolean }) => adminApi.updateDynamic(id, { pinned }),
    onSuccess: invalidate,
    onError: (e) => message.error(getErrorMessage(e)),
  });

  const openCreate = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ content: '', location: '', pinned: false, published: dayjs(), extraImages: '' });
    setModalOpen(true);
  };

  const openEdit = (rec: RawAdminDynamic) => {
    setEditing(rec);
    form.setFieldsValue({
      content: rec.contentMd || rec.html.replace(/<[^>]+>/g, '').trim(),
      location: rec.location || '',
      pinned: Boolean(rec.pinned),
      published: rec.published ? dayjs(rec.published) : dayjs(),
      extraImages: '',
    });
    setModalOpen(true);
  };

  return (
    <div>
      <div className="admin-toolbar" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
        <Space>
          <Input.Search
            placeholder="按正文或位置搜索动态" allowClear value={keywordInput}
            onChange={(e) => setKeywordInput(e.target.value)}
            onSearch={(v) => { setKeyword(v); setPage(1); }} style={{ width: 280 }}
          />
        </Space>
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>发布动态</Button>
      </div>

      <Table<RawAdminDynamic>
        rowKey="id"
        loading={query.isLoading}
        dataSource={query.data?.items || []}
        pagination={{
          current: page, pageSize: 10, total: query.data?.total ?? 0, onChange: setPage, showSizeChanger: false,
        }}
        columns={[
          {
            title: '内容', dataIndex: 'contentMd', width: '42%',
            render: (_: string, rec) => (
              <div>
                <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                  {(rec.contentMd || rec.html.replace(/<[^>]+>/g, ' ')).slice(0, 120)}
                </div>
                {rec.images?.length > 0 && <Tag style={{ marginTop: 4 }}>{rec.images.length} 张图片</Tag>}
              </div>
            ),
          },
          { title: '位置', dataIndex: 'location', width: 110, render: (v: string) => v || '—' },
          { title: '发布时间', dataIndex: 'published', width: 170, render: (v: string) => formatInTimezone(v, undefined, 'datetime') },
          {
            title: '置顶', dataIndex: 'pinned', width: 80,
            render: (v: boolean, rec) => (
              <Switch size="small" checked={v} onChange={(checked) => pinMut.mutate({ id: rec.id, pinned: checked })} aria-label="切换置顶" />
            ),
          },
          {
            title: '操作', width: 150,
            render: (_, rec) => (
              <Space>
                <Button size="small" icon={<EditOutlined />} onClick={() => openEdit(rec)}>编辑</Button>
                <Popconfirm title="确认删除这条动态？" description="删除后不可恢复" onConfirm={() => deleteMut.mutate(rec.id)}>
                  <Button size="small" danger icon={<DeleteOutlined />}>删除</Button>
                </Popconfirm>
              </Space>
            ),
          },
        ]}
      />

      <Modal
        title={editing ? '编辑动态' : '发布新动态'}
        open={modalOpen}
        onCancel={() => { setModalOpen(false); setEditing(null); }}
        onOk={() => form.submit()}
        confirmLoading={saveMut.isPending}
        okText={editing ? '保存修改' : '发布动态'}
        width={680}
      >
        <Form form={form} layout="vertical" onFinish={(vals) => saveMut.mutate(vals)}>
          <Form.Item name="content" label="动态内容（支持 Markdown）" rules={[{ required: true, message: '请填写动态内容' }]}>
            <Input.TextArea rows={6} placeholder="记录今天的心情、想法或日常……支持图片链接 ![](url)" />
          </Form.Item>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <Form.Item name="location" label="位置（可选）" rules={[{ max: 100 }]}>
              <Input placeholder="例如：广西 / 上海" />
            </Form.Item>
            <Form.Item name="published" label="发布时间">
              <DatePicker showTime style={{ width: '100%' }} placeholder="默认当前时间" />
            </Form.Item>
          </div>
          <Form.Item name="pinned" label="置顶动态" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item name="extraImages" label="额外追加图片 URL（每行一张，可选）" extra="正文内嵌图片会自动归集到底部图片网格；此处可补充额外图片地址">
            <Input.TextArea rows={3} placeholder="https://example.com/photo.jpg" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
