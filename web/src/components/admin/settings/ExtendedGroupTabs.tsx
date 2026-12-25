import { Link } from 'react-router-dom';
import {
  Alert, AutoComplete, Button, Card, Form, Input, InputNumber, Select,
} from 'antd';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { Grid, IconAutoComplete, SwitchItem, httpUrlRule, imageRule, linkRule, linesProps } from './shared';
import type { TabDef } from './BasicGroupTabs';

const commonLicenses = [
  { name: 'CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
  { name: 'CC BY-SA 4.0', url: 'https://creativecommons.org/licenses/by-sa/4.0/' },
  { name: 'CC BY-NC 4.0', url: 'https://creativecommons.org/licenses/by-nc/4.0/' },
  { name: 'CC BY-NC-SA 4.0', url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/' },
  { name: 'CC BY-ND 4.0', url: 'https://creativecommons.org/licenses/by-nd/4.0/' },
  { name: 'CC BY-NC-ND 4.0', url: 'https://creativecommons.org/licenses/by-nc-nd/4.0/' },
];

function Live2DMenuList({ field }: { field: 'items' | 'extraItems' }) {
  return (
    <Form.List name={['theme', 'live2d', 'menus', field]}>
      {(fields, { add, remove }) => (
        <div style={{ marginBottom: 12 }}>
          {fields.map((f) => (
            <div key={f.key} className="settings-repeat-row" style={{ marginBottom: 6 }}>
              <Form.Item name={[f.name, 'label']} style={{ marginBottom: 0 }}><Input placeholder="菜单文字" style={{ width: 130 }} /></Form.Item>
              <Form.Item name={[f.name, 'icon']} style={{ marginBottom: 0 }}><Input placeholder="图标（可选）" style={{ width: 150 }} /></Form.Item>
              <Form.Item name={[f.name, 'action']} rules={[{ required: true }]} style={{ marginBottom: 0 }}>
                <Select style={{ width: 180 }} options={['home', 'scrollToTop', 'sleep', 'switchModel', 'github'].map((a) => ({ value: a, label: a }))} />
              </Form.Item>
              <Button size="small" type="text" danger onClick={() => remove(f.name)}>移除</Button>
            </div>
          ))}
          <Button size="small" type="dashed" onClick={() => add({ icon: 'mdi:circle', label: '返回顶部', action: 'scrollToTop' })}>
            {field === 'items' ? '添加替换菜单项' : '追加额外菜单项'}
          </Button>
        </div>
      )}
    </Form.List>
  );
}

export function extendedGroupTabs(): TabDef[] {
  const effectsTab = (
    <>
      <Alert type="info" showIcon style={{ marginBottom: 16 }} message="樱花特效（sakuraConfig / effectsConfig）" description="开启后在全站飘落樱花花瓣动画（Canvas 渲染，pointer-events:none 不影响点击）。若访客显示设置面板已开启且允许切换樱花，访客可在面板中开关樱花。浏览器标签切到后台时动画自动暂停省电。" />
      <Grid>
        <SwitchItem name={['theme', 'sakura', 'enable']} label="启用樱花特效（enable）" />
        <Form.Item name={['theme', 'sakura', 'sakuraNum']} label="樱花数量 sakuraNum（1–200）"><InputNumber min={1} max={200} style={{ width: '100%' }} /></Form.Item>
        <Form.Item name={['theme', 'sakura', 'limitTimes']} label="越界循环次数 limitTimes" extra="-1 为无限循环；≥0 表示花瓣飘落出屏幕指定次数后消失"><InputNumber min={-1} max={1000} style={{ width: '100%' }} /></Form.Item>
        <Form.Item name={['theme', 'sakura', 'zIndex']} label="层级 zIndex"><InputNumber style={{ width: '100%' }} /></Form.Item>
      </Grid>
      <Grid>
        <Form.Item name={['theme', 'sakura', 'size', 'min']} label="最小尺寸倍数 size.min"><InputNumber min={0.1} max={5} step={0.05} style={{ width: '100%' }} /></Form.Item>
        <Form.Item name={['theme', 'sakura', 'size', 'max']} label="最大尺寸倍数 size.max"><InputNumber min={0.1} max={5} step={0.05} style={{ width: '100%' }} /></Form.Item>
        <Form.Item name={['theme', 'sakura', 'opacity', 'min']} label="最小不透明度 opacity.min"><InputNumber min={0} max={1} step={0.05} style={{ width: '100%' }} /></Form.Item>
        <Form.Item name={['theme', 'sakura', 'opacity', 'max']} label="最大不透明度 opacity.max"><InputNumber min={0} max={1} step={0.05} style={{ width: '100%' }} /></Form.Item>
      </Grid>
      <Grid>
        <Form.Item name={['theme', 'sakura', 'speed', 'horizontal', 'min']} label="水平最小速度（负值向左）"><InputNumber step={0.1} style={{ width: '100%' }} /></Form.Item>
        <Form.Item name={['theme', 'sakura', 'speed', 'horizontal', 'max']} label="水平最大速度"><InputNumber step={0.1} style={{ width: '100%' }} /></Form.Item>
        <Form.Item name={['theme', 'sakura', 'speed', 'vertical', 'min']} label="垂直最小速度（正值向下）"><InputNumber step={0.1} style={{ width: '100%' }} /></Form.Item>
        <Form.Item name={['theme', 'sakura', 'speed', 'vertical', 'max']} label="垂直最大速度"><InputNumber step={0.1} style={{ width: '100%' }} /></Form.Item>
        <Form.Item name={['theme', 'sakura', 'speed', 'rotation']} label="旋转速度 rotation"><InputNumber min={0} max={2} step={0.01} style={{ width: '100%' }} /></Form.Item>
        <Form.Item name={['theme', 'sakura', 'speed', 'fadeSpeed']} label="消失速度 fadeSpeed" extra="必须大于 0 且不大于 opacity.min，否则花瓣会立即消失">
          <InputNumber min={0.001} max={1} step={0.01} style={{ width: '100%' }} />
        </Form.Item>
      </Grid>
    </>
  );

  const announcementTab = (
    <>
      <p className="settings-note">公告在侧边栏展示（需侧边栏组件列表中包含启用的 announcement 组件；也可在 <Link to="/admin/settings?tab=sidebar">基础配置 → 侧边栏与小组件</Link> 中启用该组件）。</p>
      <Grid>
        <SwitchItem name={['theme', 'announcement', 'enable']} label="启用公告内容（announcement.enable）" />
        <SwitchItem name={['theme', 'announcement', 'closable']} label="允许用户关闭 closable" />
      </Grid>
      <Grid>
        <Form.Item name={['theme', 'announcement', 'title']} label="公告标题 title"><Input maxLength={100} placeholder="公告" /></Form.Item>
        <Form.Item name={['theme', 'announcement', 'icon']} label="公告图标 icon（可选）"><IconAutoComplete placeholder="如 bell / info / 或 Iconify" /></Form.Item>
      </Grid>
      <Form.Item name={['theme', 'announcement', 'content']} label="公告内容 content" rules={[{ max: 2000 }]}>
        <Input.TextArea rows={4} maxLength={2000} showCount />
      </Form.Item>
      <Form.Item name={['theme', 'announcement', 'type']} label="公告类型 type（影响配色与提示强调样式）">
        <Select options={[
          { value: '', label: '默认样式（不指定类型）' },
          { value: 'info', label: 'info 信息蓝绿' },
          { value: 'warning', label: 'warning 警告黄' },
          { value: 'success', label: 'success 成功绿' },
          { value: 'error', label: 'error 错误红' },
        ]} />
      </Form.Item>
      <Card size="small" title="公告链接 link" className="settings-subcard">
        <Grid>
          <SwitchItem name={['theme', 'announcement', 'link_enabled']} label="启用链接（link.enable）" />
          <SwitchItem name={['theme', 'announcement', 'external']} label="外部链接新窗口打开（link.external）" />
          <Form.Item name={['theme', 'announcement', 'link_text']} label="链接文本 link.text" rules={[{ max: 50 }]}><Input placeholder="了解更多" /></Form.Item>
          <Form.Item name={['theme', 'announcement', 'link_url']} label="链接地址 link.url" rules={[linkRule]}><Input placeholder="/about" /></Form.Item>
        </Grid>
      </Card>
    </>
  );

  const footerTab = (
    <>
      <Card size="small" title="页脚配置（FooterConfig.html 等价自定义区 + 版权署名）" className="settings-subcard" style={{ marginBottom: 16 }}>
        <Form.Item
          name={['theme', 'footer_html']} label="页脚自定义内容（HTML，等价 FooterConfig.html）"
          extra="渲染在页脚居中版权行之上；清空或只保留 HTML 注释即不显示任何内容。出于安全会自动剔除 script/事件属性并只允许安全的链接与排版标签。"
        >
          <Input.TextArea
            rows={4}
            placeholder={'<!-- 示例：在版权上方显示备案号 -->\n<div style="text-align: center; font-size: 12px;">\n  <a href="https://beian.miit.gov.cn/" target="_blank">桂ICP备XXXXXXXX号-1</a>\n</div>'}
          />
        </Form.Item>
        <Grid>
          <Form.Item name="footer_text" label="页脚自定义标语（可选）" extra="留空时显示「站点名称 · 技术署名」" rules={[{ max: 200 }]}>
            <Input maxLength={200} placeholder="保持好奇，持续写作" />
          </Form.Item>
          <Form.Item name={['theme', 'copyright_name']} label="页脚版权归属" extra="留空时使用个人资料中的作者名称" rules={[{ max: 50 }]}>
            <Input maxLength={50} placeholder="作者名称" />
          </Form.Item>
          <Form.Item name={['theme', 'powered_by']} label="页脚技术署名 poweredBy" rules={[{ max: 100 }]}>
            <Input maxLength={100} placeholder="Powered by GoPress & Firefly" />
          </Form.Item>
        </Grid>
        <p className="settings-note">页脚自动提供 RSS / Atom 快捷链接（指向 /rss 与 /atom 订阅页）及 llms.txt 链接；页脚宽度跟随内容区并包含虚线分隔线。</p>
      </Card>

      <Card size="small" title="留言板正文自定义（guestbookContent）" className="settings-subcard" style={{ marginBottom: 16 }}>
        <Form.Item name={['theme', 'guestbook_content']} label="留言板顶部说明 Markdown" extra="留空时依次尝试服务器 content/guestbook.md 文件与默认欢迎语；页面开关位于 pages.guestbook">
          <Input.TextArea rows={4} placeholder="欢迎来到留言板，写下你的想法与建议……" />
        </Form.Item>
      </Card>

      <Card size="small" title="统计分析（analyticsConfig：GA4 / Clarity / Umami / 51la）" className="settings-subcard">
        <p className="settings-note">对应 ID 填了非空值即加载对应统计脚本；SPA 路由切换会自动上报 page_view 浏览事件。生产环境 Nginx CSP 已放行 Google、Clarity、Umami、51la 默认脚本域名；若使用自建 Umami 脚本域名，请同步把自建域名加入 nginx `script-src`。</p>
        <Grid>
          <Form.Item name={['theme', 'analytics', 'googleAnalyticsId']} label="Google Analytics ID"><Input placeholder="G-XXXXXXXXXX" /></Form.Item>
          <Form.Item name={['theme', 'analytics', 'microsoftClarityId']} label="Microsoft Clarity ID"><Input placeholder="clarity project id" /></Form.Item>
        </Grid>
        <h4 style={{ margin: '8px 0' }}>Umami（umamiAnalytics）</h4>
        <Grid>
          <Form.Item name={['theme', 'analytics', 'umamiAnalytics', 'websiteId']} label="Umami Website ID"><Input placeholder="uuid 格式网站 ID" /></Form.Item>
          <Form.Item name={['theme', 'analytics', 'umamiAnalytics', 'scriptUrl']} label="跟踪脚本地址 scriptUrl" rules={[httpUrlRule]}><Input placeholder="https://cloud.umami.is/script.js" /></Form.Item>
          <SwitchItem name={['theme', 'analytics', 'umamiAnalytics', 'trackOutboundLinks']} label="站外链接出站点击事件 trackOutboundLinks" />
          <SwitchItem name={['theme', 'analytics', 'umamiAnalytics', 'collectWebVitals']} label="收集核心网页指标（data-performance=true）" />
        </Grid>
        <Card size="small" title="Umami 会话回放（replays）" style={{ marginBottom: 12 }}>
          <Grid>
            <SwitchItem name={['theme', 'analytics', 'umamiAnalytics', 'replays', 'enabled']} label="开启会话回放 replays.enabled" />
            <Form.Item name={['theme', 'analytics', 'umamiAnalytics', 'replays', 'sampleRate']} label="回放采样率 sampleRate（0-1）"><InputNumber min={0} max={1} step={0.05} style={{ width: '100%' }} /></Form.Item>
            <Form.Item name={['theme', 'analytics', 'umamiAnalytics', 'replays', 'maskLevel']} label="隐私遮罩级别 maskLevel">
              <Select options={[{ value: 'moderate', label: 'moderate（遮罩输入框）' }, { value: 'strict', label: 'strict（额外遮罩全部文本）' }]} />
            </Form.Item>
            <Form.Item name={['theme', 'analytics', 'umamiAnalytics', 'replays', 'maxDuration']} label="单次最大录制毫秒数 maxDuration"><InputNumber min={1000} max={3600000} step={1000} style={{ width: '100%' }} /></Form.Item>
            <Form.Item name={['theme', 'analytics', 'umamiAnalytics', 'replaysScriptUrl']} label="回放脚本地址 replaysScriptUrl" rules={[httpUrlRule]}><Input /></Form.Item>
            <Form.Item name={['theme', 'analytics', 'umamiAnalytics', 'replays', 'blockSelector']} label="排除录制选择器 blockSelector" extra="CSS 选择器，留空不输出该属性"><Input placeholder=".private-area（可选）" /></Form.Item>
          </Grid>
        </Card>
        <h4 style={{ margin: '8px 0' }}>51la 统计（la51Analytics）</h4>
        <Grid>
          <Form.Item name={['theme', 'analytics', 'la51Analytics', 'Id']} label="51la 统计 ID"><Input placeholder="la51 site id" /></Form.Item>
          <Form.Item name={['theme', 'analytics', 'la51Analytics', 'ck']} label="数据分离标识 ck"><Input placeholder="可选 ck" /></Form.Item>
          <Form.Item name={['theme', 'analytics', 'la51Analytics', 'sdkUrl']} label="自定义 SDK 地址 sdkUrl（留空默认）" rules={[httpUrlRule]}><Input placeholder="https://sdk.51.la/js-sdk-pro.min.js..." /></Form.Item>
          <SwitchItem name={['theme', 'analytics', 'la51Analytics', 'autoTrack']} label="事件分析 autoTrack" />
          <SwitchItem name={['theme', 'analytics', 'la51Analytics', 'hashMode']} label="Hash 路由模式 hashMode" />
          <SwitchItem name={['theme', 'analytics', 'la51Analytics', 'screenRecord']} label="录屏功能 screenRecord" />
        </Grid>
      </Card>
    </>
  );

  const licenseTab = (
    <>
      <Alert
        type="info" showIcon style={{ marginBottom: 16 }}
        message="许可证配置（licenseConfig）"
        description="在文章正文上方显示版权声明块；单篇文章可在后台文章编辑器中设置 licenseName / licenseUrl 覆盖此处默认值。加密文章在密码解锁前不显示许可证块。"
      />
      <SwitchItem name={['theme', 'license', 'enable']} label="是否在文章中显示许可证信息（enable）" />
      <Grid>
        <Form.Item name={['theme', 'license', 'name']} label="许可证名称 name" rules={[{ required: true, message: '请输入许可名称' }, { max: 100 }]}>
          <Input placeholder="CC BY-NC-SA 4.0" />
        </Form.Item>
        <Form.Item name={['theme', 'license', 'url']} label="许可证链接 url" rules={[linkRule]}>
          <Input placeholder="https://creativecommons.org/licenses/by-nc-sa/4.0/" />
        </Form.Item>
      </Grid>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {commonLicenses.map((lic) => (
          <LicensePresetButton key={lic.name} name={lic.name} url={lic.url} />
        ))}
      </div>
    </>
  );

  const pioTab = (
    <>
      <Alert type="info" showIcon style={{ marginBottom: 16 }} message="Live2D / Spine 看板娘（pioConfig）" description="两者二选一使用：当 Live2D 与 Spine 同时开启时优先渲染 Live2D。运行时 SDK 按需懒加载（未开启时不加载任何看板娘代码）。请注意模型授权与版权；Live2D 需要模型 model.json 或 model3.json 文件可访问，Spine 需要同名 .atlas 图集文件与对应版本模型（.json）可访问。" />

      <Card size="small" title="Live2D 配置（l2d-widget / oh-my-live2d 运行时）" className="settings-subcard" style={{ marginBottom: 16 }}>
        <Grid>
          <SwitchItem name={['theme', 'live2d', 'enable']} label="启用 Live2D 看板娘（enable）" />
          <Form.Item name={['theme', 'live2d', 'position']} label="显示位置 position">
            <Select options={[{ value: 'bottom-left', label: 'bottom-left 左下（推荐）' }, { value: 'bottom-right', label: 'bottom-right 右下' }]} />
          </Form.Item>
          <Form.Item name={['theme', 'live2d', 'primaryColor']} label="主题色 primaryColor"><Input placeholder="rgba(96,165,250,0.9) 或 var(--primary)" /></Form.Item>
          <Form.Item name={['theme', 'live2d', 'transitionDuration']} label="入场/退场动画时长 transitionDuration(ms)"><InputNumber min={0} max={10000} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name={['theme', 'live2d', 'transitionType']} label="入场/退场类型 transitionType">
            <Select options={[{ value: 'slide', label: 'slide 滑入' }, { value: 'fade', label: 'fade 淡入' }]} />
          </Form.Item>
          <Form.Item name={['theme', 'live2d', 'zIndex']} label="zIndex 层级"><InputNumber min={1} max={100000} style={{ width: '100%' }} /></Form.Item>
        </Grid>
        <Grid>
          <Form.Item name={['theme', 'live2d', 'size', 'width']} label="画布宽度 size.width(px)"><InputNumber min={50} max={800} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name={['theme', 'live2d', 'size', 'height']} label="画布高度 size.height(px)"><InputNumber min={50} max={800} style={{ width: '100%' }} /></Form.Item>
          <SwitchItem name={['theme', 'live2d', 'responsive', 'hideOnMobile']} label="移动端隐藏 responsive.hideOnMobile" />
          <Form.Item name={['theme', 'live2d', 'responsive', 'mobileBreakpoint']} label="移动端断点 mobileBreakpoint(px)"><InputNumber min={320} max={2560} style={{ width: '100%' }} /></Form.Item>
        </Grid>

        <Form.Item label="模型列表（支持数组配置多个模型，菜单可切换）" style={{ marginBottom: 4 }}>
          <Form.List name={['theme', 'live2d', 'models']}>
            {(fields, { add, remove }) => (
              <>
                {fields.map((f) => (
                  <div key={f.key} style={{ border: '1px solid #eef1ee', borderRadius: 6, padding: 8, marginBottom: 8 }}>
                    <Form.Item name={[f.name, 'path']} label="模型文件路径 model.path" style={{ marginBottom: 6 }}>
                      <Input placeholder="/pio/models/live2d/snow_miku/model.json 或 https://.../model.json" />
                    </Form.Item>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <Form.Item name={[f.name, 'volume']} label="音量 0-1" style={{ marginBottom: 0 }}><InputNumber min={0} max={1} step={0.1} style={{ width: 100 }} /></Form.Item>
                      <Form.Item name={[f.name, 'scale']} label="缩放 scale" style={{ marginBottom: 0 }}><InputNumber min={0.01} max={10} step={0.05} style={{ width: 100 }} /></Form.Item>
                      <Form.Item name={[f.name, 'x']} label="偏移 x" style={{ marginBottom: 0 }}><InputNumber step={5} style={{ width: 90 }} /></Form.Item>
                      <Form.Item name={[f.name, 'y']} label="偏移 y" style={{ marginBottom: 0 }}><InputNumber step={5} style={{ width: 90 }} /></Form.Item>
                      <Button type="text" danger icon={<DeleteOutlined />} onClick={() => remove(f.name)}>移除模型</Button>
                    </div>
                  </div>
                ))}
                <Button size="small" type="dashed" onClick={() => add({ path: '', volume: 0, scale: 1, x: 0, y: 0 })}>添加模型</Button>
              </>
            )}
          </Form.List>
        </Form.Item>

        <h4 style={{ margin: '12px 0 8px' }}>菜单配置（menus）</h4>
        <Form.Item name={['theme', 'live2d', 'menus', 'align']} label="菜单对齐方式 align">
          <Select options={[{ value: 'left', label: 'left' }, { value: 'right', label: 'right' }]} style={{ maxWidth: 200 }} />
        </Form.Item>
        <p className="settings-note">替换菜单（menus.items）：非空时替换默认菜单；追加菜单（menus.extraItems）：追加到菜单末尾。支持动作：home 返回主页、scrollToTop 返回顶部、sleep 休眠/唤醒、switchModel 切换模型、github 打开项目。</p>
        <Live2DMenuList field="items" />
        <Live2DMenuList field="extraItems" />

        <h4 style={{ margin: '12px 0 8px' }}>提示气泡（tips）</h4>
        <SwitchItem name={['theme', 'live2d', 'tips', 'enable']} label="启用提示气泡（tips.enable）" extra="关闭时强制隐藏提示气泡与闲置消息" />
        <Form.Item name={['theme', 'live2d', 'tips', 'welcomeMessage']} label="欢迎语 welcomeMessage（每行一条，入场随机取一条）" {...linesProps}>
          <Input.TextArea rows={2} placeholder="你好！欢迎来到我的小站~" />
        </Form.Item>
        <Form.Item name={['theme', 'live2d', 'tips', 'messages']} label="循环提示内容 messages（每行一条）" {...linesProps}>
          <Input.TextArea rows={2} placeholder="今天天气真不错呢！&#10;写代码也要注意休息哦~" />
        </Form.Item>
        <Grid>
          <Form.Item name={['theme', 'live2d', 'tips', 'duration']} label="单条展示时长 duration(ms)"><InputNumber min={500} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name={['theme', 'live2d', 'tips', 'interval']} label="提示循环间隔 interval(ms)"><InputNumber min={1000} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name={['theme', 'live2d', 'tips', 'offset', 'x']} label="气泡水平偏移 offset.x(px)"><InputNumber style={{ width: '100%' }} /></Form.Item>
          <Form.Item name={['theme', 'live2d', 'tips', 'offset', 'y']} label="气泡垂直偏移 offset.y(px)"><InputNumber style={{ width: '100%' }} /></Form.Item>
        </Grid>
      </Card>

      <Card size="small" title="Spine 模型配置（spine-player 运行时）" className="settings-subcard">
        <Grid>
          <SwitchItem name={['theme', 'spine', 'enable']} label="启用 Spine 看板娘（enable）" />
          <Form.Item name={['theme', 'spine', 'opacity']} label="不透明度 opacity（0-1）"><InputNumber min={0.05} max={1} step={0.05} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name={['theme', 'spine', 'zIndex']} label="zIndex 层级"><InputNumber min={1} max={100000} style={{ width: '100%' }} /></Form.Item>
        </Grid>
        <Form.Item name={['theme', 'spine', 'model', 'path']} label="模型 JSON 路径 model.path（需同名 .atlas 同目录）" extra="例如 /pio/models/spine/firefly/1310.json（运行时自动寻找同路径 .atlas）">
          <Input placeholder="/pio/models/spine/firefly/1310.json" />
        </Form.Item>
        <Grid>
          <Form.Item name={['theme', 'spine', 'model', 'scale']} label="模型缩放 scale"><InputNumber min={0.1} max={5} step={0.1} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name={['theme', 'spine', 'model', 'x']} label="模型偏移 X model.x(px)"><InputNumber style={{ width: '100%' }} /></Form.Item>
          <Form.Item name={['theme', 'spine', 'model', 'y']} label="模型偏移 Y model.y(px)"><InputNumber style={{ width: '100%' }} /></Form.Item>
          <Form.Item name={['theme', 'spine', 'position', 'corner']} label="显示角落 position.corner">
            <Select options={[
              { value: 'bottom-left', label: 'bottom-left 左下' }, { value: 'bottom-right', label: 'bottom-right 右下' },
              { value: 'top-left', label: 'top-left 左上' }, { value: 'top-right', label: 'top-right 右上' },
            ]} />
          </Form.Item>
          <Form.Item name={['theme', 'spine', 'position', 'offsetX']} label="水平偏移 position.offsetX(px)"><InputNumber style={{ width: '100%' }} /></Form.Item>
          <Form.Item name={['theme', 'spine', 'position', 'offsetY']} label="垂直偏移 position.offsetY(px)"><InputNumber style={{ width: '100%' }} /></Form.Item>
          <Form.Item name={['theme', 'spine', 'size', 'width']} label="容器宽度 size.width(px)"><InputNumber min={20} max={1200} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name={['theme', 'spine', 'size', 'height']} label="容器高度 size.height(px)"><InputNumber min={20} max={1200} style={{ width: '100%' }} /></Form.Item>
        </Grid>
        <h4 style={{ margin: '8px 0' }}>交互配置 interactive</h4>
        <Grid>
          <SwitchItem name={['theme', 'spine', 'interactive', 'enabled']} label="启用交互功能 interactive.enabled" />
          <Form.Item name={['theme', 'spine', 'interactive', 'messageDisplayTime']} label="文字显示时长 messageDisplayTime(ms)"><InputNumber min={500} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name={['theme', 'spine', 'interactive', 'idleInterval']} label="待机动画切换间隔 idleInterval(ms)"><InputNumber min={1000} style={{ width: '100%' }} /></Form.Item>
        </Grid>
        <Form.Item name={['theme', 'spine', 'interactive', 'clickAnimations']} label="点击随机播放动画 clickAnimations（每行一个动画名）" {...linesProps}>
          <Input.TextArea rows={2} placeholder={'emoji_0\nemoji_1\nemoji_2'} />
        </Form.Item>
        <Form.Item name={['theme', 'spine', 'interactive', 'clickMessages']} label="点击随机显示消息 clickMessages（每行一条）" {...linesProps}>
          <Input.TextArea rows={2} placeholder={'你好呀！\n今天也要加油哦！'} />
        </Form.Item>
        <Form.Item name={['theme', 'spine', 'interactive', 'idleAnimations']} label="待机动画列表 idleAnimations（每行一个动画名）" {...linesProps}>
          <Input.TextArea rows={2} placeholder={'idle\nemoji_0'} />
        </Form.Item>
        <Grid>
          <SwitchItem name={['theme', 'spine', 'responsive', 'hideOnMobile']} label="移动端隐藏 responsive.hideOnMobile" />
          <Form.Item name={['theme', 'spine', 'responsive', 'mobileBreakpoint']} label="移动端断点 mobileBreakpoint(px)"><InputNumber min={320} max={2560} style={{ width: '100%' }} /></Form.Item>
        </Grid>
      </Card>
    </>
  );

  return [
    { key: 'effects', label: '特效设置（樱花）', node: effectsTab },
    { key: 'announcement', label: '公告', node: announcementTab },
    { key: 'footer-analytics', label: '页脚与统计', node: footerTab },
    { key: 'license', label: '许可证', node: licenseTab },
    { key: 'pio', label: 'Live2D / Spine 模型', node: pioTab },
  ];
}

function LicensePresetButton({ name, url }: { name: string; url: string }) {
  const form = Form.useFormInstance();
  return (
    <Button
      size="small"
      onClick={() => {
        form.setFieldValue(['theme', 'license', 'name'], name);
        form.setFieldValue(['theme', 'license', 'url'], url);
      }}
    >
      {name}
    </Button>
  );
}
