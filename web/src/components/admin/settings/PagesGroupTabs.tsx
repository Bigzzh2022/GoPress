import { Link } from 'react-router-dom';
import {
  Alert, AutoComplete, Button, Card, Form, Input, InputNumber, Select, Switch,
} from 'antd';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Grid, IconAutoComplete, SwitchItem, dateRule, httpUrlRule, imageRule, linkRule } from './shared';
import type { TabDef } from './BasicGroupTabs';

function ManageLink({ to, label }: { to: string; label: string }) {
  return <Link to={to} className="ant-btn ant-btn-default ant-btn-sm" style={{ display: 'inline-flex', alignItems: 'center' }}>{label} →</Link>;
}

export function pagesGroupTabs(): TabDef[] {
  const dynamicTab = (
    <>
      <Alert type="info" showIcon style={{ marginBottom: 16 }} message="动态页面配置（dynamicConfig）" description={<>页面总开关在「基础配置 → 导航栏与页面开关」的 pages.dynamic；条目内容在 <Link to="/admin/pages?tab=dynamic">控制端「页面内容 → 动态」</Link> 中发布与管理。侧边栏「最新动态」组件与动态页共用同一数据源。</>} />
      <Grid>
        <Form.Item name={['page_modules', 'dynamic', 'title']} label="页面标题 title" extra="留空使用默认标题「动态」"><Input maxLength={100} placeholder="动态" /></Form.Item>
        <Form.Item name={['page_modules', 'dynamic', 'description']} label="页面描述 description" extra="留空使用默认描述"><Input maxLength={500} placeholder="日常碎片与想法记录" /></Form.Item>
      </Grid>
      <Grid>
        <Form.Item name={['page_modules', 'dynamic', 'profileUrl']} label="头像与名称跳转地址 profileUrl" rules={[linkRule]}><Input placeholder="/about" /></Form.Item>
        <Form.Item name={['page_modules', 'dynamic', 'itemsPerPage']} label="每页动态数量 itemsPerPage"><InputNumber min={1} max={100} style={{ width: '100%' }} /></Form.Item>
        <SwitchItem name={['page_modules', 'dynamic', 'showComment']} label="为每条动态显示评论入口 showComment" />
      </Grid>
      <Form.Item name={['page_modules', 'dynamic', 'apiUrl']} label="动态数据 API 地址 apiUrl" rules={[linkRule]} extra="默认 /api/dynamic.json（本地数据）；也可填写符合 Firefly JSON 格式的第三方接口地址">
        <Input placeholder="/api/dynamic.json" />
      </Form.Item>
      <Card size="small" title="Memos 数据源（memos）" className="settings-subcard">
        <SwitchItem name={['page_modules', 'dynamic', 'memos', 'enable']} label="启用 Memos 数据源（开启后优先于 apiUrl）" />
        <Grid>
          <Form.Item name={['page_modules', 'dynamic', 'memos', 'apiUrl']} label="Memos 实例地址 apiUrl" rules={[httpUrlRule]}>
            <Input placeholder="https://memos.example.com" />
          </Form.Item>
          <Form.Item name={['page_modules', 'dynamic', 'memos', 'parent']} label="用户标识 parent" extra="如 users/your-username；同时用于过滤">
            <Input placeholder="users/your-username" />
          </Form.Item>
        </Grid>
        <p className="settings-note">注意：Memos 实例需允许浏览器跨域访问（CORS）；若 Memos ≥ 0.30.0 有接口路径调整导致拉取失败，页面会明确提示 HTTP 状态与错误原因。也可改用下方 apiUrl 代理方式。</p>
      </Card>
      <ManageLink to="/admin/pages?tab=dynamic" label="前往管理动态条目" />
    </>
  );

  const friendsTab = (
    <>
      <Grid>
        <Form.Item name={['page_modules', 'friends', 'title']} label="页面标题 title" extra="留空使用默认「友链」"><Input placeholder="友链" maxLength={100} /></Form.Item>
        <Form.Item name={['page_modules', 'friends', 'description']} label="页面描述 description" extra="留空使用默认描述"><Input placeholder="分享彼此的热爱" maxLength={500} /></Form.Item>
      </Grid>
      <Grid>
        <SwitchItem name={['page_modules', 'friends', 'showCustomContent']} label="显示底部自定义内容 showCustomContent" />
        <SwitchItem name={['page_modules', 'friends', 'showComment']} label="显示友链页评论区 showComment" extra="需评论系统已启用；基于固定路径 /friends" />
        <SwitchItem name={['page_modules', 'friends', 'randomizeSort']} label="随机排序 randomizeSort" extra="开启后忽略权重，随机打乱顺序" />
      </Grid>
      <Form.Item name={['page_modules', 'friends', 'customContent']} label="友链底部自定义内容（Markdown，等价 friends.mdx）" extra="可编写本站友链信息（名称、链接、头像、描述）与互换友链注意事项">
        <Input.TextArea rows={8} placeholder={'## 互换友链\n\n- 请先添加本站为友链\n- 保持长期可访问……'} />
      </Form.Item>
      <ManageLink to="/admin/pages?tab=friends" label="前往管理友链条目" />
    </>
  );

  const galleryTab = (
    <>
      <Grid>
        <Form.Item name={['page_modules', 'gallery', 'title']} label="页面标题（可选）" extra="留空使用默认「相册」"><Input placeholder="相册" maxLength={100} /></Form.Item>
        <Form.Item name={['page_modules', 'gallery', 'description']} label="页面描述（可选）"><Input placeholder="记录旅途与光影" maxLength={500} /></Form.Item>
      </Grid>
      <Form.Item name={['page_modules', 'gallery', 'columnWidth']} label="瀑布流最小列宽 columnWidth（px）" extra="值越小列数越多、图片卡片越窄；值越大列数越少（120–800）">
        <InputNumber min={120} max={800} step={10} style={{ width: 240 }} />
      </Form.Item>
      <Alert type="info" showIcon style={{ marginBottom: 16 }} message="封面选取规则与密码保护" description="封面优先级：手动指定 cover → 文件名 cover.* 图片 → 按文件名排序第一张。相册可在下方管理中设置密码与密码提示，访客需输入正确密码后才能获取照片列表。" />
      <ManageLink to="/admin/pages?tab=albums" label="前往管理相册与照片" />
    </>
  );

  const sponsorTab = (
    <>
      <Grid>
        <Form.Item name={['page_modules', 'sponsor', 'title']} label="页面标题 title"><Input placeholder="打赏支持" maxLength={100} /></Form.Item>
        <Form.Item name={['page_modules', 'sponsor', 'description']} label="页面描述 description"><Input maxLength={500} /></Form.Item>
      </Grid>
      <Form.Item name={['page_modules', 'sponsor', 'usage']} label="打赏用途说明 usage">
        <Input.TextArea rows={2} placeholder="用于服务器与域名续费，感谢每一份支持！" />
      </Form.Item>
      <Grid>
        <SwitchItem name={['page_modules', 'sponsor', 'showSponsorsList']} label="显示打赏者列表 showSponsorsList" />
        <SwitchItem name={['page_modules', 'sponsor', 'showComment']} label="显示打赏页评论区 showComment" extra="基于固定路径 /sponsor，需先启用评论系统" />
        <SwitchItem name={['page_modules', 'sponsor', 'showButtonInPost']} label="文章底部显示打赏按钮 showButtonInPost" extra="打赏面板属于文章加密保护范围，未解锁不显示" />
      </Grid>

      <Card size="small" title="打赏方式 methods" className="settings-subcard" style={{ marginBottom: 16 }}>
        <Form.List name={['page_modules', 'sponsor', 'methods']}>
          {(fields, { add, remove }) => (
            <>
              {fields.map((f) => (
                <Card size="small" key={f.key} style={{ marginBottom: 10 }}>
                  <Grid>
                    <Form.Item name={[f.name, 'name']} label="名称 name" rules={[{ required: true, message: '必填' }]}><Input placeholder="支付宝 / ko-fi" /></Form.Item>
                    <Form.Item name={[f.name, 'icon']} label="图标 icon"><IconAutoComplete placeholder="fa7-brands:alipay 或 heart" /></Form.Item>
                    <Form.Item name={[f.name, 'link']} label="打赏链接 link" rules={[linkRule]}><Input placeholder="https://ko-fi.com/...（可留空）" /></Form.Item>
                    <SwitchItem name={[f.name, 'enabled']} label="启用 enabled" />
                  </Grid>
                  <Form.Item name={[f.name, 'qrCode']} label="收款码图片地址 qrCode" rules={[imageRule]}><Input placeholder="/uploads/alipay.png（可留空）" /></Form.Item>
                  <Form.Item name={[f.name, 'description']} label="描述 description"><Input placeholder="使用支付宝扫码打赏" /></Form.Item>
                  <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => remove(f.name)}>删除方式</Button>
                </Card>
              ))}
              <Button type="dashed" icon={<PlusOutlined />} onClick={() => add({ name: '', icon: 'heart', qrCode: '', link: '', description: '', enabled: true })}>添加打赏方式</Button>
            </>
          )}
        </Form.List>
      </Card>

      <Card size="small" title="打赏者列表 sponsors" className="settings-subcard">
        <Form.List name={['page_modules', 'sponsor', 'sponsors']}>
          {(fields, { add, remove }) => (
            <>
              {fields.map((f) => (
                <div key={f.key} className="settings-repeat-row" style={{ flexWrap: 'wrap', marginBottom: 8 }}>
                  <Form.Item name={[f.name, 'name']} rules={[{ required: true, message: '姓名' }]} style={{ marginBottom: 0 }}><Input placeholder="名称" style={{ width: 140 }} /></Form.Item>
                  <Form.Item name={[f.name, 'amount']} style={{ marginBottom: 0 }}><Input placeholder="金额 如 ¥50" style={{ width: 120 }} /></Form.Item>
                  <Form.Item name={[f.name, 'date']} rules={[dateRule]} style={{ marginBottom: 0 }}><Input placeholder="2025-10-01" style={{ width: 135 }} /></Form.Item>
                  <Form.Item name={[f.name, 'avatar']} rules={[imageRule]} style={{ marginBottom: 0 }}><Input placeholder="头像 URL（可选）" style={{ width: 200 }} /></Form.Item>
                  <Button type="text" danger icon={<DeleteOutlined />} onClick={() => remove(f.name)} aria-label="删除打赏记录" />
                </div>
              ))}
              <Button type="dashed" icon={<PlusOutlined />} onClick={() => add({ name: '', avatar: '', amount: '', date: '' })}>添加打赏者</Button>
            </>
          )}
        </Form.List>
      </Card>
    </>
  );

  const integrationsTab = (
    <>
      <Alert type="info" showIcon style={{ marginBottom: 16 }} message="数据获取模式说明（SPA 服务端代理架构）" description="第三方 API 统一由 Go 后端代理请求并规范化为卡片数据，避免浏览器 CORS 失败，同时保护私密令牌不外泄。mode 参数对应缓存刷新策略：dynamic 为短缓存（约 60 秒，接近实时同步最新数据），static 为长缓存（约 24 小时，长期复用已拉取数据）；上游临时故障时若存在缓存会回退展示上次成功数据并明确标注。" />

      <Card size="small" title="Bilibili 哔哩哔哩追番（bilibili / pages.bilibili）" className="settings-subcard" style={{ marginBottom: 16 }}>
        <Form.Item name={['page_modules', 'bilibili', 'uid']} label="Bilibili 用户 UID（纯数字）" rules={[{ pattern: /^\d*$/, message: 'UID 必须是纯数字' }]} extra="例如个人空间 https://space.bilibili.com/38932988 中的 38932988">
          <Input placeholder="38932988" />
        </Form.Item>
        <p className="settings-note">B 站接口对数据中心 IP 有风控限制（如返回 -412），服务端已带浏览器 UA 与 Referer 并缓存 10 分钟；遇到风控时页面会明确提示原因，不会伪造数据。</p>
      </Card>

      <Card size="small" title="Bangumi 番组计划（bangumi）" className="settings-subcard" style={{ marginBottom: 16 }}>
        <Grid>
          <Form.Item name={['page_modules', 'bangumi', 'userId']} label="Bangumi 用户 ID userId"><Input placeholder="your_user_id" /></Form.Item>
          <Form.Item name={['page_modules', 'bangumi', 'mode']} label="数据模式 mode">
            <Select options={[{ value: 'dynamic', label: 'dynamic 动态实时（短缓存）' }, { value: 'static', label: 'static 长缓存' }]} />
          </Form.Item>
          <Form.Item name={['page_modules', 'bangumi', 'apiUrl']} label="API 地址 apiUrl" rules={[httpUrlRule]} extra="默认镜像不可达时服务端自动回退官方 api.bgm.tv">
            <Input placeholder="https://api.bangumi.one" />
          </Form.Item>
          <Form.Item name={['page_modules', 'bangumi', 'subjectBaseUrl']} label="条目详情地址前缀 subjectBaseUrl" rules={[httpUrlRule]}>
            <Input placeholder="https://bangumi.one/subject/" />
          </Form.Item>
          <Form.Item name={['page_modules', 'bangumi', 'categoryOrder']} label="条目类型展示顺序 categoryOrder" extra="按选择顺序优先展示；未列出的类型排在后面">
            <Select mode="multiple" options={[
              { value: 'anime', label: 'anime 动画' }, { value: 'book', label: 'book 书籍' },
              { value: 'music', label: 'music 音乐' }, { value: 'game', label: 'game 游戏' }, { value: 'real', label: 'real 三次元' },
            ]} />
          </Form.Item>
          <Form.Item name={['page_modules', 'bangumi', 'nsfw']} label="NSFW 处理 nsfw">
            <Select options={[{ value: 'off', label: 'off 全部显示' }, { value: 'blur', label: 'blur 模糊封面' }, { value: 'hide', label: 'hide 隐藏条目' }]} />
          </Form.Item>
        </Grid>
      </Card>

      <Card size="small" title="VNDB 视觉小说（vndb）" className="settings-subcard" style={{ marginBottom: 16 }}>
        <Grid>
          <Form.Item name={['page_modules', 'vndb', 'userId']} label="VNDB 用户 ID userId（形如 u2）"><Input placeholder="u2" /></Form.Item>
          <Form.Item name={['page_modules', 'vndb', 'mode']} label="数据模式 mode">
            <Select options={[{ value: 'static', label: 'static 长缓存（支持私密令牌）' }, { value: 'dynamic', label: 'dynamic 短缓存' }]} />
          </Form.Item>
          <Form.Item name={['page_modules', 'vndb', 'apiUrl']} label="VNDB API 地址 apiUrl" rules={[httpUrlRule]}><Input placeholder="https://api.vndb.org/kana" /></Form.Item>
          <Form.Item name={['page_modules', 'vndb', 'vnBaseUrl']} label="条目详情地址前缀 vnBaseUrl" rules={[httpUrlRule]} extra="末尾带不带 / 系统都会自动补齐">
            <Input placeholder="https://vndb.org/" />
          </Form.Item>
          <Form.Item name={['page_modules', 'vndb', 'apiToken']} label="私密列表访问令牌 apiToken" extra="凭据仅存储在服务端，公开配置接口已脱敏；读取时以 Token 请求头携带">
            <Input.Password placeholder="仅私密列表需要" visibilityToggle />
          </Form.Item>
          <Form.Item name={['page_modules', 'vndb', 'nsfw']} label="NSFW 封面处理 nsfw">
            <Select options={[{ value: 'off', label: 'off 不过滤' }, { value: 'blur', label: 'blur 模糊封面（20px）' }, { value: 'hide', label: 'hide 隐藏条目' }]} />
          </Form.Item>
          <SwitchItem name={['page_modules', 'vndb', 'downloadCovers']} label="构建下载封面开关 downloadCovers（兼容保留）" extra="SPA 代理模式不预下载封面到磁盘，封面通过 no-referrer 加载展示" />
        </Grid>
      </Card>

      <Card size="small" title="MyAnimeList 动画与漫画（mal）" className="settings-subcard">
        <Grid>
          <Form.Item name={['page_modules', 'mal', 'username']} label="MAL 用户名 username" extra="列表需为公开状态"><Input placeholder="your_username" /></Form.Item>
          <Form.Item name={['page_modules', 'mal', 'clientId']} label="Client ID" extra="在 myanimelist.net/apiconfig 免费注册应用获取；服务端持有，不在公开接口暴露">
            <Input.Password placeholder="MAL Client ID" visibilityToggle />
          </Form.Item>
          <Form.Item name={['page_modules', 'mal', 'apiUrl']} label="MAL API 地址 apiUrl" rules={[httpUrlRule]}><Input placeholder="https://api.myanimelist.net/v2" /></Form.Item>
          <Form.Item name={['page_modules', 'mal', 'animeBaseUrl']} label="动画详情前缀 animeBaseUrl" rules={[httpUrlRule]}><Input placeholder="https://myanimelist.net/anime/" /></Form.Item>
          <Form.Item name={['page_modules', 'mal', 'mangaBaseUrl']} label="漫画详情前缀 mangaBaseUrl" rules={[httpUrlRule]}><Input placeholder="https://myanimelist.net/manga/" /></Form.Item>
          <Form.Item name={['page_modules', 'mal', 'nsfw']} label="NSFW 处理 nsfw（按 Hentai/Erotica 类型匹配）">
            <Select options={[{ value: 'off', label: 'off 全部显示' }, { value: 'blur', label: 'blur 模糊封面' }, { value: 'hide', label: 'hide 隐藏条目' }]} />
          </Form.Item>
        </Grid>
        <p className="settings-note">页面默认地址为 <Link to="/myanimelist">/myanimelist</Link>（别名 /mal 自动跳转），受 pages.mal 开关控制。</p>
      </Card>
    </>
  );

  const booknavTab = (
    <>
      <Alert type="info" showIcon style={{ marginBottom: 16 }} message="书签导航页面（booknavConfig）" description="页面地址 /booknav/，受 pages.booknav 开关控制。按文档设计，该页面不包含自定义内容区和评论区。顶部胶囊锚点平滑滚动到分组，搜索支持标题、描述和域名匹配并自动隐藏空分组。" />
      <Grid>
        <Form.Item name={['page_modules', 'booknav', 'title']} label="页面标题 title" extra="留空默认「书签导航」"><Input maxLength={100} placeholder="书签导航" /></Form.Item>
        <Form.Item name={['page_modules', 'booknav', 'description']} label="页面描述 description"><Input maxLength={500} placeholder="常用站点收藏" /></Form.Item>
      </Grid>
      <Card size="small" title="favicon 自动获取（未填写 icon 时）" className="settings-subcard" style={{ marginBottom: 16 }}>
        <Grid>
          <SwitchItem name={['page_modules', 'booknav', 'favicon', 'enabled']} label="自动获取目标站 favicon（favicon.enabled）" />
          <Form.Item name={['page_modules', 'booknav', 'favicon', 'api']} label="favicon 接口 api（需含 {domain} 占位符）" extra="例如 https://a.favicon.im/{domain} 或 Google s2 favicons 接口">
            <AutoComplete
              options={[
                { value: 'https://a.favicon.im/{domain}' },
                { value: 'https://www.google.com/s2/favicons?domain={domain}&sz=64' },
              ]}
              placeholder="https://a.favicon.im/{domain}"
            />
          </Form.Item>
        </Grid>
      </Card>

      <Form.List name={['page_modules', 'booknav', 'groups']}>
        {(fields, { add, remove, move }) => (
          <>
            {fields.map((field, idx) => (
              <Card
                size="small" key={field.key} style={{ marginBottom: 14, background: '#fcfdfc' }}
                title={`分组 ${idx + 1}`}
                extra={<Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => remove(field.name)}>删除分组</Button>}
              >
                <Grid>
                  <Form.Item name={[field.name, 'id']} label="锚点 id（全局唯一，建议英文）" rules={[{ required: true, message: '填写分组锚点 id' }, { pattern: /^[^\s#?]+$/, message: '不能包含空格或 # ?' }]}>
                    <Input placeholder="dev" />
                  </Form.Item>
                  <Form.Item name={[field.name, 'name']} label="分组名称 name" rules={[{ required: true, message: '填写分组名称' }]}>
                    <Input placeholder="开发" />
                  </Form.Item>
                  <Form.Item name={[field.name, 'icon']} label="分组图标 icon"><IconAutoComplete placeholder="material-symbols:code-rounded" /></Form.Item>
                  <Form.Item name={[field.name, 'desc']} label="分组描述 desc"><Input placeholder="写代码时离不开的站点" /></Form.Item>
                </Grid>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 8 }}>
                  <Form.Item name={[field.name, 'weight']} label="权重 weight" style={{ marginBottom: 0 }}><InputNumber precision={0} placeholder="0" /></Form.Item>
                  <Form.Item name={[field.name, 'enabled']} valuePropName="checked" label="启用分组" style={{ marginBottom: 0 }}><Switch /></Form.Item>
                  <Button size="small" disabled={idx === 0} onClick={() => move(field.name, field.name - 1)}>上移</Button>
                  <Button size="small" disabled={idx === fields.length - 1} onClick={() => move(field.name, field.name + 1)}>下移</Button>
                </div>

                <Form.Item label="分组内书签 items（按 weight 降序排列）" style={{ marginBottom: 4 }}>
                  <Form.List name={[field.name, 'items']}>
                    {(items, itemActions) => (
                      <div>
                        {items.map((it) => (
                          <div key={it.key} style={{ border: '1px dashed #dfe4de', borderRadius: 6, padding: 8, marginBottom: 8 }}>
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                              <Form.Item name={[it.name, 'title']} rules={[{ required: true, message: '书签标题' }]} style={{ marginBottom: 4 }}>
                                <Input placeholder="书签标题" style={{ width: 150 }} />
                              </Form.Item>
                              <Form.Item name={[it.name, 'url']} rules={[{ required: true, message: '地址' }, linkRule]} style={{ marginBottom: 4 }}>
                                <Input placeholder="https://github.com" style={{ width: 240 }} />
                              </Form.Item>
                              <Form.Item name={[it.name, 'weight']} style={{ marginBottom: 4 }}><InputNumber placeholder="权重" style={{ width: 85 }} /></Form.Item>
                              <Form.Item name={[it.name, 'enabled']} valuePropName="checked" style={{ marginBottom: 4 }}><Switch checkedChildren="启用" unCheckedChildren="停用" /></Form.Item>
                              <Button size="small" type="text" danger onClick={() => itemActions.remove(it.name)}>移除</Button>
                            </div>
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                              <Form.Item name={[it.name, 'desc']} style={{ marginBottom: 0 }}><Input placeholder="描述（留空显示域名）" style={{ width: 230 }} /></Form.Item>
                              <Form.Item name={[it.name, 'icon']} style={{ marginBottom: 0 }}><Input placeholder="icon：图片路径或 fa7-brands:github，留空自动 favicon" style={{ width: 330 }} /></Form.Item>
                            </div>
                          </div>
                        ))}
                        <Button size="small" type="dashed" icon={<PlusOutlined />} onClick={() => itemActions.add({ title: '', url: '', desc: '', icon: '', weight: 0, enabled: true })}>添加书签</Button>
                      </div>
                    )}
                  </Form.List>
                </Form.Item>
              </Card>
            ))}
            <Button
              type="dashed" icon={<PlusOutlined />}
              onClick={() => add({ id: `group-${Date.now().toString(36).slice(-4)}`, name: '新分组', icon: '', desc: '', weight: 0, enabled: true, items: [] })}
            >
              添加书签分组
            </Button>
          </>
        )}
      </Form.List>
    </>
  );

  const projectsTab = (
    <>
      <Grid>
        <Form.Item name={['page_modules', 'projects', 'title']} label="项目页标题（可选）"><Input placeholder="项目" maxLength={100} /></Form.Item>
        <Form.Item name={['page_modules', 'projects', 'description']} label="项目页描述（可选）"><Input placeholder="个人开源项目与实践" maxLength={500} /></Form.Item>
      </Grid>
      <Alert
        type="info" showIcon style={{ marginBottom: 16 }}
        message="项目内容集合与状态规则"
        description="项目列表页 /projects/ 提供状态胶囊（计划中 planning / 开发中 developing / 已发布 published / 已归档 archived）与名称/描述/标签即时搜索；详情页 /projects/<slug>/ 展示封面灯箱、状态徽标、外链按钮数组与 README Markdown 正文。自定义 status 字符串原样显示为中性灰，且不参与顶部状态筛选。排序规则：order 降序 → published 降序 → 标题。"
      />
      <ManageLink to="/admin/pages?tab=projects" label="前往管理项目条目" />
    </>
  );

  return [
    { key: 'page-dynamic', label: '动态配置', node: dynamicTab },
    { key: 'page-friends', label: '友链配置', node: friendsTab },
    { key: 'page-gallery', label: '相册配置', node: galleryTab },
    { key: 'page-sponsor', label: '打赏配置', node: sponsorTab },
    { key: 'page-integrations', label: '第三方数据源', node: integrationsTab },
    { key: 'page-booknav', label: '书签导航', node: booknavTab },
    { key: 'page-projects', label: '项目配置', node: projectsTab },
  ];
}
