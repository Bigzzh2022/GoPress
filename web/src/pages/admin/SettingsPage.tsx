import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  App,
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Select,
  Skeleton,
  Switch,
  Tabs,
} from 'antd';
import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  DeleteOutlined,
  GlobalOutlined,
  MailOutlined,
  PlusOutlined,
  SaveOutlined,
} from '@ant-design/icons';
import { adminApi } from '../../api/admin';
import { getErrorMessage } from '../../api/client';
import { useDocumentTitle } from '../../app/hooks';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import type { SiteSettings, ThemeWidgetType } from '../../types';

const iconOptions = [
  { value: 'home', label: '首页' },
  { value: 'article', label: '文章' },
  { value: 'archive', label: '归档' },
  { value: 'folder', label: '分类' },
  { value: 'tag', label: '标签' },
  { value: 'info', label: '信息' },
  { value: 'link', label: '链接' },
  { value: 'github', label: 'GitHub' },
  { value: 'mail', label: '邮件' },
  { value: 'rss', label: 'RSS' },
  { value: 'atom', label: 'Atom' },
  { value: 'search', label: '搜索' },
];

const widgetOptions: { value: ThemeWidgetType; label: string }[] = [
  { value: 'profile', label: '个人资料' },
  { value: 'announcement', label: '公告' },
  { value: 'categories', label: '分类' },
  { value: 'tags', label: '标签' },
  { value: 'stats', label: '站点统计' },
  { value: 'site_info', label: '站点信息' },
];

function WidgetList({ name, label }: { name: (string | number)[]; label: string }) {
  return (
    <Card size="small" title={label} className="settings-subcard">
      <Form.List name={name}>
        {(fields, { add, remove, move }) => (
          <>
            {fields.map((field) => (
              <div className="settings-repeat-row" key={field.key}>
                <Form.Item name={[field.name, 'type']} rules={[{ required: true, message: '请选择组件' }]}>
                  <Select options={widgetOptions} style={{ width: 150 }} />
                </Form.Item>
                <Form.Item name={[field.name, 'enable']} valuePropName="checked">
                  <Switch checkedChildren="启用" unCheckedChildren="停用" />
                </Form.Item>
                <Form.Item name={[field.name, 'hide_on_post_page']} valuePropName="checked">
                  <Switch checkedChildren="文章页隐藏" unCheckedChildren="文章页显示" />
                </Form.Item>
                <Form.Item name={[field.name, 'collapse_threshold']} label="折叠阈值">
                  <InputNumber min={0} max={100} />
                </Form.Item>
                <Button type="text" icon={<ArrowUpOutlined />} disabled={field.name === 0} onClick={() => move(field.name, field.name - 1)} aria-label="上移" />
                <Button type="text" icon={<ArrowDownOutlined />} disabled={field.name === fields.length - 1} onClick={() => move(field.name, field.name + 1)} aria-label="下移" />
                <Button type="text" danger icon={<DeleteOutlined />} onClick={() => remove(field.name)} aria-label="删除组件" />
              </div>
            ))}
            <Button type="dashed" icon={<PlusOutlined />} onClick={() => add({ type: 'categories', enable: true, collapse_threshold: 0, hide_on_post_page: false })}>
              添加组件
            </Button>
          </>
        )}
      </Form.List>
    </Card>
  );
}

function toText(value?: string[]) {
  return (value || []).join('\n');
}

function fromText(value?: string) {
  return (value || '').split('\n');
}

export default function SettingsPage() {
  useDocumentTitle('站点设置');
  const { message } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<SiteSettings>();
  const [dirty, setDirty] = useState(false);
  useUnsavedChanges(dirty);
  const settingsQuery = useQuery({ queryKey: ['admin', 'settings'], queryFn: adminApi.settings });

  useEffect(() => {
    if (settingsQuery.data) form.setFieldsValue(settingsQuery.data);
  }, [settingsQuery.data, form]);

  const save = useMutation({
    mutationFn: adminApi.updateSettings,
    onSuccess: async (data) => {
      form.setFieldsValue(data);
      setDirty(false);
      queryClient.setQueryData(['admin', 'settings'], data);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['public', 'settings'] }),
        queryClient.invalidateQueries({ queryKey: ['public', 'profile'] }),
      ]);
      message.success('站点设置已保存');
    },
    onError: (error) => message.error(getErrorMessage(error)),
  });

  const siteTab = (
    <>
      <p className="settings-note">这些内容会显示在公开站点的导航、页脚、浏览器标题与 SEO 描述中。</p>
      <div className="settings-grid">
        <Form.Item name="site_name" label="站点名称" rules={[{ required: true, message: '请输入站点名称' }, { max: 50 }]}>
          <Input prefix={<GlobalOutlined />} placeholder="例如：GoPress" />
        </Form.Item>
        <Form.Item name="site_tagline" label="站点副标题" rules={[{ max: 60 }]}>
          <Input placeholder="例如：CODE & CURIOSITY" />
        </Form.Item>
      </div>
      <Form.Item name="site_description" label="站点简介" extra="用于首页横幅文案兜底与 meta description，可用换行分隔句子" rules={[{ max: 300 }]}>
        <Input.TextArea rows={3} maxLength={300} showCount placeholder="用一两句话介绍这个博客关注什么" />
      </Form.Item>
      <div className="settings-grid">
        <Form.Item name="footer_text" label="页脚标语" rules={[{ max: 100 }]}>
          <Input placeholder="例如：BUILT WITH GO · DESIGNED FOR READING" />
        </Form.Item>
        <Form.Item name="contact_email" label="联系邮箱" rules={[{ type: 'email', message: '邮箱格式不正确' }, { max: 191 }]}>
          <Input prefix={<MailOutlined />} placeholder="hello@example.com" />
        </Form.Item>
      </div>
    </>
  );

  const appearanceTab = (
    <>
      <div className="settings-grid">
        <Form.Item name={['theme', 'theme_hue']} label="主题色相（0-360）" extra="Firefly 使用 OKLCH 色相，165 为默认青绿">
          <InputNumber min={0} max={360} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name={['theme', 'default_mode']} label="默认亮暗模式">
          <Select options={[
            { value: 'system', label: '跟随系统' },
            { value: 'light', label: '亮色' },
            { value: 'dark', label: '暗色' },
          ]} />
        </Form.Item>
        <Form.Item name={['theme', 'site_start_date']} label="站点运行起始日">
          <Input placeholder="2025-01-01" maxLength={10} />
        </Form.Item>
      </div>
      <div className="settings-grid">
        <Form.Item name={['theme', 'navbar_title']} label="导航栏标题" extra="留空时使用站点名称">
          <Input maxLength={50} placeholder="留空使用站点名称" />
        </Form.Item>
        <Form.Item name={['theme', 'navbar_logo']} label="导航栏 Logo 地址">
          <Input placeholder="/firefly/logo-light.png" />
        </Form.Item>
        <Form.Item name={['theme', 'favicon']} label="站点图标地址">
          <Input placeholder="/favicon.svg" />
        </Form.Item>
      </div>
      <div className="settings-grid">
        <Form.Item name={['theme', 'copyright_name']} label="页脚版权归属" extra="留空时使用作者名称">
          <Input maxLength={50} placeholder="留空使用作者名称" />
        </Form.Item>
        <Form.Item name={['theme', 'powered_by']} label="页脚技术署名">
          <Input maxLength={100} placeholder="Powered by GoPress & Firefly" />
        </Form.Item>
      </div>

      <Card size="small" title="顶部导航菜单" className="settings-subcard">
        <Form.List name={['theme', 'nav_links']}>
          {(fields, { add, remove }) => (
            <>
              {fields.map((field) => (
                <Card size="small" key={field.key} className="settings-repeat-card">
                  <div className="settings-grid">
                    <Form.Item name={[field.name, 'name']} label="名称" rules={[{ required: true, message: '请输入名称' }]}>
                      <Input maxLength={50} />
                    </Form.Item>
                    <Form.Item name={[field.name, 'url']} label="地址" rules={[{ required: true, message: '请输入地址' }]}>
                      <Input placeholder="/ 或 https://" />
                    </Form.Item>
                    <Form.Item name={[field.name, 'icon']} label="图标">
                      <Select options={iconOptions} />
                    </Form.Item>
                    <Form.Item name={[field.name, 'external']} label="新窗口打开" valuePropName="checked">
                      <Switch />
                    </Form.Item>
                  </div>
                  <Form.List name={[field.name, 'children']}>
                    {(children, childActions) => (
                      <>
                        {children.map((child) => (
                          <div className="settings-repeat-row" key={child.key}>
                            <Form.Item name={[child.name, 'name']} rules={[{ required: true, message: '请输入名称' }]}>
                              <Input placeholder="子菜单名称" maxLength={50} />
                            </Form.Item>
                            <Form.Item name={[child.name, 'url']} rules={[{ required: true, message: '请输入地址' }]}>
                              <Input placeholder="子菜单地址" />
                            </Form.Item>
                            <Form.Item name={[child.name, 'icon']}>
                              <Select options={iconOptions} style={{ width: 130 }} />
                            </Form.Item>
                            <Form.Item name={[child.name, 'external']} valuePropName="checked">
                              <Switch checkedChildren="外链" unCheckedChildren="站内" />
                            </Form.Item>
                            <Button type="text" danger icon={<DeleteOutlined />} onClick={() => childActions.remove(child.name)} aria-label="删除子菜单" />
                          </div>
                        ))}
                        <Button type="dashed" size="small" icon={<PlusOutlined />} onClick={() => childActions.add({ name: '新子项', url: '/', icon: 'link', external: false })}>
                          添加子菜单
                        </Button>
                      </>
                    )}
                  </Form.List>
                  <Button type="text" danger icon={<DeleteOutlined />} onClick={() => remove(field.name)}>删除这个菜单</Button>
                </Card>
              ))}
              <Button type="dashed" icon={<PlusOutlined />} onClick={() => add({ name: '新菜单', url: '/', icon: 'link', external: false, children: [] })}>
                添加菜单
              </Button>
            </>
          )}
        </Form.List>
      </Card>

      <Card size="small" title="社交链接（个人资料与横幅共用）" className="settings-subcard">
        <Form.List name={['theme', 'social_links']}>
          {(fields, { add, remove }) => (
            <>
              {fields.map((field) => (
                <div className="settings-repeat-row" key={field.key}>
                  <Form.Item name={[field.name, 'name']} rules={[{ required: true, message: '请输入名称' }]}>
                    <Input placeholder="名称" maxLength={50} />
                  </Form.Item>
                  <Form.Item name={[field.name, 'icon']}>
                    <Select options={iconOptions} style={{ width: 130 }} />
                  </Form.Item>
                  <Form.Item name={[field.name, 'url']} rules={[{ required: true, message: '请输入地址' }]}>
                    <Input placeholder="https:// 或 mailto:" />
                  </Form.Item>
                  <Form.Item name={[field.name, 'show_name']} valuePropName="checked">
                    <Switch checkedChildren="显示文字" unCheckedChildren="仅图标" />
                  </Form.Item>
                  <Button type="text" danger icon={<DeleteOutlined />} onClick={() => remove(field.name)} aria-label="删除链接" />
                </div>
              ))}
              <Button type="dashed" icon={<PlusOutlined />} onClick={() => add({ name: 'GitHub', icon: 'github', url: 'https://github.com/', show_name: false })}>
                添加链接
              </Button>
            </>
          )}
        </Form.List>
      </Card>
    </>
  );

  const bannerTab = (
    <>
      <div className="settings-grid">
        <Form.Item name={['theme', 'banner', 'enable']} label="启用首页横幅" valuePropName="checked">
          <Switch />
        </Form.Item>
        <Form.Item name={['theme', 'banner', 'mode']} label="横幅模式">
          <Select options={[
            { value: 'banner', label: '普通横幅' },
            { value: 'fullscreen', label: '全屏' },
            { value: 'none', label: '关闭' },
          ]} />
        </Form.Item>
        <Form.Item name={['theme', 'banner', 'transition']} label="切换效果">
          <Select options={[
            { value: 'zoom', label: '缩放' },
            { value: 'fade', label: '淡入淡出' },
          ]} />
        </Form.Item>
        <Form.Item name={['theme', 'banner', 'interval']} label="轮播间隔（毫秒）">
          <InputNumber min={1000} max={60000} step={500} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name={['theme', 'banner', 'dim_opacity']} label="暗化透明度（0-1）">
          <InputNumber min={0} max={1} step={0.05} style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name={['theme', 'banner', 'typewriter']} label="打字机副标题" valuePropName="checked">
          <Switch />
        </Form.Item>
      </div>
      <Form.Item name={['theme', 'banner', 'title']} label="主标题" extra="留空时使用站点副标题">
        <Input maxLength={100} placeholder="Lovely firefly!" />
      </Form.Item>
      <Form.Item
        name={['theme', 'banner', 'subtitles']}
        label="打字机副标题（每行一句）"
        getValueProps={(value?: string[]) => ({ value: toText(value) })}
        normalize={(value?: string) => fromText(value)}
      >
        <Input.TextArea rows={3} placeholder="每行一句，轮播显示" />
      </Form.Item>
      <Form.Item
        name={['theme', 'banner', 'desktop']}
        label="桌面壁纸地址（每行一张）"
        getValueProps={(value?: string[]) => ({ value: toText(value) })}
        normalize={(value?: string) => fromText(value)}
      >
        <Input.TextArea rows={4} placeholder="/firefly/wallpaper/d1.avif" />
      </Form.Item>
      <Form.Item
        name={['theme', 'banner', 'mobile']}
        label="移动壁纸地址（每行一张）"
        getValueProps={(value?: string[]) => ({ value: toText(value) })}
        normalize={(value?: string) => fromText(value)}
      >
        <Input.TextArea rows={4} placeholder="/firefly/mobile/m1.avif" />
      </Form.Item>
    </>
  );

  const layoutTab = (
    <>
      <Card size="small" title="文章列表" className="settings-subcard">
        <div className="settings-grid">
          <Form.Item name={['theme', 'posts_per_page']} label="每页文章数">
            <InputNumber min={1} max={50} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name={['theme', 'post_list', 'mode']} label="列表布局">
            <Select options={[
              { value: 'list', label: '列表' },
              { value: 'grid', label: '网格' },
            ]} />
          </Form.Item>
          <Form.Item name={['theme', 'post_list', 'description_lines']} label="摘要行数">
            <InputNumber min={1} max={10} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name={['theme', 'post_list', 'tag_count']} label="展示标签数">
            <InputNumber min={0} max={10} style={{ width: '100%' }} />
          </Form.Item>
        </div>
        <div className="settings-switches">
          <Form.Item name={['theme', 'post_list', 'show_cover']} label="显示封面" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name={['theme', 'post_list', 'show_published']} label="显示日期" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name={['theme', 'post_list', 'show_category']} label="显示分类" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name={['theme', 'post_list', 'show_tags']} label="显示标签" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name={['theme', 'post_list', 'show_stats']} label="显示字数统计" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name={['theme', 'post_list', 'show_words']} label="显示字数" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name={['theme', 'post_list', 'show_reading_time']} label="显示阅读时长" valuePropName="checked"><Switch /></Form.Item>
        </div>
      </Card>

      <Card size="small" title="页面与文章功能" className="settings-subcard">
        <div className="settings-switches">
          <Form.Item name={['theme', 'category_bar']} label="首页分类栏" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name={['theme', 'fold_article']} label="归档自动折叠" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name={['theme', 'post_navigation']} label="上一篇/下一篇" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name={['theme', 'related_posts']} label="相关文章" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name={['theme', 'share']} label="分享按钮" valuePropName="checked"><Switch /></Form.Item>
        </div>
      </Card>

      <Card size="small" title="侧边栏" className="settings-subcard">
        <div className="settings-grid">
          <Form.Item name={['theme', 'sidebar_enabled']} label="启用侧边栏" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name={['theme', 'sidebar_position']} label="侧边栏位置">
            <Select options={[
              { value: 'both', label: '左右双栏' },
              { value: 'left', label: '仅左侧' },
              { value: 'right', label: '仅右侧' },
            ]} />
          </Form.Item>
          <Form.Item name={['theme', 'hide_sidebar_on_post_page']} label="文章页隐藏侧边栏" valuePropName="checked"><Switch /></Form.Item>
        </div>
        <WidgetList name={['theme', 'sidebar', 'left']} label="左侧组件（按顺序）" />
        <WidgetList name={['theme', 'sidebar', 'right']} label="右侧组件（按顺序）" />
        <WidgetList name={['theme', 'sidebar', 'mobile']} label="移动端底部组件（按顺序）" />
      </Card>
    </>
  );

  const contentTab = (
    <>
      <Card size="small" title="公告栏" className="settings-subcard">
        <div className="settings-grid">
          <Form.Item name={['theme', 'announcement', 'enable']} label="启用公告" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name={['theme', 'announcement', 'closable']} label="允许访客关闭" valuePropName="checked"><Switch /></Form.Item>
        </div>
        <Form.Item name={['theme', 'announcement', 'title']} label="公告标题（可选）"><Input maxLength={100} /></Form.Item>
        <Form.Item name={['theme', 'announcement', 'content']} label="公告正文">
          <Input.TextArea rows={3} maxLength={2000} showCount />
        </Form.Item>
        <div className="settings-grid">
          <Form.Item name={['theme', 'announcement', 'link_enabled']} label="显示按钮" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name={['theme', 'announcement', 'link_text']} label="按钮文字"><Input maxLength={50} /></Form.Item>
          <Form.Item name={['theme', 'announcement', 'link_url']} label="按钮地址"><Input placeholder="/about" /></Form.Item>
          <Form.Item name={['theme', 'announcement', 'external']} label="新窗口打开" valuePropName="checked"><Switch /></Form.Item>
        </div>
      </Card>

      <Card size="small" title="评论" className="settings-subcard">
        <div className="settings-switches">
          <Form.Item name={['theme', 'comments_enabled']} label="启用评论" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name={['theme', 'comments_review']} label="评论需要审核" valuePropName="checked"><Switch /></Form.Item>
        </div>
        <p className="settings-note">关闭后文章页不再展示评论区，后端也会拒绝新的评论提交。</p>
      </Card>

      <Card size="small" title="关于页正文（Markdown）" className="settings-subcard">
        <Form.Item name={['theme', 'about_content']} extra="支持 Markdown、代码块与 LaTeX 公式">
          <Input.TextArea rows={14} maxLength={20000} showCount />
        </Form.Item>
      </Card>
    </>
  );

  return (
    <div className="admin-page settings-page">
      <div className="admin-page-heading"><div><p>PUBLIC SITE IDENTITY</p><h1>站点设置</h1><span>公告、导航、横幅、侧边栏、主题色与评论都由这里驱动，保存后立即生效。</span></div></div>
      {settingsQuery.isLoading ? <Card className="settings-card"><Skeleton active paragraph={{ rows: 10 }} /></Card> : (
        <Card className="settings-card">
          <Form<SiteSettings> form={form} layout="vertical" requiredMark={false} onValuesChange={() => setDirty(true)} onFinish={(values) => save.mutate(values)}>
            <Tabs
              items={[
                { key: 'site', label: '站点信息', children: siteTab, forceRender: true },
                { key: 'appearance', label: '外观与导航', children: appearanceTab, forceRender: true },
                { key: 'banner', label: '首页横幅', children: bannerTab, forceRender: true },
                { key: 'layout', label: '布局与功能', children: layoutTab, forceRender: true },
                { key: 'content', label: '公告与内容', children: contentTab, forceRender: true },
              ]}
            />
            <div className="settings-actions">
              <span>{dirty ? '有未保存的修改，请点击保存使其生效。' : '站点名称会同步更新导航栏与浏览器标题；所有配置都会写入公开接口。'}</span>
              <Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={save.isPending}>保存设置</Button>
            </div>
          </Form>
        </Card>
      )}
    </div>
  );
}
