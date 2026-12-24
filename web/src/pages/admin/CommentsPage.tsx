import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Card, Form, Input, Select, Switch, Tag } from 'antd';
import { SaveOutlined } from '@ant-design/icons';

import { adminApi } from '../../api/admin';
import { getErrorMessage } from '../../api/client';
import { useDocumentTitle } from '../../app/hooks';

type Provider = 'none' | 'waline' | 'twikoo' | 'giscus' | 'disqus';

interface CommentFormValues {
  enabled: boolean;
  provider: Provider;
  waline: { serverURL: string };
  twikoo: { envId: string };
  giscus: {
    repo: string;
    repoId: string;
    category: string;
    categoryId: string;
    mapping: string;
    lang: string;
  };
  disqus: { shortname: string };
}

const providerOptions: { value: Provider; label: string }[] = [
  { value: 'none', label: '不启用评论' },
  { value: 'waline', label: 'Waline（自托管 / 云服务）' },
  { value: 'twikoo', label: 'Twikoo' },
  { value: 'giscus', label: 'Giscus（GitHub Discussions）' },
  { value: 'disqus', label: 'Disqus' },
];

const fallbackValues: CommentFormValues = {
  enabled: false,
  provider: 'none',
  waline: { serverURL: '' },
  twikoo: { envId: '' },
  giscus: { repo: '', repoId: '', category: '', categoryId: '', mapping: 'pathname', lang: 'zh-CN' },
  disqus: { shortname: '' },
};

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function toFormValues(raw: Record<string, unknown>): CommentFormValues {
  const provider = (typeof raw.provider === 'string' ? raw.provider : 'none') as Provider;
  const waline = asObject(raw.waline);
  const twikoo = asObject(raw.twikoo);
  const giscus = asObject(raw.giscus);
  const disqus = asObject(raw.disqus);
  return {
    enabled: raw.enabled === true,
    provider: providerOptions.some((item) => item.value === provider) ? provider : 'none',
    waline: { serverURL: typeof waline.serverURL === 'string' ? waline.serverURL : '' },
    twikoo: { envId: typeof twikoo.envId === 'string' ? twikoo.envId : '' },
    giscus: {
      repo: typeof giscus.repo === 'string' ? giscus.repo : '',
      repoId: typeof giscus.repoId === 'string' ? giscus.repoId : '',
      category: typeof giscus.category === 'string' ? giscus.category : '',
      categoryId: typeof giscus.categoryId === 'string' ? giscus.categoryId : '',
      mapping: typeof giscus.mapping === 'string' ? giscus.mapping : 'pathname',
      lang: typeof giscus.lang === 'string' ? giscus.lang : 'zh-CN',
    },
    disqus: { shortname: typeof disqus.shortname === 'string' ? disqus.shortname : '' },
  };
}

export default function CommentsPage() {
  useDocumentTitle('评论设置');
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<CommentFormValues>();
  const provider = Form.useWatch('provider', form) ?? 'none';
  const enabled = Form.useWatch('enabled', form) ?? false;

  const configQuery = useQuery({
    queryKey: ['admin', 'comments-config'],
    queryFn: () => adminApi.commentsConfig(),
  });

  useEffect(() => {
    if (configQuery.data) {
      form.setFieldsValue(toFormValues(configQuery.data));
    }
  }, [configQuery.data, form]);

  const save = useMutation({
    mutationFn: (values: CommentFormValues) => {
      const patch: Record<string, unknown> = {
        enabled: values.enabled,
        provider: values.provider,
      };
      if (values.provider !== 'none') {
        patch[values.provider] = values[values.provider] ?? {};
      }
      return adminApi.updateCommentsConfig(patch);
    },
    onSuccess: async () => {
      message.success('评论配置已保存');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin', 'comments-config'] }),
        queryClient.invalidateQueries({ queryKey: ['public', 'settings'] }),
      ]);
    },
    onError: (error) => message.error(getErrorMessage(error)),
  });

  return (
    <div className="admin-page">
      <div className="admin-page-heading">
        <div>
          <p>COMMENTS</p>
          <h1>评论设置</h1>
          <span>评论数据由第三方服务承载，后端只保存提供方配置与页面级开关。</span>
        </div>
        <Tag color={enabled && provider !== 'none' ? 'green' : 'default'}>
          {enabled && provider !== 'none' ? '已启用' : '未启用'}
        </Tag>
      </div>

      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="评论不在本站存储"
        description="选择提供方并填写其凭据后，文章页会按配置初始化对应 SDK。切换提供方不会迁移已有评论数据。"
      />

      <Card className="admin-table-card">
        <Form<CommentFormValues>
          form={form}
          layout="vertical"
          requiredMark={false}
          initialValues={fallbackValues}
          onFinish={(values) => save.mutate(values)}
          style={{ maxWidth: 720 }}
        >
          <Form.Item name="enabled" label="启用评论" valuePropName="checked">
            <Switch checkedChildren="启用" unCheckedChildren="关闭" />
          </Form.Item>

          <Form.Item name="provider" label="评论提供方">
            <Select options={providerOptions} />
          </Form.Item>

          {provider === 'waline' && (
            <Form.Item
              name={['waline', 'serverURL']}
              label="Waline 服务地址"
              rules={[{ required: true, message: '请输入 Waline 服务地址' }]}
              extra="例如 https://waline.example.com"
            >
              <Input placeholder="https://waline.example.com" />
            </Form.Item>
          )}

          {provider === 'twikoo' && (
            <Form.Item
              name={['twikoo', 'envId']}
              label="Twikoo 环境地址或 envId"
              rules={[{ required: true, message: '请输入 Twikoo 环境地址' }]}
              extra="例如 https://twikoo.example.com"
            >
              <Input placeholder="https://twikoo.example.com" />
            </Form.Item>
          )}

          {provider === 'giscus' && (
            <>
              <Form.Item name={['giscus', 'repo']} label="仓库" rules={[{ required: true, message: '请输入仓库，例如 owner/repo' }]}>
                <Input placeholder="owner/repo" />
              </Form.Item>
              <Form.Item name={['giscus', 'repoId']} label="仓库 ID" rules={[{ required: true, message: '请输入 data-repo-id' }]}>
                <Input placeholder="R_kgDO..." />
              </Form.Item>
              <Form.Item name={['giscus', 'category']} label="Discussion 分类" rules={[{ required: true, message: '请输入分类名' }]}>
                <Input placeholder="General" />
              </Form.Item>
              <Form.Item name={['giscus', 'categoryId']} label="分类 ID" rules={[{ required: true, message: '请输入 data-category-id' }]}>
                <Input placeholder="DIC_kwDO..." />
              </Form.Item>
              <Form.Item name={['giscus', 'mapping']} label="页面映射">
                <Select options={[
                  { value: 'pathname', label: 'pathname' },
                  { value: 'url', label: 'url' },
                  { value: 'title', label: 'title' },
                  { value: 'og:title', label: 'og:title' },
                ]} />
              </Form.Item>
              <Form.Item name={['giscus', 'lang']} label="语言">
                <Input placeholder="zh-CN" />
              </Form.Item>
            </>
          )}

          {provider === 'disqus' && (
            <Form.Item
              name={['disqus', 'shortname']}
              label="Disqus shortname"
              rules={[{ required: true, message: '请输入 Disqus shortname' }]}
            >
              <Input placeholder="your-shortname" />
            </Form.Item>
          )}

          <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={save.isPending}>
            保存评论配置
          </Button>
        </Form>
      </Card>
    </div>
  );
}
