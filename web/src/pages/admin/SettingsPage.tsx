import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Card, Form, Segmented, Skeleton, Tabs } from 'antd';
import { SaveOutlined } from '@ant-design/icons';
import { useSearchParams } from 'react-router-dom';
import { adminApi } from '../../lib/admin';
import { getErrorMessage } from '../../lib/errors';
import { useDocumentTitle } from '../../app/hooks';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import type { SiteSettings } from '../../types';
import { basicGroupTabs } from '../../components/admin/settings/BasicGroupTabs';
import { featuresGroupTabs } from '../../components/admin/settings/FeaturesGroupTabs';
import { pagesGroupTabs } from '../../components/admin/settings/PagesGroupTabs';
import { extendedGroupTabs } from '../../components/admin/settings/ExtendedGroupTabs';

type GroupKey = 'basic' | 'features' | 'pages' | 'extended';

const groupLabels: Record<GroupKey, string> = {
  basic: '基础配置',
  features: '功能配置',
  pages: '页面配置',
  extended: '扩展功能',
};

// 旧版 ?tab= 链接别名映射，保证旧书签与重定向不断链。
const tabAliases: Record<string, string> = {
  comment: 'comments',
  wallpaper: 'layout',
  banner: 'layout',
  widgets: 'sidebar',
  guestbook: 'feed-seo',
  dynamic: 'page-dynamic',
  friends: 'page-friends',
  gallery: 'page-gallery',
  sponsor: 'page-sponsor',
  bangumi: 'page-integrations',
  vndb: 'page-integrations',
  mal: 'page-integrations',
  myanimelist: 'page-integrations',
  bilibili: 'page-integrations',
  booknav: 'page-booknav',
  projects: 'page-projects',
  sakura: 'effects',
  footer: 'footer-analytics',
  analytics: 'footer-analytics',
  mermaid: 'diagrams',
  plantuml: 'diagrams',
  live2d: 'pio',
  spine: 'pio',
};

export default function SettingsPage() {
  useDocumentTitle('站点设置');
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [form] = Form.useForm<SiteSettings>();
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false);
  useUnsavedChanges(dirty);

  const settingsQuery = useQuery({ queryKey: ['admin', 'settings'], queryFn: adminApi.settings });

  const groups = useMemo<Record<GroupKey, { key: string; label: string; node: React.ReactNode }[]>>(() => ({
    basic: basicGroupTabs(form),
    features: featuresGroupTabs(),
    pages: pagesGroupTabs(),
    extended: extendedGroupTabs(),
  }), [form]);

  const allTabKeys = useMemo(
    () => new Set(Object.values(groups).flat().map((t) => t.key)),
    [groups],
  );

  const requestedRaw = searchParams.get('tab') || '';
  const mappedKey = tabAliases[requestedRaw] || requestedRaw;
  const activeTab = allTabKeys.has(mappedKey) ? mappedKey : 'site';
  const activeGroup: GroupKey = (Object.keys(groups) as GroupKey[]).find((g) => groups[g].some((t) => t.key === activeTab)) || 'basic';
  const currentTabs = groups[activeGroup];

  useEffect(() => {
    if (settingsQuery.data && !dirtyRef.current) {
      form.setFieldsValue(settingsQuery.data);
    }
  }, [settingsQuery.data, form]);

  const markDirty = () => {
    dirtyRef.current = true;
    setDirty(true);
  };

  const save = useMutation({
    mutationFn: adminApi.updateSettings,
    onSuccess: async (data) => {
      dirtyRef.current = false;
      setDirty(false);
      form.setFieldsValue(data);
      queryClient.setQueryData(['admin', 'settings'], data);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['public'] }),
        queryClient.refetchQueries({ queryKey: ['public', 'configs'] }),
      ]);
      message.success('站点设置已保存，公开站点已按新配置立即刷新');
    },
    onError: (error) => {
      const msg = getErrorMessage(error, '站点设置保存失败');
      message.error({ content: msg, duration: 6 });
    },
  });

  const handleSubmit = (submitted: SiteSettings) => {
    // 合并完整表单 store 与初始服务端快照，确保未打开过的分组里的字段也不会丢失或被重置。
    const storeValues = form.getFieldsValue(true) as SiteSettings;
    const base = settingsQuery.data as SiteSettings;
    const merged: SiteSettings = {
      ...base,
      ...storeValues,
      ...submitted,
      theme: { ...base.theme, ...storeValues.theme, ...(submitted.theme || {}) },
      comments: { ...base.comments, ...storeValues.comments, ...(submitted.comments || {}) },
      page_modules: {
        ...base.page_modules,
        ...storeValues.page_modules,
        ...(submitted.page_modules || {}),
      },
    };
    save.mutate(merged);
  };

  const switchGroup = (nextGroup: string) => {
    const g = nextGroup as GroupKey;
    const first = groups[g][0];
    if (first) setSearchParams({ tab: first.key }, { replace: true });
  };

  return (
    <div className="admin-page settings-page">
      <div className="admin-page-heading">
        <div>
          <p>FIREFLY CONFIGURATION CENTER</p>
          <h1>站点设置</h1>
          <span>按 Firefly 官方文档四大配置分组集中管理前端展示与功能启停，一次保存立即生效。</span>
        </div>
      </div>

      {settingsQuery.isLoading ? (
        <Card className="settings-card"><Skeleton active paragraph={{ rows: 10 }} /></Card>
      ) : settingsQuery.isError || !settingsQuery.data ? (
        <Alert type="error" showIcon message="站点设置加载失败" description={getErrorMessage(settingsQuery.error)} action={<Button onClick={() => settingsQuery.refetch()}>重试</Button>} />
      ) : (
        <>
          <div className="settings-group-bar" style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <Segmented
              size="large"
              value={activeGroup}
              onChange={switchGroup}
              options={(Object.keys(groupLabels) as GroupKey[]).map((k) => ({ value: k, label: groupLabels[k] }))}
            />
            <span className="admin-muted" style={{ fontSize: 12 }}>对应 Firefly 文档的「基础配置」「功能配置」「页面配置」「扩展功能」四个章节</span>
          </div>

          <Card className="settings-card">
            <Form<SiteSettings>
              form={form}
              layout="vertical"
              requiredMark={false}
              initialValues={settingsQuery.data}
              onValuesChange={markDirty}
              onFinish={handleSubmit}
            >
              <Tabs
                activeKey={activeTab}
                onChange={(key) => setSearchParams({ tab: key }, { replace: true })}
                items={currentTabs.map((t) => ({ key: t.key, label: t.label, children: t.node, forceRender: true }))}
              />
            </Form>
          </Card>

          <div className="settings-sticky-footer" style={{
            position: 'sticky', bottom: 0, zIndex: 20, background: 'var(--admin-card-bg, #fff)',
            border: '1px solid #e6eae4', borderRadius: 10, padding: '12px 20px', marginTop: 16,
            display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap',
            boxShadow: '0 -2px 12px rgba(30,40,30,0.06)',
          }}>
            <span>{dirty ? '有未保存的修改（跨标签页、跨分组的修改均已暂存于表单），点击右侧一次性保存全部设置。' : '当前配置已保存；公开页面会在保存后立即按配置刷新。'}</span>
            <Button type="primary" icon={<SaveOutlined />} loading={save.isPending} onClick={() => form.submit()}>
              保存全部设置
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
