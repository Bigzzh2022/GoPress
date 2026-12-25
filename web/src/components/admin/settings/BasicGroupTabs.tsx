import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  Alert, AutoComplete, Button, Card, Dropdown, Form, Input, InputNumber, Select, Switch,
} from 'antd';
import type { FormInstance } from 'antd';
import { ArrowDownOutlined, ArrowUpOutlined, DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { defaultThemeConfig } from '../../../config/firefly';
import type { SiteSettings, ThemeNavLink } from '../../../types';
import { navGroupPresets, navLinkPresets } from '../../../utils/nav-presets';
import { pageKeyOptions } from './shared';
import {
  Grid, IconAutoComplete, SwitchItem, WidgetList, dateRule, httpUrlRule, imageRule, linkRule, linesProps,
} from './shared';

export interface TabDef {
  key: string;
  label: string;
  node: ReactNode;
}

function socialLinksList(name: (string | number)[]) {
  return (
    <Form.List name={name}>
      {(fields, { add, remove, move }) => (
        <>
          {fields.map((field, idx) => (
            <div className="settings-repeat-row" key={field.key} style={{ flexWrap: 'wrap', marginBottom: 8 }}>
              <Form.Item name={[field.name, 'name']} rules={[{ required: true, message: '名称' }]} style={{ marginBottom: 0 }}>
                <Input placeholder="名称" maxLength={50} style={{ width: 120 }} />
              </Form.Item>
              <Form.Item name={[field.name, 'icon']} style={{ marginBottom: 0, width: 200 }}><IconAutoComplete /></Form.Item>
              <Form.Item name={[field.name, 'url']} rules={[{ required: true, message: '地址' }, linkRule]} style={{ marginBottom: 0 }}>
                <Input placeholder="https:// 或 / 路径或 mailto:" style={{ width: 250 }} />
              </Form.Item>
              <Form.Item name={[field.name, 'show_name']} valuePropName="checked" style={{ marginBottom: 0 }}>
                <Switch checkedChildren="文字" unCheckedChildren="图标" />
              </Form.Item>
              <Button size="small" type="text" icon={<ArrowUpOutlined />} disabled={idx === 0} onClick={() => move(field.name, field.name - 1)} aria-label="上移" />
              <Button size="small" type="text" icon={<ArrowDownOutlined />} disabled={idx === fields.length - 1} onClick={() => move(field.name, field.name + 1)} aria-label="下移" />
              <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => remove(field.name)} aria-label="删除" />
            </div>
          ))}
          <Button size="small" type="dashed" icon={<PlusOutlined />} onClick={() => add({ name: 'GitHub', icon: 'github', url: 'https://github.com/', show_name: false })}>添加链接</Button>
        </>
      )}
    </Form.List>
  );
}

export function basicGroupTabs(form: FormInstance<SiteSettings>): TabDef[] {
  const siteTab = (
    <>
      <Alert
        type="info" showIcon style={{ marginBottom: 16 }}
        message="一次事务保存全部模块"
        description="本页四个分组（基础配置 / 功能配置 / 页面配置 / 扩展功能）的配置作为一个整体一次性保存；任意一项校验失败时整批回滚，不会出现部分保存。页脚版权、自定义 HTML 与统计代码位于「扩展功能 → 页脚与统计」。"
      />
      <Grid>
        <Form.Item name="site_name" label="站点名称 title" rules={[{ required: true, message: '请输入站点名称' }, { max: 100 }]}>
          <Input placeholder="Firefly" maxLength={100} />
        </Form.Item>
        <Form.Item name="site_tagline" label="站点副标题 subtitle" rules={[{ max: 200 }]}>
          <Input placeholder="Demo site" maxLength={200} />
        </Form.Item>
      </Grid>
      <Form.Item name="site_description" label="站点描述 description（用于 meta description）" rules={[{ max: 500 }]}>
        <Input.TextArea rows={3} maxLength={500} showCount />
      </Form.Item>
      <Grid>
        <Form.Item name={['theme', 'site_url']} label="站点 URL（site_url / siteURL）" rules={[httpUrlRule]} extra="用于 RSS、Atom、llms.txt 与分享链接的绝对地址">
          <Input placeholder="https://blog.example.com" />
        </Form.Item>
        <Form.Item name={['theme', 'site_lang']} label="站点语言 lang" rules={[{ required: true }]}>
          <Select options={[
            { value: 'zh-CN', label: '简体中文（zh_CN / zh-CN）' },
            { value: 'zh_TW', label: '繁體中文（zh_TW）' },
            { value: 'en', label: 'English（en）' },
            { value: 'ja', label: '日本語（ja）' },
            { value: 'ru', label: 'Русский（ru）' },
            { value: 'ko', label: '한국어（ko）' },
          ]} />
        </Form.Item>
      </Grid>
      <Grid>
        <Form.Item name={['theme', 'site_keywords']} label="站点关键词 keywords（用于 meta keywords）" extra="输入后回车或逗号分隔">
          <Select mode="tags" open={false} placeholder="Firefly, Astro, 博客" tokenSeparators={[',', '，']} />
        </Form.Item>
        <Form.Item name={['theme', 'timezone']} label="IANA 时区 timezone" rules={[{ required: true, message: '请填写时区' }]} extra="用于日期时间与时区标识显示，如 Asia/Shanghai">
          <AutoComplete
            options={['Asia/Shanghai', 'Asia/Tokyo', 'Asia/Singapore', 'Asia/Hong_Kong', 'UTC', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Los_Angeles'].map((v) => ({ value: v }))}
            placeholder="Asia/Shanghai"
            filterOption={(input, option) => String(option?.value ?? '').toLowerCase().includes(input.toLowerCase())}
          />
        </Form.Item>
      </Grid>

      <Card size="small" title="主题色与卡片 / 标签样式" className="settings-subcard" style={{ marginBottom: 16 }}>
        <Grid>
          <Form.Item name={['theme', 'theme_hue']} label="主题色相 hue（0-360）" rules={[{ required: true }]} extra="红 0 · 青 200 · 蓝绿 250 · 粉 345">
            <InputNumber min={0} max={360} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name={['theme', 'default_mode']} label="默认模式 defaultMode">
            <Select options={[{ value: 'system', label: '跟随系统 system' }, { value: 'light', label: '亮色 light' }, { value: 'dark', label: '暗色 dark' }]} />
          </Form.Item>
          <Form.Item name={['theme', 'page_width']} label="页面最大宽度 pageWidth（rem）" rules={[{ required: true }]}>
            <InputNumber min={40} max={200} step={1} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name={['theme', 'site_start_date']} label="站点起始日期 siteStartDate" rules={[dateRule]}>
            <Input placeholder="2025-01-01" maxLength={10} />
          </Form.Item>
        </Grid>
        <Grid>
          <SwitchItem name={['theme', 'card_border']} label="卡片边框和阴影（card.border）" />
          <SwitchItem name={['theme', 'card_follow_theme']} label="浅色模式卡片跟随主题色相（card.followTheme）" />
          <Form.Item name={['theme', 'category_style']} label="分类导航栏按钮形状 categoryStyle">
            <Select options={[{ value: 'rectangle', label: '矩形 rectangle' }, { value: 'pill', label: '胶囊 pill' }]} />
          </Form.Item>
          <Form.Item name={['theme', 'tag_style']} label="标签样式 tagStyle">
            <Select options={[
              { value: 'pill', label: '胶囊 · 主题色底（pill）' },
              { value: 'pill-gray', label: '胶囊 · 中性灰底（pill-gray）' },
              { value: 'rectangle', label: '矩形 · 主题色底（rectangle）' },
            ]} />
          </Form.Item>
        </Grid>
      </Card>

      <Card size="small" title="Favicon 图标配置" className="settings-subcard">
        <Form.Item name={['theme', 'favicon']} label="默认站点图标地址（favicons 列表为空时使用）" rules={[imageRule]}>
          <Input placeholder="/favicon.svg" />
        </Form.Item>
        <Form.Item label="多 favicon 列表（可选，支持按亮暗主题分别指定）">
          <Form.List name={['theme', 'favicons']}>
            {(fields, { add, remove }) => (
              <>
                {fields.map((f) => (
                  <div key={f.key} className="settings-repeat-row" style={{ marginBottom: 8 }}>
                    <Form.Item name={[f.name, 'src']} rules={[imageRule]} style={{ marginBottom: 0 }}>
                      <Input placeholder="/favicon/favicon-32.png" style={{ width: 260 }} />
                    </Form.Item>
                    <Form.Item name={[f.name, 'theme']} style={{ marginBottom: 0 }}>
                      <Select style={{ width: 140 }} options={[{ value: '', label: '通用图标' }, { value: 'light', label: '仅亮色模式' }, { value: 'dark', label: '仅暗色模式' }]} />
                    </Form.Item>
                    <Form.Item name={[f.name, 'sizes']} style={{ marginBottom: 0 }}>
                      <Input placeholder="尺寸 32x32（可选）" style={{ width: 160 }} />
                    </Form.Item>
                    <Button size="small" type="text" danger onClick={() => remove(f.name)}>移除</Button>
                  </div>
                ))}
                <Button size="small" type="dashed" onClick={() => add({ src: '', theme: '', sizes: '' })}>添加 favicon</Button>
              </>
            )}
          </Form.List>
        </Form.Item>
      </Card>
    </>
  );

  const profileTab = (
    <>
      <p className="settings-note">控制侧边栏资料卡与关于页个人名片（原独立「个人资料」入口已合并至此）。</p>
      <Grid>
        <Form.Item name="profile_name" label="名字 name" rules={[{ required: true, message: '请输入显示名称' }, { max: 50 }]}>
          <Input maxLength={50} />
        </Form.Item>
        <Form.Item name="contact_email" label="联系邮箱（用于 mailto: 链接）" rules={[{ type: 'email', message: '邮箱格式不正确' }, { max: 191 }]}>
          <Input placeholder="your@email.com" />
        </Form.Item>
      </Grid>
      <Form.Item name="profile_avatar" label="头像路径 avatar" rules={[imageRule]} extra="支持 / 开头的 public 路径、相对路径或 https:// 远程图片地址">
        <Input placeholder="/firefly/avatar.avif" />
      </Form.Item>
      <Form.Item name="profile_bio" label="个人签名 bio" rules={[{ max: 500 }]}>
        <Input.TextArea rows={4} maxLength={500} showCount />
      </Form.Item>
      <Card size="small" title="社交链接 links（showName 为 true 时显示名称）" className="settings-subcard">
        {socialLinksList(['theme', 'social_links'])}
      </Card>
    </>
  );

  const navigationTab = (
    <>
      <Card size="small" title="导航栏外观与行为（siteConfig.navbar）" className="settings-subcard" style={{ marginBottom: 16 }}>
        <Grid>
          <Form.Item name={['theme', 'navbar_title']} label="导航栏标题 title" rules={[{ max: 50 }]} extra="留空使用站点名称">
            <Input maxLength={50} />
          </Form.Item>
          <Form.Item name={['theme', 'navbar_mode']} label="导航栏模式 navbarMode" rules={[{ required: true }]}>
            <Select options={[
              { value: 'static', label: 'static — 不固定，随页滚动' },
              { value: 'fixed', label: 'fixed — 固定在顶部常显' },
              { value: 'dynamic', label: 'dynamic — 下滑隐藏，上滑显示' },
            ]} />
          </Form.Item>
          <Form.Item name={['theme', 'navbar_logo_type']} label="Logo 类型 logo.type">
            <Select options={[{ value: 'image', label: 'image（站内图片）' }, { value: 'url', label: 'url（网络图片）' }, { value: 'icon', label: 'icon（图标名）' }]} />
          </Form.Item>
          <Form.Item name={['theme', 'navbar_logo']} label="Logo 地址或图标名 logo.value">
            <Input placeholder="/firefly/logo-light.png 或 home" />
          </Form.Item>
          <Form.Item name={['theme', 'navbar_logo_dark']} label="暗色模式 Logo（logo.valueDark，可选）" rules={[imageRule]} extra="设置后暗色模式自动换用此图片">
            <Input placeholder="/logo-dark.png（可选）" />
          </Form.Item>
          <Form.Item name={['theme', 'navbar_logo_alt']} label="Logo alt 文本" rules={[{ max: 60 }]}>
            <Input maxLength={60} placeholder="Logo" />
          </Form.Item>
          <Form.Item name={['theme', 'navbar_menu_align']} label="桌面菜单对齐方式 menuAlign">
            <Select options={[{ value: 'center', label: '居中 center' }, { value: 'left', label: '靠左 left' }]} />
          </Form.Item>
        </Grid>
        <Grid>
          <SwitchItem name={['theme', 'navbar_width_full']} label="导航栏占满屏幕宽度（navbar.widthFull）" />
          <SwitchItem name={['theme', 'navbar_follow_theme']} label="导航栏图标与标题跟随主题色（navbar.followTheme）" />
        </Grid>
      </Card>

      <Card
        size="small" title="导航菜单（支持 pageKey 绑定页面开关与嵌套子菜单）" className="settings-subcard"
        extra={
          <Dropdown.Button
            size="small"
            onClick={() => form.setFieldValue(['theme', 'nav_links'], JSON.parse(JSON.stringify(defaultThemeConfig.nav_links)))}
            menu={{
              items: [
                ...navLinkPresets.map((p) => ({ key: `link:${p.key}`, label: `预设链接：${p.label}` })),
                ...navGroupPresets.map((g, i) => ({ key: `group:${i}`, label: `预设分组：${g.label}` })),
              ],
              onClick: ({ key }) => {
                const current = (form.getFieldValue(['theme', 'nav_links']) || []) as ThemeNavLink[];
                if (key.startsWith('link:')) {
                  const p = navLinkPresets.find((x) => `link:${x.key}` === key);
                  if (p) form.setFieldValue(['theme', 'nav_links'], [...current, JSON.parse(JSON.stringify(p.link))]);
                } else {
                  const idx = Number(key.split(':')[1]);
                  const g = navGroupPresets[idx];
                  if (g) form.setFieldValue(['theme', 'nav_links'], [...current, JSON.parse(JSON.stringify(g.link))]);
                }
              },
            }}
          >
            恢复默认导航
          </Dropdown.Button>
        }
      >
        <p className="settings-note">规则：链接 pageKey 或地址对应页面关闭时自动隐藏；父菜单子项全隐藏时父菜单隐藏；只剩 1 个可见子项时直接显示该子项。菜单名称未改过（仍为默认名）且站点语言非中文时自动翻译，自定义名称不翻译。</p>
        <Form.List name={['theme', 'nav_links']}>
          {(fields, { add, remove, move }) => (
            <>
              {fields.map((field, idx) => (
                <Card size="small" key={field.key} className="settings-repeat-card" style={{ marginBottom: 12 }}>
                  <Grid>
                    <Form.Item name={[field.name, 'name']} label="名称 name" rules={[{ required: true, message: '请输入名称' }]}>
                      <Input maxLength={50} />
                    </Form.Item>
                    <Form.Item name={[field.name, 'url']} label="地址 url（分组可填 #）" rules={[{ required: true }, linkRule]}>
                      <Input placeholder="/ 或 # 或 https://" />
                    </Form.Item>
                    <Form.Item name={[field.name, 'icon']} label="图标 icon"><IconAutoComplete /></Form.Item>
                    <Form.Item name={[field.name, 'pageKey']} label="关联页面键 pageKey（可选）" extra="填写后随对应页面开关联动显隐">
                      <AutoComplete options={pageKeyOptions} placeholder="如 friends、bilibili" allowClear />
                    </Form.Item>
                  </Grid>
                  <Grid>
                    <SwitchItem name={[field.name, 'external']} label="是否为外部链接（新窗口打开）" />
                  </Grid>
                  <Form.Item label="子菜单 children（支持嵌套）" style={{ marginBottom: 4 }}>
                    <Form.List name={[field.name, 'children']}>
                      {(children, childActions) => (
                        <>
                          {children.map((child) => (
                            <div className="settings-repeat-row" key={child.key} style={{ flexWrap: 'wrap', marginBottom: 8 }}>
                              <Form.Item name={[child.name, 'name']} rules={[{ required: true, message: '子菜单名称' }]} style={{ marginBottom: 0 }}>
                                <Input placeholder="子菜单名称" maxLength={50} style={{ width: 120 }} />
                              </Form.Item>
                              <Form.Item name={[child.name, 'url']} rules={[{ required: true }, linkRule]} style={{ marginBottom: 0 }}>
                                <Input placeholder="子菜单地址" style={{ width: 170 }} />
                              </Form.Item>
                              <Form.Item name={[child.name, 'icon']} style={{ marginBottom: 0, width: 160 }}><IconAutoComplete /></Form.Item>
                              <Form.Item name={[child.name, 'pageKey']} style={{ marginBottom: 0 }}>
                                <AutoComplete placeholder="pageKey（可选）" style={{ width: 130 }} allowClear />
                              </Form.Item>
                              <Form.Item name={[child.name, 'external']} valuePropName="checked" style={{ marginBottom: 0 }}>
                                <Switch checkedChildren="外链" unCheckedChildren="站内" />
                              </Form.Item>
                              <Button type="text" danger size="small" icon={<DeleteOutlined />} onClick={() => childActions.remove(child.name)} aria-label="删除子菜单" />
                            </div>
                          ))}
                          <Button type="dashed" size="small" onClick={() => childActions.add({ name: '新子项', url: '/', icon: 'link', external: false })}>添加子菜单</Button>
                        </>
                      )}
                    </Form.List>
                  </Form.Item>
                  <SpaceButtons>
                    <Button size="small" icon={<ArrowUpOutlined />} disabled={idx === 0} onClick={() => move(field.name, field.name - 1)}>上移</Button>
                    <Button size="small" icon={<ArrowDownOutlined />} disabled={idx === fields.length - 1} onClick={() => move(field.name, field.name + 1)}>下移</Button>
                    <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => remove(field.name)}>删除菜单</Button>
                  </SpaceButtons>
                </Card>
              ))}
              <Button type="dashed" icon={<PlusOutlined />} onClick={() => add({ name: '新菜单', url: '/', icon: 'link', external: false, children: [] })}>添加一级菜单</Button>
            </>
          )}
        </Form.List>
      </Card>

      <Card size="small" title="页面与功能开关（siteConfig.pages 与阅读功能）" className="settings-subcard" style={{ marginBottom: 16 }}>
        <p className="settings-note">关闭某项后：对应路由直接访问渲染 404、站内菜单与页脚相关入口自动隐藏；重新开启后原菜单配置与入口恢复。菜单预设绑定 pageKey 后与下方开关严格联动。</p>
        <h4 style={{ margin: '8px 0' }}>核心阅读与导航开关</h4>
        <Grid>
          <SwitchItem name={['theme', 'features', 'search']} label="搜索功能（搜索页、浮层与关键词筛选）" />
          <SwitchItem name={['theme', 'features', 'archive']} label="归档页（/archive）" />
          <SwitchItem name={['theme', 'features', 'categories']} label="分类总览页（/categories）" />
          <SwitchItem name={['theme', 'features', 'tags']} label="标签总览页（/tags）" />
          <SwitchItem name={['theme', 'features', 'about']} label="关于页（/about）" />
          <SwitchItem name={['theme', 'features', 'toc']} label="文章目录 TOC" />
        </Grid>
        <h4 style={{ margin: '12px 0 8px' }}>siteConfig.pages 页面开关</h4>
        <Grid>
          <SwitchItem name={['theme', 'features', 'friends']} label="友链页面 pages.friends（/friends）" />
          <SwitchItem name={['theme', 'features', 'sponsor']} label="打赏页面 pages.sponsor（/sponsor）" />
          <SwitchItem name={['theme', 'features', 'guestbook']} label="留言板 pages.guestbook（/guestbook）" extra="需先启用评论系统才能留言" />
          <SwitchItem name={['theme', 'features', 'bangumi']} label="番组计划 pages.bangumi（/bangumi）" />
          <SwitchItem name={['theme', 'features', 'vndb']} label="VNDB pages.vndb（/vndb）" />
          <SwitchItem name={['theme', 'features', 'gallery']} label="相册 pages.gallery（/gallery）" />
          <SwitchItem name={['theme', 'features', 'bilibili']} label="哔哩哔哩追番 pages.bilibili（/bilibili）" />
          <SwitchItem name={['theme', 'features', 'dynamic']} label="动态 pages.dynamic（/dynamic）" extra="同时控制动态侧边栏组件" />
          <SwitchItem name={['theme', 'features', 'booknav']} label="书签导航 pages.booknav（/booknav）" />
          <SwitchItem name={['theme', 'features', 'mal']} label="MyAnimeList pages.mal（/myanimelist）" />
          <SwitchItem name={['theme', 'features', 'projects']} label="项目页（/projects）" />
          <SwitchItem name={['theme', 'features', 'series']} label="文章系列页（/series）" />
        </Grid>
        <SwitchItem name={['theme', 'category_bar']} label="分类导航栏开关 categoryBar（首页与文章列表页顶部显示）" />
      </Card>

      <Card size="small" title="关于页正文（Markdown）" className="settings-subcard">
        <Form.Item name={['theme', 'about_content']} rules={[{ max: 20000 }]}>
          <Input.TextArea rows={8} maxLength={20000} showCount placeholder="支持 Markdown、代码块与 LaTeX 公式" />
        </Form.Item>
      </Card>
    </>
  );

  const layoutTab = (
    <>
      <Card size="small" title="壁纸模式与图片（backgroundWallpaper）" className="settings-subcard" style={{ marginBottom: 16 }}>
        <Grid>
          <Form.Item name={['theme', 'banner', 'enable']} label="启用壁纸显示" valuePropName="checked"><Switch /></Form.Item>
          <Form.Item name={['theme', 'banner', 'mode']} label="壁纸模式 mode">
            <Select options={[
              { value: 'banner', label: 'banner — 顶部横幅' },
              { value: 'fullscreen', label: 'fullscreen — 全屏壁纸' },
              { value: 'overlay', label: 'overlay — 覆盖透明' },
              { value: 'none', label: 'none — 纯色背景（无壁纸）' },
            ]} />
          </Form.Item>
          <Form.Item name={['theme', 'banner', 'position']} label="Banner 图片位置 banner.position" extra="CSS object-position，如 0% 20%、center">
            <Input placeholder="0% 20%" />
          </Form.Item>
          <Form.Item name={['theme', 'banner', 'dim_opacity']} label="文字遮罩暗度 dimOpacity（0-1）">
            <InputNumber min={0} max={1} step={0.05} style={{ width: '100%' }} />
          </Form.Item>
        </Grid>
        <Form.Item name={['theme', 'banner', 'desktop']} label="桌面端壁纸 src.desktop（每行一张，支持多图；可清空）" extra="清空后显示纯色横幅，不会强制回填默认壁纸" {...linesProps}>
          <Input.TextArea rows={4} />
        </Form.Item>
        <Form.Item name={['theme', 'banner', 'mobile']} label="移动端壁纸 src.mobile（每行一张；可清空）" {...linesProps}>
          <Input.TextArea rows={4} />
        </Form.Item>
      </Card>

      <Card size="small" title="背景视频播放器（playerEnable / src.playerUrl）" className="settings-subcard" style={{ marginBottom: 16 }}>
        <p className="settings-note">启用后导航栏显示播放/暂停按钮；纯色背景（none）模式下按钮自动隐藏。多视频加载失败自动切下一条，全部失败回退静态图片。</p>
        <Grid>
          <SwitchItem name={['theme', 'banner', 'player_enable']} label="启用背景视频播放（playerEnable）" />
          <Form.Item name={['theme', 'banner', 'player_mode']} label="多视频播放模式（common.playerMode）">
            <Select options={[{ value: 'order', label: 'order — 顺序循环' }, { value: 'random', label: 'random — 随机切换' }]} />
          </Form.Item>
        </Grid>
        <Form.Item name={['theme', 'banner', 'player_url']} label="视频地址列表 playerUrl（每行一个；留空不播放）" {...linesProps}>
          <Input.TextArea rows={3} placeholder="/uploads/video1.mp4" />
        </Form.Item>
      </Card>

      <Card size="small" title="首页横幅文字与打字机（common.homeText）" className="settings-subcard" style={{ marginBottom: 16 }}>
        <Grid>
          <SwitchItem name={['theme', 'banner', 'home_text_enable']} label="启用横幅文字（homeText.enable）" />
          <SwitchItem name={['theme', 'banner', 'typewriter']} label="启用打字机效果（typewriter.enable）" />
          <Form.Item name={['theme', 'banner', 'title']} label="横幅主标题 title" extra="留空时使用站点副标题">
            <Input maxLength={100} />
          </Form.Item>
          <Form.Item name={['theme', 'banner', 'title_size']} label="主标题字号 titleSize">
            <Input placeholder="3.8rem" />
          </Form.Item>
        </Grid>
        <Form.Item name={['theme', 'banner', 'subtitles']} label="副标题列表 subtitle（每行一句；打字机关闭时每次刷新随机一句）" {...linesProps}>
          <Input.TextArea rows={3} />
        </Form.Item>
        <Grid>
          <Form.Item name={['theme', 'banner', 'subtitle_size']} label="副标题字号 subtitleSize">
            <Input placeholder="1.5rem" />
          </Form.Item>
          <Form.Item name={['theme', 'banner', 'typewriter_speed']} label="打字速度 speed（毫秒）"><InputNumber min={10} max={60000} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name={['theme', 'banner', 'typewriter_delete_speed']} label="删除速度 deleteSpeed（毫秒）"><InputNumber min={10} max={60000} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name={['theme', 'banner', 'typewriter_pause_time']} label="显示后暂停 pauseTime（毫秒）"><InputNumber min={10} max={60000} style={{ width: '100%' }} /></Form.Item>
        </Grid>
        <SwitchItem name={['theme', 'banner', 'links_enable']} label="显示标题下方链接图标（homeText.linksEnable）" extra="列表为空则不显示；可自定义链接或按钮文字" />
        <Form.Item label="横幅链接列表（homeText.links）" style={{ marginTop: 8 }}>
          {socialLinksList(['theme', 'banner', 'links'])}
        </Form.Item>
      </Card>

      <Card size="small" title="壁纸轮播与水波纹 / 渐变过渡" className="settings-subcard" style={{ marginBottom: 16 }}>
        <p className="settings-note">轮播关闭（默认）时保持每次刷新随机显示一张；水波纹开启时自动隐藏渐变，水波纹关闭且渐变开启时显示渐变过渡。</p>
        <Grid>
          <SwitchItem name={['theme', 'banner', 'carousel_enable']} label="启用壁纸轮播 carousel.enable" />
          <Form.Item name={['theme', 'banner', 'interval']} label="轮播间隔 interval（毫秒）"><InputNumber min={1000} max={60000} step={500} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name={['theme', 'banner', 'transition']} label="过渡效果 transitionEffect">
            <Select options={[
              { value: 'fade', label: 'fade — 交叉渐变' },
              { value: 'zoom', label: 'zoom — 缩放切换' },
              { value: 'slide', label: 'slide — 滑动切换' },
              { value: 'kenburns', label: 'kenburns — 缓慢缩放（推荐）' },
            ]} />
          </Form.Item>
          <Form.Item name={['theme', 'banner', 'gradient_height']} label="渐变高度 gradient.height"><Input placeholder="15vh" /></Form.Item>
        </Grid>
        <Grid>
          <SwitchItem name={['theme', 'banner', 'waves_desktop']} label="桌面端水波纹 waves.desktop" />
          <SwitchItem name={['theme', 'banner', 'waves_mobile']} label="移动端水波纹 waves.mobile" />
          <SwitchItem name={['theme', 'banner', 'gradient_desktop']} label="桌面端渐变 gradient.desktop" />
          <SwitchItem name={['theme', 'banner', 'gradient_mobile']} label="移动端渐变 gradient.mobile" />
        </Grid>
      </Card>

      <Card size="small" title="Banner / Fullscreen / Overlay 专属参数" className="settings-subcard">
        <Grid>
          <Form.Item name={['theme', 'banner', 'post_info_mode']} label="文章横幅信息 banner.postInfo.mode">
            <Select options={[{ value: 'description', label: 'description — 显示文章描述' }, { value: 'meta', label: 'meta — 显示日期/字数/阅读时长' }]} />
          </Form.Item>
          <Form.Item name={['theme', 'banner', 'navbar_transparent_mode']} label="Banner 导航透明 banner.navbar.transparentMode">
            <Select options={[{ value: 'semi', label: 'semi 半透明' }, { value: 'semifull', label: 'semifull 首页顶部透明下滑磨砂' }, { value: 'none', label: 'none 纯色不透明' }]} />
          </Form.Item>
          <Form.Item name={['theme', 'banner', 'navbar_blur']} label="Banner 毛玻璃模糊 blur(px)"><InputNumber min={0} max={60} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name={['theme', 'banner', 'fullscreen_layout']} label="全屏布局 fullscreen.layout">
            <Select options={[{ value: 'classic', label: 'classic — 文档流全屏（旧版）' }, { value: 'hero', label: 'hero — 固定首屏视差（新版）' }]} />
          </Form.Item>
          <Form.Item name={['theme', 'banner', 'fullscreen_position']} label="全屏图片位置 fullscreen.position"><Input placeholder="center" /></Form.Item>
          <Form.Item name={['theme', 'banner', 'fullscreen_transparent_mode']} label="全屏导航透明 fullscreen.navbar">
            <Select options={[{ value: 'semifull', label: 'semifull 动态透明' }, { value: 'semi', label: 'semi 半透明' }, { value: 'none', label: 'none 纯色' }]} />
          </Form.Item>
          <Form.Item name={['theme', 'banner', 'fullscreen_blur']} label="全屏毛玻璃 blur(px)"><InputNumber min={0} max={60} style={{ width: '100%' }} /></Form.Item>
          <SwitchItem name={['theme', 'banner', 'blur_ramp_desktop']} label="hero 桌面端下滑模糊渐变 blurRamp" />
          <SwitchItem name={['theme', 'banner', 'blur_ramp_mobile']} label="hero 移动端下滑模糊渐变 blurRamp" extra="移动端 GPU 卡顿可关闭" />
        </Grid>
        <h4 style={{ margin: '12px 0 8px' }}>Overlay 覆盖透明参数</h4>
        <Grid>
          <Form.Item name={['theme', 'banner', 'overlay_opacity']} label="壁纸不透明度 overlay.opacity（0-1）"><InputNumber min={0} max={1} step={0.05} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name={['theme', 'banner', 'overlay_blur']} label="背景模糊度 overlay.blur(px)"><InputNumber min={0} max={80} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name={['theme', 'banner', 'overlay_card_opacity']} label="卡片不透明度 overlay.cardOpacity（0-1）"><InputNumber min={0} max={1} step={0.05} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name={['theme', 'banner', 'overlay_z_index']} label="背景层级 overlay.zIndex"><InputNumber min={-100} max={10000} style={{ width: '100%' }} /></Form.Item>
        </Grid>
      </Card>
    </>
  );

  const sidebarTab = (
    <>
      <Card size="small" title="侧边栏布局配置（sidebarLayoutConfig）" className="settings-subcard" style={{ marginBottom: 16 }}>
        <Grid>
          <SwitchItem name={['theme', 'sidebar_enabled']} label="启用侧边栏总开关 enable" />
          <Form.Item name={['theme', 'sidebar_position']} label="侧边栏位置 position">
            <Select options={[
              { value: 'both', label: 'both — 左右双侧' },
              { value: 'left', label: 'left — 仅左侧' },
              { value: 'right', label: 'right — 仅右侧' },
            ]} />
          </Form.Item>
          <Form.Item name={['theme', 'tablet_sidebar']} label="平板显示哪侧 tabletSidebar" extra="769–1279px 宽度且 position=both 时生效">
            <Select options={[{ value: 'left', label: 'left 左侧' }, { value: 'right', label: 'right 右侧' }]} />
          </Form.Item>
          <Form.Item name={['theme', 'no_sidebar_content_width']} label="无侧栏内容宽度比 noSidebarContentWidth" extra="0 表示铺满；如 0.7 表示占七成居中（0–1）">
            <InputNumber min={0} max={1} step={0.05} style={{ width: '100%' }} />
          </Form.Item>
        </Grid>
        <SwitchItem name={['theme', 'hide_sidebar_on_post_page']} label="文章详情页隐藏侧边栏 hideSidebarOnPostPage" />
      </Card>

      <WidgetList form={form} name={['theme', 'sidebar', 'left']} label="左侧组件 leftComponents" />
      <WidgetList form={form} name={['theme', 'sidebar', 'right']} label="右侧组件 rightComponents" />
      <WidgetList form={form} name={['theme', 'sidebar', 'mobile']} label="移动端底部组件 mobileBottomComponents" />

      <Alert
        type="info" showIcon
        message="公告与音乐组件说明"
        description={(
          <span>
            公告的具体内容与样式在 <Link to="/admin/settings?tab=announcement">扩展功能 → 公告</Link> 中编辑（需侧边栏启用 announcement 组件）；音乐播放器的位置开关在「功能配置 → 音乐播放器」（showInNavbar / showInSidebar）；动态开关关闭时最新动态组件自动隐藏。
          </span>
        )}
      />
    </>
  );

  const displayPanelTab = (
    <>
      <Alert
        type="info" showIcon style={{ marginBottom: 16 }}
        message="访客显示设置面板（displaySettingsConfig）默认关闭"
        description="开启后导航栏出现齿轮图标，访客可在弹出的面板中调整主题色、列表布局、壁纸模式等（访客选择保存在其浏览器 localStorage）。总开关关闭时不渲染齿轮和面板，且下方所有开关一律视为 false、直接使用背景壁纸与主题默认配置。空标签页会自动隐藏，只有一个标签页有内容时不显示 Tab 栏。"
      />
      <Card size="small" title="总开关" className="settings-subcard" style={{ marginBottom: 16 }}>
        <SwitchItem name={['theme', 'display_panel', 'enable']} label="启用访客显示设置面板（enable）" />
      </Card>
      <Grid>
        <Card size="small" title="外观设置开关">
          <SwitchItem name={['theme', 'display_panel', 'themeColorSwitchable']} label="主题色选择器 themeColorSwitchable" />
          <SwitchItem name={['theme', 'display_panel', 'layoutSwitchable']} label="列表布局切换 layoutSwitchable" />
          <SwitchItem name={['theme', 'display_panel', 'cardBorderSwitchable']} label="卡片边框阴影 cardBorderSwitchable" />
          <SwitchItem name={['theme', 'display_panel', 'cardFollowThemeSwitchable']} label="卡片跟随主题色 cardFollowThemeSwitchable" />
        </Card>
        <Card size="small" title="壁纸设置开关">
          <SwitchItem name={['theme', 'display_panel', 'wallpaperModeSwitchable']} label="壁纸模式切换 wallpaperModeSwitchable" />
          <SwitchItem name={['theme', 'display_panel', 'fullscreenLayoutSwitchable']} label="全屏布局切换 fullscreenLayoutSwitchable" />
          <SwitchItem name={['theme', 'display_panel', 'wavesSwitchable']} label="水波纹开关 wavesSwitchable" />
          <SwitchItem name={['theme', 'display_panel', 'gradientSwitchable']} label="渐变开关 gradientSwitchable" />
          <SwitchItem name={['theme', 'display_panel', 'bannerTitleSwitchable']} label="横幅标题开关 bannerTitleSwitchable" />
          <SwitchItem name={['theme', 'display_panel', 'bannerCarouselSwitchable']} label="壁纸轮播开关 bannerCarouselSwitchable" />
        </Card>
      </Grid>
      <Grid>
        <Card size="small" title="Overlay 分项调节开关（对应 overlaySwitchable 分项模式）">
          <SwitchItem name={['theme', 'display_panel', 'overlayOpacitySwitchable']} label="背景透明度滑块（仅覆盖透明模式显示）" />
          <SwitchItem name={['theme', 'display_panel', 'overlayBlurSwitchable']} label="背景模糊滑块（全屏需 blurRamp 开启）" />
          <SwitchItem name={['theme', 'display_panel', 'overlayCardOpacitySwitchable']} label="卡片透明度滑块" />
        </Card>
        <Card size="small" title="特效设置开关">
          <SwitchItem name={['theme', 'display_panel', 'sakuraSwitchable']} label="樱花特效开关 sakuraSwitchable" />
          <p className="settings-note">樱花是否默认飘落在「扩展功能 → 特效设置」中配置；此处控制访客能否在面板中切换樱花开关。</p>
        </Card>
      </Grid>
    </>
  );

  const feedSeoTab = (
    <>
      <Card size="small" title="订阅配置（feedConfig / RSS 与 Atom）" className="settings-subcard" style={{ marginBottom: 16 }}>
        <Form.Item name={['theme', 'feed_content_mode']} label="订阅条目内容模式 feed.contentMode" extra="加密文章在 full 模式下也只输出标题与描述，绝不输出正文">
          <Select options={[
            { value: 'full', label: 'full — 全文模式（包含文章正文）' },
            { value: 'summary', label: 'summary — 摘要模式（仅摘要，体积更小）' },
          ]} />
        </Form.Item>
        <p className="settings-note">订阅地址：<a href="/rss.xml" target="_blank" rel="noreferrer">/rss.xml</a>（<a href="/api/v1/feed.xml" target="_blank" rel="noreferrer">兼容 /api/v1/feed.xml</a>）与 <a href="/atom.xml" target="_blank" rel="noreferrer">/atom.xml</a>；订阅页 <Link to="/rss">/rss</Link> 与 <Link to="/atom">/atom</Link>；AI 站点地图 <a href="/llms.txt" target="_blank" rel="noreferrer">/llms.txt</a>。</p>
      </Card>

      <Card size="small" title="图像防盗链处理（imageOptimization.noReferrerDomains）" className="settings-subcard">
        <Form.Item name={['theme', 'no_referrer_domains']} label="需要添加 no-referrer 的域名列表" extra="支持通配符如 *.bilibili.com、i0.hdslb.com；命中的外部 http(s) 图片自动带 referrerpolicy=&quot;no-referrer&quot;">
          <Select mode="tags" placeholder="例如 *.hdslb.com 或 *.myanimelist.net" tokenSeparators={[',', '，', ' ']} />
        </Form.Item>
        <p className="settings-note">说明：SPA 架构在浏览器端运行，`imageOptimization.formats` 与 `quality` 属于 Astro 构建期图片压缩参数，保留在配置 schema 中但不在客户端做重编码；防盗链 no-referrer 在运行期完整生效。</p>
      </Card>
    </>
  );

  return [
    { key: 'site', label: '站点信息', node: siteTab },
    { key: 'profile', label: '个人资料', node: profileTab },
    { key: 'navigation', label: '导航栏与页面开关', node: navigationTab },
    { key: 'layout', label: '背景壁纸', node: layoutTab },
    { key: 'sidebar', label: '侧边栏与小组件', node: sidebarTab },
    { key: 'display-panel', label: '访客显示面板', node: displayPanelTab },
    { key: 'feed-seo', label: '订阅与防盗链', node: feedSeoTab },
  ];
}

function SpaceButtons({ children }: { children: ReactNode }) {
  return <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>{children}</div>;
}
