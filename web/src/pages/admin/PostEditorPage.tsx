import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, AutoComplete, Button, Card, DatePicker, Form, Input, InputNumber, Modal, Select, Spin, Switch, Tag } from 'antd';
import { ArrowLeftOutlined, EyeOutlined, SaveOutlined } from '@ant-design/icons';
import { Link, useNavigate, useParams } from 'react-router-dom';
import dayjs, { type Dayjs } from 'dayjs';
import { adminApi, type EditorPayload } from '../../lib/admin';
import { fetchSeries } from '../../lib/api';
import { getErrorMessage } from '../../lib/errors';
import { useDocumentTitle } from '../../app/hooks';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import { VditorEditor } from '../../components/VditorEditor';
import type { PostStatus } from '../../types';

type PostFormValues = {
  title: string;
  slug: string;
  excerpt: string;
  content_md: string;
  cover_image: string;
  category_name: string;
  tag_names: string[];
  status: PostStatus;
  published_at?: Dayjs | null;
  password?: string;
  clear_password?: boolean;
  password_hint?: string;
  author?: string;
  series?: string;
  series_order?: number | null;
  license_name?: string;
  license_url?: string;
  source_link?: string;
};

export default function PostEditorPage() {
  const { id } = useParams();
  const parsedId = id === undefined ? null : Number(id);
  const postId = parsedId !== null && Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null;
  const invalidId = id !== undefined && postId === null;
  const isEdit = postId !== null;
  const navigate = useNavigate();
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<PostFormValues>();
  const watchedStatus = Form.useWatch('status', form);
  const watchedPublishedAt = Form.useWatch('published_at', form);
  const watchClearPassword = Form.useWatch('clear_password', form);
  const scheduledAt = watchedStatus === 'published' && watchedPublishedAt && watchedPublishedAt.isAfter(dayjs()) ? watchedPublishedAt : null;
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewHtml, setPreviewHtml] = useState('');
  const [dirty, setDirty] = useState(false);
  useUnsavedChanges(dirty);
  useDocumentTitle(isEdit ? '编辑文章' : '写新文章');

  const postQuery = useQuery({ queryKey: ['admin', 'post', postId], queryFn: () => adminApi.post(postId!), enabled: isEdit });
  const categoriesQuery = useQuery({ queryKey: ['admin', 'categories'], queryFn: adminApi.categories });
  const tagsQuery = useQuery({ queryKey: ['admin', 'tags'], queryFn: adminApi.tags });
  const seriesQuery = useQuery({ queryKey: ['public', 'series', 'admin-options'], queryFn: () => fetchSeries().catch(() => []), staleTime: 60_000, retry: false });

  // 只提供后台注册表中已有的选项；历史文章里未登记的旧值仅作为当前值的保留/移除选项。
  const categoryOptions = useMemo(() => {
    const options = (categoriesQuery.data || []).map((item) => ({ value: item.name, label: item.name }));
    const current = postQuery.data?.category?.name;
    if (current && !options.some((item) => item.value.toLowerCase() === current.toLowerCase())) {
      options.push({ value: current, label: `${current}（历史值，可保留或清除）` });
    }
    return options;
  }, [categoriesQuery.data, postQuery.data]);

  const tagOptions = useMemo(() => {
    const options = (tagsQuery.data || []).map((item) => ({ value: item.name, label: `# ${item.name}` }));
    for (const tag of postQuery.data?.tags || []) {
      if (!options.some((item) => item.value.toLowerCase() === tag.name.toLowerCase())) {
        options.push({ value: tag.name, label: `# ${tag.name}（历史值）` });
      }
    }
    return options;
  }, [tagsQuery.data, postQuery.data]);

  const save = useMutation({
    mutationFn: (payload: EditorPayload) => isEdit ? adminApi.updatePost(postId, payload) : adminApi.createPost(payload),
    onSuccess: async (post) => {
      message.success(isEdit ? '文章已保存' : '文章已创建');
      setDirty(false);
      queryClient.setQueryData(['admin', 'post', post.id], post);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'posts'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['public', 'posts'] }),
        queryClient.invalidateQueries({ queryKey: ['public', 'post'] }),
        queryClient.invalidateQueries({ queryKey: ['public', 'related'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] }),
        queryClient.invalidateQueries({ queryKey: ['public', 'categories'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'tags'] }),
        queryClient.invalidateQueries({ queryKey: ['public', 'tags'] }),
      ]);
      navigate('/admin/posts');
    },
    onError: (error) => message.error(getErrorMessage(error)),
  });
  const preview = useMutation({
    mutationFn: adminApi.preview,
    onSuccess: ({ html }) => { setPreviewHtml(html); setPreviewOpen(true); },
    onError: (error) => message.error(getErrorMessage(error)),
  });

  const submit = (values: PostFormValues) => {
    const categoryName = values.category_name?.trim() || '';
    const tagNames = (values.tag_names || []).map((tag) => tag.trim()).filter(Boolean);
    const category = categoriesQuery.data?.find((item) => item.name.toLowerCase() === categoryName.toLowerCase());
    const selectedTags = (tagsQuery.data || []).filter((item) => tagNames.some((name) => name.toLowerCase() === item.name.toLowerCase()));
    save.mutate({
      title: values.title,
      slug: values.slug || '',
      excerpt: values.excerpt || '',
      content_md: values.content_md,
      cover_image: values.cover_image || '',
      category_id: category?.id ?? null,
      tag_ids: selectedTags.map((item) => item.id),
      status: values.status,
      published_at: values.published_at?.toISOString() || null,
      category_name: categoryName,
      tag_names: tagNames,
      password: values.password?.trim() || undefined,
      clear_password: Boolean(values.clear_password),
      password_hint: values.password_hint?.trim() || '',
      author: values.author?.trim() || '',
      series: values.series?.trim() || '',
      series_order: typeof values.series_order === 'number' ? values.series_order : null,
      license_name: values.license_name?.trim() || '',
      license_url: values.license_url?.trim() || '',
      source_link: values.source_link?.trim() || '',
    });
  };
  const saveWithStatus = (status: PostStatus) => { form.setFieldValue('status', status); form.submit(); };
  const initialValues: PostFormValues | undefined = postQuery.data ? {
    title: postQuery.data.title,
    slug: postQuery.data.slug,
    excerpt: postQuery.data.excerpt || '',
    content_md: postQuery.data.content_md || '',
    cover_image: postQuery.data.cover_image || '',
    category_name: postQuery.data.category?.name || '',
    tag_names: postQuery.data.tags?.map((tag) => tag.name) || [],
    status: postQuery.data.status,
    published_at: postQuery.data.published_at ? dayjs(postQuery.data.published_at) : null,
    password: '',
    clear_password: false,
    password_hint: postQuery.data.password_hint || '',
    author: postQuery.data.author_text || '',
    series: postQuery.data.series || '',
    series_order: typeof postQuery.data.series_order === 'number' ? postQuery.data.series_order : null,
    license_name: postQuery.data.license_name || '',
    license_url: postQuery.data.license_url || '',
    source_link: postQuery.data.source_link || '',
  } : undefined;

  if (invalidId) return <Alert type="error" showIcon message="文章 ID 无效" description="请从文章管理列表重新进入编辑页。" action={<Link to="/admin/posts"><Button>返回列表</Button></Link>} />;
  if ((isEdit && postQuery.isLoading) || categoriesQuery.isLoading || tagsQuery.isLoading) {
    return <div className="editor-loading"><Spin size="large" /><span style={{ marginLeft: 12 }}>正在载入文章与可选分类标签…</span></div>;
  }
  if (isEdit && (postQuery.isError || !postQuery.data)) return <Alert type="error" showIcon message="文章加载失败" description={getErrorMessage(postQuery.error)} action={<Button onClick={() => postQuery.refetch()}>重试</Button>} />;
  if (categoriesQuery.isError || tagsQuery.isError) {
    return (
      <Alert
        type="error" showIcon message="分类或标签列表加载失败"
        description={getErrorMessage(categoriesQuery.error || tagsQuery.error)}
        action={<Button onClick={() => { categoriesQuery.refetch(); tagsQuery.refetch(); }}>重新加载</Button>}
      />
    );
  }

  return (
    <div className="admin-page post-editor-page">
      <div className="editor-topbar"><div><Link to="/admin/posts" className="editor-back"><ArrowLeftOutlined /> 返回文章管理</Link><h1>{isEdit ? '编辑文章' : '写新文章'}</h1></div><div><Button icon={<EyeOutlined />} loading={preview.isPending} onClick={() => { const content = form.getFieldValue('content_md') as string; if (!content?.trim()) { message.info('请先写一些内容再预览'); return; } preview.mutate(content); }}>预览</Button><Button type="primary" icon={<SaveOutlined />} loading={save.isPending} onClick={() => form.submit()}>保存文章</Button></div></div>
      <Form<PostFormValues> key={postId || 'new'} form={form} layout="vertical" requiredMark={false} initialValues={initialValues || { title: '', slug: '', excerpt: '', content_md: '', cover_image: '', category_name: '', tag_names: [], status: 'draft', published_at: null, password: '', clear_password: false, password_hint: '', author: '', series: '', series_order: null, license_name: '', license_url: '', source_link: '' }} onFinish={submit} onValuesChange={() => setDirty(true)} className="post-form">
        <div className="editor-main">
          <Card className="editor-writing-card">
            <Form.Item name="title" rules={[{ required: true, message: '请输入文章标题' }, { max: 120 }]}><Input className="editor-title-input" placeholder="输入一个清晰、准确的标题…" variant="borderless" /></Form.Item>
            <Form.Item name="slug" label="文章 URL（可选）" rules={[{ pattern: /^[a-z0-9][a-z0-9-]{0,119}$/, message: '使用小写字母、数字和连字符，以字母或数字开头（最多 120 字符）' }]}><Input prefix={<span className="admin-muted">/posts/</span>} placeholder="留空由后端自动生成，或输入 my-new-post" /></Form.Item>
            <Form.Item name="content_md" label="正文内容" rules={[{ required: true, message: '请填写文章正文' }, { validator: (_, value: string) => value?.trim() ? Promise.resolve() : Promise.reject(new Error('请填写文章正文')) }]}><VditorEditor /></Form.Item>
          </Card>
        </div>
        <aside className="editor-settings">
          <Card title="发布设置">
            <Form.Item name="status" label="文章状态" rules={[{ required: true }]}><Select<PostStatus> options={[{ value: 'draft', label: '草稿 — 仅后台可见' }, { value: 'published', label: '发布 — 公开可见' }]} /></Form.Item>
            <Form.Item name="published_at" label="发布时间" extra={scheduledAt ? <span className="publish-hint">将在 {scheduledAt.format('YYYY-MM-DD HH:mm')} 后自动公开，无需手动重建</span> : '留空则在保存时使用当前时间；未来时间会自动定时发布'}><DatePicker showTime className="w-full" placeholder="选择发布时间" /></Form.Item>
            <div className="editor-publish-actions"><Button block onClick={() => saveWithStatus('draft')}>存为草稿</Button><Button block type="primary" onClick={() => saveWithStatus('published')}>发布文章</Button></div>
          </Card>
          <Card title="内容组织">
            <Form.Item
              name="category_name"
              label="所属分类（可选）"
              extra={<span>仅可选择已有分类；需要新分类请前往 <Link to="/admin/categories">分类管理</Link> 创建。</span>}
            >
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder="从已有分类中选择（可留空）"
                options={categoryOptions}
                notFoundContent="暂无匹配分类，请到分类管理中新建"
              />
            </Form.Item>
            <Form.Item
              name="tag_names"
              label="文章标签"
              extra={<span>仅可从已有标签中多选，不能在此直接输入新标签；请前往 <Link to="/admin/tags">标签管理</Link> 维护标签。</span>}
            >
              <Select
                mode="multiple"
                showSearch
                optionFilterProp="label"
                maxTagCount="responsive"
                placeholder="从已有标签中选择"
                options={tagOptions}
                notFoundContent={tagOptions.length ? '没有匹配的标签' : '还没有标签，请先到标签管理中创建'}
              />
            </Form.Item>
            <Form.Item name="excerpt" label="文章摘要" rules={[{ max: 300 }]}><Input.TextArea rows={5} maxLength={300} showCount placeholder="用于文章列表和搜索结果，建议 80–120 字" /></Form.Item>
            <Form.Item name="cover_image" label="封面地址（可选）" extra="支持图片 URL、/uploads 站内地址，或输入 api 使用随机封面 API"><Input placeholder="留空时使用内置图形封面，或输入 api 随机封面" /></Form.Item>
          </Card>
          <Card title="文章密码保护">
            {isEdit && postQuery.data?.password_protected && (
              <div style={{ marginBottom: 12 }}><Tag color="green">当前已开启密码保护</Tag></div>
            )}
            {isEdit && postQuery.data?.password_protected && (
              <Form.Item name="clear_password" label="取消密码保护" valuePropName="checked" extra="开启后本次保存将清除文章密码">
                <Switch checkedChildren="清除密码" unCheckedChildren="保留密码" />
              </Form.Item>
            )}
            <Form.Item
              name="password" label={isEdit && postQuery.data?.password_protected ? '修改文章密码' : '设置文章密码'}
              extra={isEdit && postQuery.data?.password_protected ? '留空则保持原密码不变；输入新密码则覆盖。' : '设置后正文、版权、打赏与评论区需输入密码解锁'}
            >
              <Input.Password disabled={Boolean(watchClearPassword)} autoComplete="new-password" placeholder={isEdit && postQuery.data?.password_protected ? '留空保持原密码' : '输入访问密码（留空不加密）'} maxLength={200} />
            </Form.Item>
            <Form.Item name="password_hint" label="密码提示（可选）" extra="显示在访客密码输入框上方，请勿直接写出密码本身" rules={[{ max: 200 }]}>
              <Input placeholder="例如：我的生日（YYYYMMDD）" maxLength={200} />
            </Form.Item>
          </Card>
          <Card title="系列与署名（可选）">
            <Form.Item name="series" label="所属系列" extra="填写完全相同的系列名（区分大小写与空格）即归入同一系列">
              <AutoComplete
                allowClear
                placeholder="例如：Go 工程实践"
                options={(seriesQuery.data || []).map((g) => ({ value: g.name }))}
                filterOption={(input, option) => String(option?.value ?? '').toLowerCase().includes(input.toLowerCase())}
              />
            </Form.Item>
            <Form.Item name="series_order" label="系列内序号（0 为合法序号）" extra="按序号升序排列；留空排在已设置序号的文章之后">
              <InputNumber min={0} precision={0} style={{ width: '100%' }} placeholder="留空排在最后" />
            </Form.Item>
            <Form.Item name="author" label="文章作者" extra="留空时使用站点个人资料中的名称" rules={[{ max: 100 }]}>
              <Input maxLength={100} placeholder="留空使用默认作者" />
            </Form.Item>
            <Form.Item name="license_name" label="自定义许可证名称" rules={[{ max: 100 }]}>
              <Input placeholder="留空使用站点默认许可（如 CC BY-NC-SA 4.0）" maxLength={100} />
            </Form.Item>
            <Form.Item name="license_url" label="自定义许可证链接">
              <Input placeholder="https://creativecommons.org/licenses/by/4.0/" />
            </Form.Item>
            <Form.Item name="source_link" label="文章来源 / 原文链接">
              <Input placeholder="转载文章可填写原文链接（可选）" />
            </Form.Item>
          </Card>
          <div className="editor-tip"><strong>Markdown 小提示</strong><p>支持 GFM 表格、任务列表和代码块。顶部预览可随时检查排版。</p></div>
        </aside>
      </Form>
      <Modal title="文章预览" open={previewOpen} onCancel={() => setPreviewOpen(false)} footer={<Button type="primary" onClick={() => setPreviewOpen(false)}>完成</Button>} width={920} className="preview-modal" destroyOnHidden>
        <iframe title="经过安全隔离的文章 HTML 预览" sandbox="" className="preview-frame" srcDoc={`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>body{font:16px/1.8 system-ui,sans-serif;color:#262626;max-width:760px;margin:40px auto;padding:0 24px}pre{overflow:auto;background:#f5f5f5;padding:16px}code{font-family:monospace}img{max-width:100%}table{border-collapse:collapse}td,th{border:1px solid #ddd;padding:8px}</style></head><body>${previewHtml}</body></html>`} />
      </Modal>
    </div>
  );
}
