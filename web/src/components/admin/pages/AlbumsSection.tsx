import { useState } from 'react';
import { App, Button, Form, Input, Modal, Popconfirm, Select, Space, Switch, Table, Tag } from 'antd';
import { DeleteOutlined, EditOutlined, PictureOutlined, PlusOutlined } from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminApi, type RawAdminAlbum } from '../../../lib/admin';
import { getErrorMessage } from '../../../lib/errors';

export function AlbumsSection() {
  const { message } = App.useApp();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<RawAdminAlbum | null>(null);
  const [albumModalOpen, setAlbumModalOpen] = useState(false);
  const [photosAlbum, setPhotosAlbum] = useState<RawAdminAlbum | null>(null);
  const [urlsText, setUrlsText] = useState('');
  const [form] = Form.useForm();

  const albumsQuery = useQuery({ queryKey: ['admin', 'albums'], queryFn: adminApi.adminAlbums });
  const photosQuery = useQuery({
    queryKey: ['admin', 'album-photos', photosAlbum?.id],
    queryFn: () => adminApi.adminPhotos(photosAlbum!.id),
    enabled: Boolean(photosAlbum),
  });

  const invalidateAlbums = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['admin', 'albums'] }),
      qc.invalidateQueries({ queryKey: ['public', 'albums'] }),
    ]);
  };

  const saveMut = useMutation<unknown, unknown, Record<string, unknown>>({
    mutationFn: async (vals: Record<string, unknown>) => {
      const body: Record<string, unknown> = {
        name: String(vals.name || '').trim(),
        date: String(vals.date || '').trim(),
        location: String(vals.location || '').trim(),
        description: String(vals.description || '').trim(),
        cover: String(vals.cover || '').trim(),
        tags: Array.isArray(vals.tags) ? vals.tags : [],
        passwordHint: String(vals.passwordHint || '').trim(),
      };
      if (vals.clear_password) body.password = '';
      else if (vals.password) body.password = String(vals.password);
      if (editing) return adminApi.updateAlbum(editing.id, body);
      body.id = String(vals.id || '').trim() || undefined;
      return adminApi.createAlbum(body);
    },
    onSuccess: async () => {
      message.success(editing ? '相册信息已更新' : '相册已创建');
      setAlbumModalOpen(false);
      setEditing(null);
      form.resetFields();
      await invalidateAlbums();
    },
    onError: (e) => message.error(getErrorMessage(e, '保存相册失败')),
  });

  const delAlbumMut = useMutation({
    mutationFn: (id: string) => adminApi.deleteAlbum(id),
    onSuccess: async () => { message.success('相册及其照片记录已删除'); await invalidateAlbums(); },
    onError: (e) => message.error(getErrorMessage(e)),
  });

  const addPhotosMut = useMutation({
    mutationFn: (urls: string) => adminApi.addAlbumPhotos(photosAlbum!.id, urls),
    onSuccess: async (res) => {
      message.success(`已添加 ${res.added} 张照片`);
      setUrlsText('');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin', 'album-photos', photosAlbum?.id] }),
        invalidateAlbums(),
      ]);
    },
    onError: (e) => message.error(getErrorMessage(e, '添加照片失败')),
  });

  const delPhotoMut = useMutation({
    mutationFn: (photoId: number) => adminApi.deleteAlbumPhoto(photoId),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin', 'album-photos', photosAlbum?.id] }),
        invalidateAlbums(),
      ]);
    },
    onError: (e) => message.error(getErrorMessage(e)),
  });

  const openAlbumModal = (rec?: RawAdminAlbum) => {
    setEditing(rec || null);
    form.resetFields();
    form.setFieldsValue(rec ? {
      id: rec.id, name: rec.name, date: rec.date, location: rec.location,
      description: rec.description, cover: rec.cover, tags: rec.tags || [],
      password: '', passwordHint: rec.passwordHint || '', clear_password: false,
    } : { id: '', name: '', date: '', location: '', description: '', cover: '', tags: [], password: '', passwordHint: '', clear_password: false });
    setAlbumModalOpen(true);
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
        <span className="admin-muted">两级相册结构：先在相册内添加照片 URL，公开站按封面优先级与瀑布流自动展示。</span>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => openAlbumModal()}>新建相册</Button>
      </div>

      <Table<RawAdminAlbum>
        rowKey="id"
        loading={albumsQuery.isLoading}
        dataSource={albumsQuery.data || []}
        pagination={{ pageSize: 10 }}
        columns={[
          {
            title: '相册', dataIndex: 'name',
            render: (_: string, rec) => (
              <Space>
                {rec.cover
                  ? <img src={rec.cover} alt="" style={{ width: 64, height: 44, objectFit: 'cover', borderRadius: 6 }} />
                  : <span style={{ display: 'inline-flex', width: 64, height: 44, alignItems: 'center', justifyContent: 'center', background: '#f0f2f0', borderRadius: 6 }}><PictureOutlined /></span>}
                <div><strong>{rec.name}</strong><div className="admin-muted" style={{ fontSize: 12 }}>ID: {rec.id}</div></div>
              </Space>
            ),
          },
          { title: '日期 / 地点', width: 180, render: (_, rec) => `${rec.date || '未填日期'} ${rec.location ? '· ' + rec.location : ''}` },
          { title: '标签', dataIndex: 'tags', width: 170, render: (tags: string[]) => (tags || []).map((t) => <Tag key={t}>{t}</Tag>) },
          { title: '照片数', dataIndex: 'photoCount', width: 80 },
          {
            title: '访问保护', width: 100,
            render: (_, rec) => rec.passwordProtected ? <Tag color="orange">密码保护</Tag> : <Tag>公开</Tag>,
          },
          {
            title: '操作', width: 280,
            render: (_, rec) => (
              <Space wrap>
                <Button size="small" type="primary" ghost icon={<PictureOutlined />} onClick={() => { setPhotosAlbum(rec); setUrlsText(''); }}>管理照片</Button>
                <Button size="small" icon={<EditOutlined />} onClick={() => openAlbumModal(rec)}>编辑</Button>
                <Popconfirm title="删除整个相册？" description="相册内所有照片记录将一并删除，不可恢复。" onConfirm={() => delAlbumMut.mutate(rec.id)}>
                  <Button size="small" danger icon={<DeleteOutlined />}>删除</Button>
                </Popconfirm>
              </Space>
            ),
          },
        ]}
      />

      <Modal
        title={editing ? `编辑相册：${editing.name}` : '新建相册'}
        open={albumModalOpen}
        onCancel={() => setAlbumModalOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={saveMut.isPending}
        okText="保存相册"
        width={680}
      >
        <Form form={form} layout="vertical" onFinish={(vals) => saveMut.mutate(vals)}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Form.Item name="name" label="相册名称" rules={[{ required: true, message: '请输入相册名称' }]}>
              <Input placeholder="例如：上海之旅" />
            </Form.Item>
            <Form.Item name="id" label="相册 ID（作为 URL 路径，创建后不可改）">
              <Input disabled={Boolean(editing)} placeholder="留空由名称生成，如 shanghai-2025" />
            </Form.Item>
            <Form.Item name="date" label="日期（YYYY-MM-DD）" rules={[{ pattern: /^$|^\d{4}-\d{2}-\d{2}$/, message: '格式应为 YYYY-MM-DD' }]}>
              <Input placeholder="2025-04-10" />
            </Form.Item>
            <Form.Item name="location" label="拍摄地点"><Input placeholder="上海" /></Form.Item>
          </div>
          <Form.Item name="description" label="相册描述"><Input.TextArea rows={2} /></Form.Item>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Form.Item name="cover" label="手动指定封面 URL" extra="留空则按 cover.* 文件优先、否则按第一张自动选取"><Input placeholder="/uploads/cover.jpg" /></Form.Item>
            <Form.Item name="tags" label="相册标签（筛选胶囊）"><Select mode="tags" open={false} placeholder="回车添加标签" /></Form.Item>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Form.Item name="password" label="相册密码（可选）" extra="仅保存密码保护状态，公开接口不返回密码原文">
              <Input.Password placeholder={editing?.passwordProtected ? '已设密码，留空保持不变' : '留空则公开访问'} />
            </Form.Item>
            <Form.Item name="passwordHint" label="密码提示"><Input placeholder="帮助访客回忆密码" /></Form.Item>
          </div>
          {editing?.passwordProtected && (
            <Form.Item name="clear_password" label="清除相册密码" valuePropName="checked">
              <Switch />
            </Form.Item>
          )}
        </Form>
      </Modal>

      <Modal
        title={photosAlbum ? `管理照片：${photosAlbum.name}` : '管理照片'}
        open={Boolean(photosAlbum)}
        onCancel={() => setPhotosAlbum(null)}
        footer={<Button onClick={() => setPhotosAlbum(null)}>完成</Button>}
        width={860}
      >
        {photosAlbum && (
          <div>
            <Form layout="vertical" onFinish={() => urlsText.trim() && addPhotosMut.mutate(urlsText)}>
              <Form.Item label="批量添加照片 URL（每行一个，# 开头的行视为注释自动忽略，兼容 urls.txt 写法）">
                <Input.TextArea
                  rows={4} value={urlsText} onChange={(e) => setUrlsText(e.target.value)}
                  placeholder={'# 以下为本站上传或外部图床链接\n/uploads/2026/photo-1.jpg\nhttps://example.com/photo-2.jpg'}
                />
              </Form.Item>
              <Button type="primary" htmlType="submit" icon={<PlusOutlined />} loading={addPhotosMut.isPending} disabled={!urlsText.trim()}>添加照片</Button>
            </Form>
            <div style={{ marginTop: 20 }}>
              <strong>当前照片（{photosQuery.data?.length ?? 0} 张）</strong>
              {photosQuery.isLoading && <p>正在加载照片…</p>}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 12, marginTop: 12 }}>
                {(photosQuery.data || []).map((p) => (
                  <div key={p.id} style={{ border: '1px solid #eee', borderRadius: 8, overflow: 'hidden' }}>
                    <img src={p.src} alt={p.alt} style={{ width: '100%', height: 110, objectFit: 'cover', display: 'block' }} />
                    <div style={{ padding: '6px 8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <small style={{ fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 85 }}>{p.src}</small>
                      <Button size="small" type="text" danger icon={<DeleteOutlined />} aria-label="删除这张照片" onClick={() => delPhotoMut.mutate(p.id)} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
