import type { ReactNode } from 'react';
import {
  AutoComplete, Button, Card, Form, Input, InputNumber, Select, Switch,
} from 'antd';
import type { FormInstance } from 'antd';
import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import type { ThemeWidgetType } from '../../../types';
import { createDefaultWidget, defaultSpecificConfig } from '../../../lib/module-mappers';

export const iconOptions = [
  { value: 'home', label: 'home（首页）' },
  { value: 'article', label: 'article（文章）' },
  { value: 'archive', label: 'archive（归档）' },
  { value: 'folder', label: 'folder（分类）' },
  { value: 'tag', label: 'tag（标签）' },
  { value: 'info', label: 'info（信息）' },
  { value: 'link', label: 'link（链接）' },
  { value: 'github', label: 'github' },
  { value: 'mail', label: 'mail（邮件）' },
  { value: 'rss', label: 'rss' },
  { value: 'atom', label: 'atom' },
  { value: 'search', label: 'search（搜索）' },
  { value: 'heart', label: 'heart（心形/打赏）' },
  { value: 'image', label: 'image（相册）' },
  { value: 'tv', label: 'tv（番剧）' },
  { value: 'gamepad', label: 'gamepad（游戏/VNDB）' },
  { value: 'bookmark', label: 'bookmark（书签）' },
  { value: 'code', label: 'code（项目/代码）' },
  { value: 'music', label: 'music（音乐）' },
  { value: 'message', label: 'message（留言）' },
  { value: 'layers', label: 'layers（系列）' },
  { value: 'book', label: 'book（书籍）' },
  { value: 'sparkles', label: 'sparkles（特效）' },
  { value: 'fa7-brands:github', label: 'fa7-brands:github（Iconify）' },
  { value: 'fa7-solid:envelope', label: 'fa7-solid:envelope（Iconify）' },
  { value: 'fa7-solid:rss', label: 'fa7-solid:rss（Iconify）' },
  { value: 'material-symbols:code-rounded', label: 'material-symbols:code-rounded' },
];

export function IconAutoComplete({ placeholder }: { placeholder?: string }) {
  return (
    <AutoComplete
      options={iconOptions}
      placeholder={placeholder || '选择或输入图标名（支持 Iconify）'}
      filterOption={(input, option) => String(option?.value ?? '').toLowerCase().includes(input.toLowerCase())}
    />
  );
}

export const widgetOptions: { value: ThemeWidgetType; label: string }[] = [
  { value: 'profile', label: '个人资料 profile' },
  { value: 'announcement', label: '公告 announcement' },
  { value: 'categories', label: '分类 categories' },
  { value: 'tags', label: '标签 tags' },
  { value: 'stats', label: '站点统计 stats' },
  { value: 'site_info', label: '站点信息 siteInfo' },
  { value: 'music', label: '音乐播放器 music' },
  { value: 'calendar', label: '文章日历 calendar' },
  { value: 'sidebar_toc', label: '文章目录 sidebarToc' },
  { value: 'advertisement', label: '广告栏 advertisement' },
  { value: 'dynamic', label: '最新动态 dynamic' },
];

export const pageKeyOptions = [
  'search', 'archive', 'categories', 'tags', 'about', 'toc', 'friends', 'sponsor', 'guestbook',
  'bangumi', 'vndb', 'gallery', 'bilibili', 'dynamic', 'booknav', 'mal', 'projects', 'series',
].map((k) => ({ value: k, label: k }));

export const linkRule = {
  validator: (_: unknown, value: string) => {
    const v = (value || '').trim();
    if (!v || /^(https?:\/\/|mailto:|\/|#|\.\/)/i.test(v)) return Promise.resolve();
    return Promise.reject(new Error('请使用 / 站内路径、# 分组、http(s):// 或 mailto: 地址'));
  },
};

export const httpUrlRule = {
  validator: (_: unknown, value: string) => {
    const v = (value || '').trim();
    if (!v || /^https?:\/\/[^\s]+$/i.test(v)) return Promise.resolve();
    return Promise.reject(new Error('请填写 http:// 或 https:// 开头的完整地址'));
  },
};

export const imageRule = {
  validator: (_: unknown, value: string) => {
    const v = (value || '').trim();
    if (!v || /^(https?:\/\/|\/|\.\/)/i.test(v)) return Promise.resolve();
    return Promise.reject(new Error('请使用 / 开头的站内图片路径或 http(s):// 图片地址'));
  },
};

export const dateRule = {
  validator: (_: unknown, value: string) => {
    const v = (value || '').trim();
    if (!v || /^\d{4}-\d{2}-\d{2}$/.test(v)) return Promise.resolve();
    return Promise.reject(new Error('格式应为 YYYY-MM-DD，例如 2025-01-01'));
  },
};

export function toText(value?: string[]) {
  return (value || []).join('\n');
}
export function fromText(value?: string) {
  return (value || '').split('\n').map((line) => line.trim()).filter(Boolean);
}
export const linesProps = {
  getValueProps: (value?: string[]) => ({ value: toText(value) }),
  normalize: (value: string) => fromText(value),
};

export function Grid({ children }: { children: ReactNode }) {
  return <div className="settings-grid">{children}</div>;
}

export function SwitchItem({ name, label, extra }: { name: (string | number)[]; label: string; extra?: ReactNode }) {
  return (
    <Form.Item name={name} label={label} valuePropName="checked" extra={extra}>
      <Switch />
    </Form.Item>
  );
}

function AdSpecificFields({ fieldName }: { fieldName: number }) {
  const p = [fieldName, 'specific_config', 'ad'];
  return (
    <Card size="small" title="广告内容与展示规则（支持多个广告实例独立计数）" style={{ margin: '4px 0 10px', background: '#fafbfa' }}>
      <Grid>
        <Form.Item name={[...p, 'title']} label="广告标题（可选）"><Input maxLength={60} placeholder="支持博主" /></Form.Item>
        <Form.Item name={[...p, 'expireDate']} label="过期日期（可选）" extra="YYYY-MM-DD 或 ISO 时间，过期后不渲染">
          <Input placeholder="2026-12-31" maxLength={40} />
        </Form.Item>
      </Grid>
      <Form.Item name={[...p, 'content']} label="广告文本内容"><Input.TextArea rows={2} maxLength={500} placeholder="感谢您的支持！" /></Form.Item>
      <Grid>
        <Form.Item name={[...p, 'image', 'src']} label="图片地址 src" rules={[imageRule]}><Input placeholder="/uploads/ad.png" /></Form.Item>
        <Form.Item name={[...p, 'image', 'alt']} label="图片替代文本 alt"><Input placeholder="广告横幅" /></Form.Item>
        <Form.Item name={[...p, 'image', 'link']} label="图片跳转链接" rules={[linkRule]}><Input placeholder="https://example.com" /></Form.Item>
        <SwitchItem name={[...p, 'image', 'external']} label="图片链接新标签页打开" />
      </Grid>
      <Grid>
        <Form.Item name={[...p, 'link', 'text']} label="按钮文本"><Input placeholder="支持一下" /></Form.Item>
        <Form.Item name={[...p, 'link', 'url']} label="按钮链接地址" rules={[linkRule]}><Input placeholder="/about" /></Form.Item>
        <SwitchItem name={[...p, 'link', 'external']} label="按钮为外部链接" />
        <SwitchItem name={[...p, 'closable']} label="允许访客关闭广告（悬停显示关闭按钮）" />
      </Grid>
      <Grid>
        <Form.Item name={[...p, 'displayCount']} label="每人最大显示次数" extra="-1 表示不限制；基于 localStorage 记录"><InputNumber min={-1} precision={0} style={{ width: '100%' }} /></Form.Item>
        <Form.Item name={[...p, 'padding', 'all']} label="统一内边距 padding.all" extra="例如 0、12px、1rem；留空则使用默认内边距"><Input placeholder="1rem" /></Form.Item>
      </Grid>
    </Card>
  );
}

function WidgetRow({
  listName, fieldName, index, total, form, onMove, onRemove,
}: {
  listName: (string | number)[];
  fieldName: number;
  index: number;
  total: number;
  form: FormInstance;
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
}) {
  const row = Form.useWatch([...listName, fieldName]) as { type?: ThemeWidgetType } | undefined;
  const typeValue = row?.type;

  return (
    <Card size="small" style={{ marginBottom: 10, background: '#fcfdfc' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <Form.Item name={[fieldName, 'type']} rules={[{ required: true, message: '请选择组件' }]} style={{ marginBottom: 4 }}>
          <Select
            options={widgetOptions}
            style={{ width: 215 }}
            onChange={(val: ThemeWidgetType) => {
              form.setFieldValue([...listName, fieldName, 'specific_config'], defaultSpecificConfig(val));
              if (val === 'sidebar_toc') {
                form.setFieldValue([...listName, fieldName, 'hide_on_non_post_page'], true);
              }
            }}
          />
        </Form.Item>
        <Form.Item name={[fieldName, 'enable']} valuePropName="checked" style={{ marginBottom: 4 }}>
          <Switch size="small" checkedChildren="启用" unCheckedChildren="停用" />
        </Form.Item>
        <Form.Item name={[fieldName, 'position']} style={{ marginBottom: 4 }}>
          <Select style={{ width: 112 }} options={[{ value: 'top', label: 'top 固定' }, { value: 'sticky', label: 'sticky 粘性' }]} />
        </Form.Item>
        <Form.Item name={[fieldName, 'show_on_post_page']} valuePropName="checked" style={{ marginBottom: 4 }}>
          <Switch size="small" checkedChildren="文章页显示" unCheckedChildren="文章页隐藏" />
        </Form.Item>
        <Form.Item name={[fieldName, 'hide_on_non_post_page']} valuePropName="checked" style={{ marginBottom: 4 }}>
          <Switch size="small" checkedChildren="仅文章页" unCheckedChildren="非文章页也显示" />
        </Form.Item>
        {(typeValue === 'categories' || typeValue === 'tags') && (
          <Form.Item name={[fieldName, 'collapse_threshold']} label="折叠阈值" style={{ marginBottom: 4 }}>
            <InputNumber min={0} max={100} style={{ width: 90 }} />
          </Form.Item>
        )}
        <span style={{ flex: 1 }} />
        <Button size="small" type="text" icon={<ArrowUpOutlined />} disabled={index === 0} onClick={() => onMove(index, index - 1)} aria-label="上移" />
        <Button size="small" type="text" icon={<ArrowDownOutlined />} disabled={index === total - 1} onClick={() => onMove(index, index + 1)} aria-label="下移" />
        <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => onRemove(index)} aria-label="删除组件" />
      </div>

      <Form.Item name={[fieldName, 'show_title']} valuePropName="checked" style={{ marginBottom: 2 }}>
        <Switch size="small" checkedChildren="显示组件标题" unCheckedChildren="隐藏组件标题" />
      </Form.Item>
      {typeValue === 'music' && (
        <small className="admin-muted" style={{ marginLeft: 12 }}>音乐组件显示与否跟随「音乐播放器 → 在侧边栏显示」开关</small>
      )}

      {typeValue === 'calendar' && (
        <Card size="small" title="日历专属配置" style={{ marginTop: 8 }}>
          <SwitchItem name={[fieldName, 'specific_config', 'calendar', 'showHeatmap']} label="显示年度文章热力图" />
        </Card>
      )}
      {typeValue === 'site_info' && (
        <Card size="small" title="站点信息专属配置" style={{ marginTop: 8 }}>
          <Form.Item name={[fieldName, 'specific_config', 'siteInfo', 'unknownBuildPlatform']} label="无法识别构建平台时的回退文本" style={{ marginBottom: 0 }}>
            <Input placeholder="Unknown CI" maxLength={60} />
          </Form.Item>
        </Card>
      )}
      {typeValue === 'advertisement' && <AdSpecificFields fieldName={fieldName} />}
    </Card>
  );
}

export function WidgetList({
  name,
  label,
  form,
}: {
  name: (string | number)[];
  label: string;
  form: FormInstance;
}) {
  return (
    <Card size="small" title={label} className="settings-subcard" style={{ marginBottom: 16 }}>
      <p className="settings-note">排序规则：position 为「固定顶部 top」的组件优先于「粘性 sticky」组件显示。支持「仅文章页显示 / 文章页隐藏」组合控制。</p>
      <Form.List name={name}>
        {(fields, { add, remove, move }) => (
          <>
            {fields.map((field, idx) => (
              <WidgetRow
                key={field.key}
                listName={name}
                fieldName={field.name}
                index={idx}
                total={fields.length}
                form={form}
                onMove={move}
                onRemove={remove}
              />
            ))}
            <Button type="dashed" icon={<PlusOutlined />} onClick={() => add(createDefaultWidget('categories'))}>添加组件</Button>
          </>
        )}
      </Form.List>
    </Card>
  );
}
