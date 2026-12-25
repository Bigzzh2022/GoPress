import type { ReactNode } from 'react';
import {
  Alert, AutoComplete, Button, Card, Form, Input, InputNumber, Select, Switch,
} from 'antd';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import type { CommentProvider } from '../../../types';
import { builtinFontDefinitions } from '../../../lib/module-mappers';
import { Grid, SwitchItem, httpUrlRule, imageRule, linkRule, linesProps } from './shared';
import type { TabDef } from './BasicGroupTabs';

const fontVarOptions = [
  { value: 'system', label: 'system（系统字体栈）' },
  ...builtinFontDefinitions.map((f) => ({ value: f.cssVariable, label: `${f.cssVariable}（${f.name}）` })),
];

function FontVarAutoComplete({ placeholder }: { placeholder?: string }) {
  return (
    <AutoComplete
      options={fontVarOptions}
      allowClear
      placeholder={placeholder || '留空继承全局字体，或选 --font-xxx 变量'}
      filterOption={(input, option) => String(option?.value ?? '').toLowerCase().includes(input.toLowerCase())}
    />
  );
}

export function featuresGroupTabs(): TabDef[] {
  const fontTab = (
    <>
      <Alert type="info" showIcon style={{ marginBottom: 16 }} message="字体运行时加载" description="支持 Google Fonts 与 Fontsource CDN 样式注入，以及本地字体文件 URL 通过 @font-face 加载（可将字体文件上传到媒体库后引用 /uploads/xxx.woff2）。构建期字符子集化（subsetFonts）属于 Astro 构建脚本能力，SPA 运行时不做字符裁剪，建议本地字体直接上传已压缩的 woff2 文件。" />
      <Grid>
        <SwitchItem name={['theme', 'font', 'enable']} label="启用自定义字体功能（enable）" />
        <Form.Item name={['theme', 'font', 'family']} label="兼容旧字段自定义 font-family 栈（可选）" extra="填写后优先于全局 selected 作为正文字体">
          <Input placeholder="'Noto Sans SC', sans-serif（可留空）" />
        </Form.Item>
      </Grid>
      <Form.Item name={['theme', 'font', 'selected']} label="全局选择字体 selected（CSS 变量名数组）" extra="选择 system 表示不加载自定义字体">
        <Select mode="tags" options={fontVarOptions} placeholder="选择或输入 --font-xxx" />
      </Form.Item>
      <Grid>
        <Form.Item name={['theme', 'font', 'bannerTitleFont']} label="横幅标题字体 bannerTitleFont"><FontVarAutoComplete placeholder="留空使用全局字体，如 --font-zen-maru-gothic" /></Form.Item>
        <Form.Item name={['theme', 'font', 'bannerSubtitleFont']} label="横幅副标题字体 bannerSubtitleFont"><FontVarAutoComplete placeholder="如 --font-inter" /></Form.Item>
        <Form.Item name={['theme', 'font', 'navbarTitleFont']} label="导航栏标题字体 navbarTitleFont"><FontVarAutoComplete placeholder="留空继承全局字体" /></Form.Item>
        <Form.Item name={['theme', 'font', 'codeFont']} label="代码块字体 codeFont"><FontVarAutoComplete placeholder="如 --font-jetbrains-mono" /></Form.Item>
      </Grid>

      <Card size="small" title="字体定义 fontsList（引用 CSS 变量）" className="settings-subcard">
        <Form.List name={['theme', 'font', 'fontsList']}>
          {(fields, { add, remove }) => (
            <>
              {fields.map((f) => (
                <Card size="small" key={f.key} style={{ marginBottom: 10 }}>
                  <Grid>
                    <Form.Item name={[f.name, 'name']} label="字体名称 name" rules={[{ required: true, message: '字体名称' }]}>
                      <Input placeholder="Noto Sans SC" />
                    </Form.Item>
                    <Form.Item name={[f.name, 'cssVariable']} label="CSS 变量 cssVariable" rules={[{ required: true, pattern: /^--[\w-]+$/, message: '需以 -- 开头，如 --font-noto' }]}>
                      <Input placeholder="--font-noto-sans-sc" />
                    </Form.Item>
                    <Form.Item name={[f.name, 'provider']} label="提供商 provider">
                      <Select options={['google', 'fontsource', 'local', 'bunny', 'fontshare', 'npm'].map((p) => ({ value: p, label: p }))} />
                    </Form.Item>
                    <Form.Item name={[f.name, 'src']} label="本地字体文件 URL（local 时填）" extra="provider 为 local 时生效，指向 .woff2 文件">
                      <Input placeholder="/uploads/my-font.woff2" />
                    </Form.Item>
                    <Form.Item name={[f.name, 'weights']} label="字重 weights"><Select mode="tags" options={['400', '500', '700'].map((w) => ({ value: w }))} /></Form.Item>
                    <Form.Item name={[f.name, 'fallbacks']} label="回退字体 fallbacks"><Select mode="tags" options={['sans-serif', 'serif', 'monospace'].map((w) => ({ value: w }))} /></Form.Item>
                  </Grid>
                  <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => remove(f.name)}>删除字体定义</Button>
                </Card>
              ))}
              <Button type="dashed" icon={<PlusOutlined />} onClick={() => add({ name: '', cssVariable: '--font-custom', provider: 'google', weights: ['400', '700'], styles: ['normal'], subsets: [], fallbacks: ['sans-serif'] })}>
                添加字体定义
              </Button>
            </>
          )}
        </Form.List>
      </Card>
    </>
  );

  const codeBlockTab = (
    <>
      <p className="settings-note">基于前端 highlight.js 着色实现代码主题配色，支持长代码折叠预览、语言角标和语言 Logo 徽标，保留一键复制按钮。</p>
      <Grid>
        <Form.Item name={['theme', 'code_block', 'lightTheme']} label="亮色代码主题 lightTheme">
          <AutoComplete options={['one-light', 'github-light'].map((v) => ({ value: v }))} placeholder="one-light" />
        </Form.Item>
        <Form.Item name={['theme', 'code_block', 'darkTheme']} label="暗色代码主题 darkTheme">
          <AutoComplete options={['one-dark-pro', 'github-dark', 'dracula', 'monokai'].map((v) => ({ value: v }))} placeholder="one-dark-pro" />
        </Form.Item>
      </Grid>
      <Card size="small" title="代码折叠 pluginCollapsible" className="settings-subcard" style={{ marginBottom: 16 }}>
        <Grid>
          <SwitchItem name={['theme', 'code_block', 'pluginCollapsible', 'enable']} label="启用代码折叠 pluginCollapsible.enable" />
          <SwitchItem name={['theme', 'code_block', 'pluginCollapsible', 'defaultCollapsed']} label="默认折叠长代码 defaultCollapsed" />
          <Form.Item name={['theme', 'code_block', 'pluginCollapsible', 'lineThreshold']} label="折叠阈值行数 lineThreshold" extra="超过此行数显示折叠按钮">
            <InputNumber min={1} max={500} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name={['theme', 'code_block', 'pluginCollapsible', 'previewLines']} label="折叠预览行数 previewLines">
            <InputNumber min={1} max={200} style={{ width: '100%' }} />
          </Form.Item>
        </Grid>
      </Card>
      <Card size="small" title="语言徽章与语言 Logo" className="settings-subcard">
        <Grid>
          <SwitchItem name={['theme', 'code_block', 'pluginLanguageBadge', 'enable']} label="显示语言名称徽章 pluginLanguageBadge.enable" />
          <SwitchItem name={['theme', 'code_block', 'pluginLanguageLogo', 'enable']} label="显示语言 Logo pluginLanguageLogo.enable" />
          <Form.Item name={['theme', 'code_block', 'pluginLanguageLogo', 'color']} label="Logo 颜色模式 color" extra="mono 单色、original 品牌色、theme 主题色，或 #RRGGBB">
            <AutoComplete options={['mono', 'original', 'theme'].map((v) => ({ value: v }))} placeholder="mono" />
          </Form.Item>
          <Form.Item name={['theme', 'code_block', 'pluginLanguageLogo', 'excludedLangs']} label="不显示 Logo 的语言 excludedLangs">
            <Select mode="tags" open={false} placeholder="例如 plaintext, text" />
          </Form.Item>
        </Grid>
      </Card>
    </>
  );

  const diagramsTab = (
    <>
      <Card size="small" title="Mermaid 图表配置（mermaidConfig）" className="settings-subcard" style={{ marginBottom: 16 }}>
        <p className="settings-note">在 Markdown 中使用 ```mermaid 代码围栏即可绘制流程图、时序图、类图、状态图、ER 图、甘特图、饼图、思维导图等。SPA 在浏览器端按需加载 Mermaid 渲染为内联 SVG（而非 Astro 构建期 merman WASM），随亮暗模式自动切换，解析失败自动降级显示原始代码。</p>
        <Grid>
          <SwitchItem name={['theme', 'mermaid', 'enable']} label="启用 Mermaid 渲染" extra="关闭后 mermaid 代码块按普通代码展示" />
          <Form.Item name={['theme', 'mermaid', 'lightTheme']} label="亮色模式主题 lightTheme">
            <Select options={['editor-light', 'gruvbox-light', 'ayu-light'].map((v) => ({ value: v }))} />
          </Form.Item>
          <Form.Item name={['theme', 'mermaid', 'darkTheme']} label="暗色模式主题 darkTheme">
            <Select options={['editor-dark', 'one-dark', 'gruvbox-dark', 'ayu-dark'].map((v) => ({ value: v }))} />
          </Form.Item>
        </Grid>
      </Card>

      <Card size="small" title="PlantUML 图表配置（plantumlConfig）" className="settings-subcard">
        <Grid>
          <SwitchItem name={['theme', 'plantuml', 'enable']} label="启用 PlantUML 渲染（enable）" extra="关闭后 plantuml 代码块退化为普通代码高亮" />
          <Form.Item name={['theme', 'plantuml', 'server']} label="PlantUML 服务地址 server" rules={[httpUrlRule]} extra="末尾带不带 / 均可，系统自动归一化；敏感架构图建议填自建服务">
            <Input placeholder="https://www.plantuml.com/plantuml" />
          </Form.Item>
          <Form.Item name={['theme', 'plantuml', 'lightTheme']} label="亮色注入主题 lightTheme" extra="留空不注入（!theme 名称）">
            <Input placeholder="留空表示不注入" />
          </Form.Item>
          <Form.Item name={['theme', 'plantuml', 'darkTheme']} label="暗色注入主题 darkTheme" extra="默认 cyborg；留空不注入">
            <Input placeholder="cyborg" />
          </Form.Item>
        </Grid>
        <p className="settings-note">主题注入规则：代码块中已显式包含 !theme 或 skinparam backgroundColor 时不重复注入；lightTheme 与 darkTheme 不同时自动按明暗模式切换两张图源；图片加载失败降级显示原始代码。</p>
      </Card>
    </>
  );

  const commentsTab = (
      <>
        <Alert
          type="info" showIcon style={{ marginBottom: 16 }}
          message="第三方评论系统（commentConfig）"
          description="支持 Waline、Twikoo、Giscus、Disqus 与 Artalk。评论数据与审核由第三方服务负责；关闭「启用评论」或提供方选 none 时不渲染评论区。文章 frontmatter comment:false 可单独关闭单篇；加密文章在解锁前始终隐藏评论区。"
        />
        <CommentFields />
      </>
  );

  const articleTab = (
    <>
      <Card size="small" title="封面图片配置（coverImageConfig）" className="settings-subcard" style={{ marginBottom: 16 }}>
        <Grid>
          <SwitchItem name={['theme', 'cover_image', 'enableInPost']} label="在文章详情页显示封面（enableInPost）" />
          <SwitchItem name={['theme', 'cover_image', 'enableInPostOverlay']} label="标题与元数据叠加在封面上（enableInPostOverlay）" extra="关闭后使用传统布局（标题在上封面在下）" />
          <SwitchItem name={['theme', 'cover_image', 'showLoading']} label="封面显示加载动画（showLoading）" />
        </Grid>
        <h4 style={{ margin: '12px 0 8px' }}>随机封面图（randomCoverImage：文章封面填 api 时生效）</h4>
        <Grid>
          <SwitchItem name={['theme', 'cover_image', 'randomCoverImage', 'enable']} label="启用随机封面 API 列表" />
          <Form.Item name={['theme', 'cover_image', 'randomCoverImage', 'fallback']} label="回退图片 fallback" rules={[imageRule]} extra="所有随机 API 均失败或留空时使用此图">
            <Input placeholder="/uploads/default-cover.jpg" />
          </Form.Item>
        </Grid>
        <Form.Item name={['theme', 'cover_image', 'randomCoverImage', 'apis']} label="随机图 API 列表 randomCoverImage.apis（每行一个）" {...linesProps}>
          <Input.TextArea rows={3} placeholder="https://t.alcy.cc/pc" />
        </Form.Item>
      </Card>

      <Card size="small" title="沉浸阅读（post.immersiveReading）" className="settings-subcard" style={{ marginBottom: 16 }}>
        <Grid>
          <SwitchItem name={['theme', 'immersive_reading', 'enable']} label="沉浸阅读总开关 enable" extra="开启后桌面端（≥1024px）文章右下角显示进入按钮" />
          <SwitchItem name={['theme', 'immersive_reading', 'defaultOn']} label="进入文章默认开启 defaultOn" />
          <SwitchItem name={['theme', 'immersive_reading', 'tocEnabled']} label="沉浸模式中显示目录 tocEnabled" />
          <Form.Item name={['theme', 'immersive_reading', 'tocPosition']} label="目录栏位置 tocPosition">
            <Select options={[{ value: 'left', label: 'left 左侧' }, { value: 'right', label: 'right 右侧' }]} />
          </Form.Item>
        </Grid>
      </Card>

      <Card size="small" title="文章详情与元信息开关（siteConfig.post）" className="settings-subcard" style={{ marginBottom: 16 }}>
        <Grid>
          <SwitchItem name={['theme', 'post_navigation']} label="上一篇 / 下一篇导航 postNavigation" />
          <SwitchItem name={['theme', 'related_posts']} label="相关文章推荐 relatedPosts" />
          <SwitchItem name={['theme', 'share']} label="分享按钮 share" />
          <SwitchItem name={['theme', 'features', 'toc']} label="文章目录 TOC" />
          <SwitchItem name={['theme', 'show_last_modified']} label="显示上次编辑卡片 showLastModified" extra="配合下方过期阈值天数" />
          <Form.Item name={['theme', 'outdated_threshold']} label="文章过期阈值天数 outdatedThreshold" extra="距上次编辑超过该天数才显示编辑卡片">
            <InputNumber min={0} max={3650} precision={0} style={{ width: '100%' }} />
          </Form.Item>
          <SwitchItem name={['theme', 'random_posts']} label="随机文章推荐 randomPosts" />
          <SwitchItem name={['theme', 'generate_og_images']} label="生成分享 OG 图片 generateOgImages" extra="SPA 版使用后端实时生成 SVG 分享卡（不增加前端构建耗时）" />
        </Grid>
      </Card>

      <Card size="small" title="文章列表布局 postListLayout（含 meta / stats / grid）" className="settings-subcard">
        <Grid>
          <Form.Item name={['theme', 'posts_per_page']} label="每页文章数 postsPerPage"><InputNumber min={1} max={50} style={{ width: '100%' }} /></Form.Item>
          <Form.Item name={['theme', 'post_list', 'mode']} label="默认布局 defaultMode">
            <Select options={[{ value: 'list', label: 'list 列表模式' }, { value: 'grid', label: 'grid 网格模式' }]} />
          </Form.Item>
          <Form.Item name={['theme', 'post_list', 'mobile_mode']} label="移动端默认布局 mobileDefaultMode">
            <Select options={[{ value: '', label: '跟随 defaultMode' }, { value: 'list', label: 'list 列表' }, { value: 'grid', label: 'grid 网格' }]} />
          </Form.Item>
          <Form.Item name={['theme', 'post_list', 'cover_position']} label="列表封面位置 coverPosition" extra="网格模式封面固定在卡片顶部不受影响">
            <Select options={[{ value: 'right', label: 'right 右侧' }, { value: 'left', label: 'left 左侧' }]} />
          </Form.Item>
          <Form.Item name={['theme', 'post_list', 'description_lines']} label="简介显示行数 descriptionLines" extra="0 表示不截断">
            <InputNumber min={0} max={10} precision={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name={['theme', 'post_list', 'tag_count']} label="标签数量 tagCount" extra="0 表示不限制；超出显示 +N">
            <InputNumber min={0} max={20} precision={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name={['theme', 'post_list', 'tags_position']} label="标签位置 tagsPosition" extra="bottom 时标签替换底部 stats 显示">
            <Select options={[{ value: 'meta', label: 'meta — 标题下元数据区' }, { value: 'bottom', label: 'bottom — 卡片底部' }]} />
          </Form.Item>
          <Form.Item name={['theme', 'post_list', 'tags_bottom_style']} label="底部标签样式 tagsBottomStyle" extra="仅 tagsPosition=bottom 时生效">
            <Select options={[{ value: 'chip', label: 'chip — 带底色按钮' }, { value: 'text', label: 'text — 无底色纯文字' }]} />
          </Form.Item>
        </Grid>

        <Grid>
          <SwitchItem name={['theme', 'post_list', 'show_cover']} label="显示封面" />
          <SwitchItem name={['theme', 'post_list', 'show_stats']} label="显示底部统计栏（tagsPosition 非 bottom 时）" />
          <SwitchItem name={['theme', 'post_list', 'show_stats_icons']} label="统计显示图标 showStatsIcons" />
          <SwitchItem name={['theme', 'post_list', 'masonry']} label="网格瀑布流 grid.masonry" />
          <Form.Item name={['theme', 'post_list', 'column_width']} label="网格最小列宽 grid.columnWidth(px)"><InputNumber min={160} max={800} style={{ width: '100%' }} /></Form.Item>
          <SwitchItem name={['theme', 'post_list', 'cover_full_width']} label="网格封面贴边撑满 grid.coverFullWidth" />
        </Grid>

        <Grid>
          <h4 style={{ margin: '4px 0', width: '100%' }}>meta 元数据行显示控制</h4>
          <SwitchItem name={['theme', 'post_list', 'show_published']} label="显示发布日期 meta.showPublished" />
          <SwitchItem name={['theme', 'post_list', 'show_category']} label="显示分类 meta.showCategory" />
          <SwitchItem name={['theme', 'post_list', 'show_tags']} label="显示标签 meta.showTags" />
          <SwitchItem name={['theme', 'post_list', 'meta_show_words']} label="显示字数 meta.showWords" />
        </Grid>
        <Grid>
          <h4 style={{ margin: '4px 0', width: '100%' }}>stats 底部统计显示控制</h4>
          <SwitchItem name={['theme', 'post_list', 'stats_show_published']} label="显示日期 stats.showPublished" />
          <SwitchItem name={['theme', 'post_list', 'show_words']} label="显示字数 stats.showWords" />
          <SwitchItem name={['theme', 'post_list', 'show_reading_time']} label="显示阅读时间 stats.showReadingTime" />
          <SwitchItem name={['theme', 'fold_article']} label="归档默认折叠往年 foldArticle" />
        </Grid>
      </Card>
    </>
  );

  const musicTab = (
    <>
      <p className="settings-note">支持 Meting 在线音乐平台 API 与本地音乐列表两种模式。导航栏入口与侧边栏组件共享同一个音频播放器状态；可在导航栏弹层或侧边栏卡片中播放/切歌、调节音量与模式、同步滚动 LRC 歌词。</p>
      <Grid>
        <SwitchItem name={['theme', 'music', 'showInNavbar']} label="在导航栏显示播放器入口 showInNavbar" />
        <SwitchItem name={['theme', 'music', 'showInSidebar']} label="在侧边栏显示播放器组件 showInSidebar" />
        <Form.Item name={['theme', 'music', 'mode']} label="使用模式 mode">
          <Select options={[{ value: 'meting', label: 'meting — Meting 在线音乐' }, { value: 'local', label: 'local — 本地音乐列表' }]} />
        </Form.Item>
        <Form.Item name={['theme', 'music', 'playMode']} label="播放模式 playMode">
          <Select options={[{ value: 'list', label: 'list 列表循环' }, { value: 'one', label: 'one 单曲循环' }, { value: 'random', label: 'random 随机播放' }]} />
        </Form.Item>
        <Form.Item name={['theme', 'music', 'volume']} label="默认音量 volume（0-1）"><InputNumber min={0} max={1} step={0.05} style={{ width: '100%' }} /></Form.Item>
        <SwitchItem name={['theme', 'music', 'showLyrics']} label="显示歌词 showLyrics" />
      </Grid>

      <Card size="small" title="Meting API 模式（mode = meting）" className="settings-subcard" style={{ marginBottom: 16 }}>
        <Form.Item name={['theme', 'music', 'meting', 'api']} label="Meting API 模板地址 api" extra="支持 :server、:type、:id、:r、:auth 占位符" rules={[httpUrlRule]}>
          <Input placeholder="https://api.i-meto.com/meting/api?server=:server&type=:type&id=:id&r=:r" />
        </Form.Item>
        <Grid>
          <Form.Item name={['theme', 'music', 'meting', 'server']} label="音乐平台 server">
            <Select options={['netease', 'tencent', 'kugou', 'xiami', 'baidu'].map((s) => ({ value: s }))} />
          </Form.Item>
          <Form.Item name={['theme', 'music', 'meting', 'type']} label="类型 type">
            <Select options={['song', 'playlist', 'album', 'search', 'artist'].map((s) => ({ value: s }))} />
          </Form.Item>
          <Form.Item name={['theme', 'music', 'meting', 'id']} label="歌单/专辑/单曲 ID 或搜索关键词 id">
            <Input placeholder="10046455237" />
          </Form.Item>
          <Form.Item name={['theme', 'music', 'meting', 'auth']} label="认证 token auth（可选）"><Input placeholder="留空不使用" /></Form.Item>
        </Grid>
        <Form.Item name={['theme', 'music', 'meting', 'fallbackApis']} label="备用 API 列表 fallbackApis（每行一个，主 API 失败时依次尝试）" {...linesProps}>
          <Input.TextArea rows={2} placeholder="https://api.injahow.cn/meting/?server=:server&type=:type&id=:id" />
        </Form.Item>
      </Card>

      <Card size="small" title="本地音乐列表 local.playlist（mode = local）" className="settings-subcard">
        <Form.List name={['theme', 'music', 'local', 'playlist']}>
          {(fields, { add, remove }) => (
            <>
              {fields.map((f) => (
                <Card size="small" key={f.key} style={{ marginBottom: 10, background: '#fafbfa' }}>
                  <Grid>
                    <Form.Item name={[f.name, 'name']} label="歌曲名称 name" rules={[{ required: true, message: '必填' }]}><Input /></Form.Item>
                    <Form.Item name={[f.name, 'artist']} label="艺术家 artist" rules={[{ required: true, message: '必填' }]}><Input /></Form.Item>
                    <Form.Item name={[f.name, 'url']} label="音乐文件地址 url" rules={[{ required: true, message: '必填' }, linkRule]}><Input placeholder="/uploads/song.mp3 或 https://..." /></Form.Item>
                    <Form.Item name={[f.name, 'cover']} label="封面图片 cover" rules={[imageRule]}><Input placeholder="可选" /></Form.Item>
                  </Grid>
                  <Form.Item name={[f.name, 'lrc']} label="歌词 lrc（支持 LRC 文件地址或直接写入歌词文本）" style={{ marginBottom: 4 }}>
                    <Input.TextArea rows={2} placeholder="[00:10.00]第一句歌词&#10;[00:15.00]第二句歌词  —— 或 /uploads/song.lrc" />
                  </Form.Item>
                  <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => remove(f.name)}>删除歌曲</Button>
                </Card>
              ))}
              <Button type="dashed" icon={<PlusOutlined />} onClick={() => add({ name: '', artist: '', url: '', cover: '', lrc: '' })}>添加歌曲</Button>
            </>
          )}
        </Form.List>
      </Card>
    </>
  );

  return [
    { key: 'font', label: '字体', node: fontTab },
    { key: 'code-block', label: '代码块', node: codeBlockTab },
    { key: 'diagrams', label: 'Mermaid 与 PlantUML', node: diagramsTab },
    { key: 'comments', label: '评论系统', node: commentsTab },
    { key: 'article', label: '封面与阅读功能', node: articleTab },
    { key: 'music', label: '音乐播放器', node: musicTab },
  ];
}

function CommentFields() {
  const form = Form.useFormInstance();
  const provider = (Form.useWatch(['comments', 'provider'], form) ?? 'none') as CommentProvider;

  return (
    <>
      <Grid>
        <Form.Item name={['comments', 'enabled']} label="启用评论" valuePropName="checked">
          <Switch checkedChildren="启用" unCheckedChildren="关闭" />
        </Form.Item>
        <Form.Item name={['comments', 'provider']} label="评论类型 type / provider" rules={[{ required: true }]}>
          <Select options={[
            { value: 'none', label: 'none — 不启用评论' },
            { value: 'waline', label: 'waline — Waline' },
            { value: 'twikoo', label: 'twikoo — Twikoo' },
            { value: 'giscus', label: 'giscus — Giscus（GitHub Discussions）' },
            { value: 'disqus', label: 'disqus — Disqus' },
            { value: 'artalk', label: 'artalk — Artalk（自托管）' },
          ]} />
        </Form.Item>
      </Grid>

      {provider === 'waline' && (
        <Card size="small" title="Waline 配置" className="settings-subcard">
          <Grid>
            <Form.Item name={['comments', 'waline', 'serverURL']} label="Waline 服务地址 serverURL" rules={[{ required: true, message: '请输入 Waline 服务地址' }, linkRule]}>
              <Input placeholder="https://waline.example.com" />
            </Form.Item>
            <Form.Item name={['comments', 'waline', 'lang']} label="语言 lang"><Input placeholder="zh-CN" /></Form.Item>
            <Form.Item name={['comments', 'waline', 'login']} label="登录模式 login">
              <Select options={[
                { value: 'enable', label: 'enable — 允许匿名和登录' },
                { value: 'force', label: 'force — 强制登录' },
                { value: 'disable', label: 'disable — 仅匿名' },
              ]} />
            </Form.Item>
            <SwitchItem name={['comments', 'waline', 'visitorCount']} label="启用访问量统计 visitorCount" />
          </Grid>
          <Form.Item name={['comments', 'waline', 'emoji']} label="自定义表情包地址列表 emoji（每行一个）" {...linesProps}>
            <Input.TextArea rows={3} placeholder="https://unpkg.com/@waline/emojis@1.4.0/weibo" />
          </Form.Item>
        </Card>
      )}

      {provider === 'twikoo' && (
        <Card size="small" title="Twikoo 配置" className="settings-subcard">
          <Grid>
            <Form.Item name={['comments', 'twikoo', 'envId']} label="Twikoo envId 或后端地址" rules={[{ required: true, message: '请输入 Twikoo 环境 ID 或地址' }]}>
              <Input placeholder="https://twikoo.example.com 或 envId" />
            </Form.Item>
            <Form.Item name={['comments', 'twikoo', 'lang']} label="语言 lang"><Input placeholder="zh-CN" /></Form.Item>
            <Form.Item name={['comments', 'twikoo', 'jsUrl']} label="Twikoo JS 地址 jsUrl" extra="支持国内 npm Mirror 或 jsDelivr CDN">
              <Input placeholder="https://cdn.jsdelivr.net/npm/twikoo@1.7.9/dist/twikoo.min.js" />
            </Form.Item>
            <Form.Item name={['comments', 'twikoo', 'cssUrl']} label="自定义 CSS cssUrl（留空不加载）">
              <Input placeholder="留空则不加载额外样式" />
            </Form.Item>
          </Grid>
          <SwitchItem name={['comments', 'twikoo', 'visitorCount']} label="启用访问量统计 visitorCount" />
        </Card>
      )}

      {provider === 'artalk' && (
        <Card size="small" title="Artalk 配置" className="settings-subcard">
          <Grid>
            <Form.Item name={['comments', 'artalk', 'server']} label="Artalk 后端地址 server" rules={[{ required: true, message: '请输入 Artalk 后端地址' }, linkRule]}>
              <Input placeholder="https://artalk.example.com/" />
            </Form.Item>
            <Form.Item name={['comments', 'artalk', 'locale']} label="语言 locale"><Input placeholder="zh-CN" /></Form.Item>
            <Form.Item name={['comments', 'artalk', 'jsUrl']} label="自定义 Artalk JS jsUrl（可选）" rules={[httpUrlRule]}>
              <Input placeholder="默认 https://cdn.jsdelivr.net/npm/artalk@2/dist/Artalk.js" />
            </Form.Item>
            <Form.Item name={['comments', 'artalk', 'cssUrl']} label="自定义 Artalk CSS cssUrl（可选）">
              <Input placeholder="默认 https://cdn.jsdelivr.net/npm/artalk@2/dist/Artalk.css" />
            </Form.Item>
          </Grid>
          <SwitchItem name={['comments', 'artalk', 'visitorCount']} label="启用访问量统计 visitorCount" />
        </Card>
      )}

      {provider === 'giscus' && (
        <div className="settings-grid">
          <Form.Item name={['comments', 'giscus', 'repo']} label="仓库 repo（owner/repo）" rules={[{ required: true }]}><Input placeholder="owner/repo" /></Form.Item>
          <Form.Item name={['comments', 'giscus', 'repoId']} label="仓库 ID repoId" rules={[{ required: true }]}><Input placeholder="R_kgDO..." /></Form.Item>
          <Form.Item name={['comments', 'giscus', 'category']} label="分类 category" rules={[{ required: true }]}><Input placeholder="General" /></Form.Item>
          <Form.Item name={['comments', 'giscus', 'categoryId']} label="分类 ID categoryId" rules={[{ required: true }]}><Input placeholder="DIC_kwDO..." /></Form.Item>
          <Form.Item name={['comments', 'giscus', 'mapping']} label="映射方式 mapping">
            <Select options={['pathname', 'url', 'title', 'og:title', 'specific'].map((v) => ({ value: v }))} />
          </Form.Item>
          <Form.Item name={['comments', 'giscus', 'strict']} label="严格模式 strict">
            <Select options={[{ value: '0', label: '0（关闭）' }, { value: '1', label: '1（开启）' }]} />
          </Form.Item>
          <Form.Item name={['comments', 'giscus', 'reactionsEnabled']} label="是否启用反应 reactionsEnabled">
            <Select options={[{ value: '1', label: '1（启用）' }, { value: '0', label: '0（关闭）' }]} />
          </Form.Item>
          <Form.Item name={['comments', 'giscus', 'emitMetadata']} label="发送元数据 emitMetadata">
            <Select options={[{ value: '0', label: '0（不发送）' }, { value: '1', label: '1（发送）' }]} />
          </Form.Item>
          <Form.Item name={['comments', 'giscus', 'inputPosition']} label="输入框位置 inputPosition">
            <Select options={[{ value: 'bottom', label: 'bottom 底部' }, { value: 'top', label: 'top 顶部' }]} />
          </Form.Item>
          <Form.Item name={['comments', 'giscus', 'lang']} label="语言 lang"><Input placeholder="zh-CN" /></Form.Item>
          <Form.Item name={['comments', 'giscus', 'loading']} label="加载方式 loading">
            <Select options={[{ value: 'lazy', label: 'lazy 懒加载' }, { value: 'eager', label: 'eager 立即加载' }]} />
          </Form.Item>
        </div>
      )}

      {provider === 'disqus' && (
        <Form.Item name={['comments', 'disqus', 'shortname']} label="Disqus shortname" rules={[{ required: true, message: '请输入 Disqus shortname' }]}>
          <Input placeholder="your-shortname" />
        </Form.Item>
      )}
    </>
  );
}
