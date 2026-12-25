package api

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/mail"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"firefly/internal/response"
)

type configModule struct {
	Key     string
	Title   string
	Group   string
	Default map[string]any
}

const defaultAboutMarkdown = `## 关于这个站点

这是一个使用 Go、React 与 SQLite 构建的博客。公开阅读站点采用 Firefly 主题的视觉语言：横幅壁纸、玻璃拟态导航栏、个人资料侧栏、卡片式文章列表，以及覆盖归档、分类、标签和搜索的阅读路径。

## 我在做什么

- 用 Go 构建可维护的后端服务，关注边界、可观测性与失败处理。
- 把前端当作产品来打磨，重视可访问性、响应式与阅读体验。
- 持续写作与复盘，让经验可以被检索、被讨论，也被时间检验。`

func defaultNavLinks() []any {
	return []any{
		map[string]any{"name": "主页", "url": "/", "icon": "home", "external": false},
		map[string]any{
			"name": "文章", "url": "#", "icon": "article", "external": false,
			"children": []any{
				map[string]any{"name": "归档", "url": "/archive", "icon": "archive", "external": false, "pageKey": "archive"},
				map[string]any{"name": "分类", "url": "/categories", "icon": "folder", "external": false, "pageKey": "categories"},
				map[string]any{"name": "标签", "url": "/tags", "icon": "tag", "external": false, "pageKey": "tags"},
				map[string]any{"name": "系列", "url": "/series", "icon": "list", "external": false, "pageKey": "series"},
			},
		},
		map[string]any{
			"name": "社交", "url": "#", "icon": "link", "external": false,
			"children": []any{
				map[string]any{"name": "友链", "url": "/friends", "icon": "link", "external": false, "pageKey": "friends"},
				map[string]any{"name": "留言板", "url": "/guestbook", "icon": "message", "external": false, "pageKey": "guestbook"},
				map[string]any{"name": "打赏", "url": "/sponsor", "icon": "heart", "external": false, "pageKey": "sponsor"},
			},
		},
		map[string]any{
			"name": "我的", "url": "#", "icon": "user", "external": false,
			"children": []any{
				map[string]any{"name": "相册", "url": "/gallery", "icon": "image", "external": false, "pageKey": "gallery"},
				map[string]any{"name": "动态", "url": "/dynamic", "icon": "clock", "external": false, "pageKey": "dynamic"},
				map[string]any{"name": "番组计划", "url": "/bangumi", "icon": "tv", "external": false, "pageKey": "bangumi"},
				map[string]any{"name": "书签导航", "url": "/booknav", "icon": "bookmark", "external": false, "pageKey": "booknav"},
			},
		},
		map[string]any{
			"name": "关于", "url": "#", "icon": "info", "external": false,
			"children": []any{
				map[string]any{"name": "关于我", "url": "/about", "icon": "info", "external": false, "pageKey": "about"},
				map[string]any{"name": "项目", "url": "/projects", "icon": "code", "external": false, "pageKey": "projects"},
				map[string]any{"name": "全部文章", "url": "/posts", "icon": "article", "external": false},
			},
		},
	}
}

func defaultSocialLinks() []any {
	return []any{
		map[string]any{"name": "Email", "icon": "mail", "url": "mailto:", "showName": false},
		map[string]any{"name": "RSS", "icon": "rss", "url": "/rss", "showName": false},
	}
}

func widgetDefaults(items [][3]any) []any {
	result := make([]any, 0, len(items))
	for _, item := range items {
		result = append(result, map[string]any{
			"type": item[0], "enable": item[1], "collapseThreshold": item[2], "hideOnPostPage": false,
		})
	}
	return result
}

func defaultWallpapers(kind string) []any {
	result := make([]any, 0, 6)
	for i := 1; i <= 6; i++ {
		result = append(result, "/firefly/wallpaper/"+kind+strconv.Itoa(i)+".avif")
	}
	return result
}

func defaultMobileWallpapers() []any {
	result := make([]any, 0, 6)
	for i := 1; i <= 6; i++ {
		result = append(result, "/firefly/mobile/m"+strconv.Itoa(i)+".avif")
	}
	return result
}

// configModules 保留原有配置 key 以兼容已保存的 SQLite overlay；新后台通过 /admin/site/settings 集中读写。
var configModules = []configModule{
	{"site", "站点配置", "基础配置", map[string]any{
		"title": "Firefly", "subtitle": "清新美观的博客主题", "description": "", "siteURL": "", "startDate": "", "lang": "zh-CN",
		"footerText": "", "aboutContent": defaultAboutMarkdown, "copyrightName": "", "poweredBy": "Powered by GoPress & Firefly",
		"keywords": []any{}, "timezone": "Asia/Shanghai", "favicons": []any{}, "footerHtml": "", "guestbookContent": "",
		"rehypeCallouts": map[string]any{"theme": "github", "enablePythonMarkdownAdmonitions": false},
	}},
	{"profile", "个人资料", "基础配置", map[string]any{"name": "Firefly", "bio": "你好，我是 Firefly", "avatar": "", "email": "", "links": defaultSocialLinks()}},
	{"navbar", "导航栏", "基础配置", map[string]any{
		"title": "", "logo": "/firefly/logo-light.png", "favicon": "/favicon.svg", "links": defaultNavLinks(),
		"logoDark": "", "logoType": "image", "logoAlt": "", "widthFull": false, "menuAlign": "center",
		"followTheme": false, "navbarMode": "dynamic",
	}},
	{"sidebar", "侧边栏", "基础配置", map[string]any{
		"enable": true, "position": "both", "tabletSidebar": "left", "hideOnPostPage": false, "noSidebarContentWidth": 0,
		"components": []any{},
		"left": widgetDefaults([][3]any{
			{"profile", true, 0}, {"announcement", true, 0}, {"categories", true, 5}, {"tags", true, 10},
		}),
		"right": widgetDefaults([][3]any{{"stats", true, 0}, {"site_info", true, 0}}),
		"mobile": widgetDefaults([][3]any{
			{"profile", true, 0}, {"announcement", true, 0}, {"categories", true, 5}, {"tags", true, 10}, {"stats", true, 0},
		}),
	}},
	{"backgroundWallpaper", "背景壁纸", "基础配置", map[string]any{
		"enable": true, "mode": "banner", "desktop": defaultWallpapers("d"), "mobile": defaultMobileWallpapers(),
		"dimOpacity": 0.2, "title": "",
		"subtitles":  []any{"记录代码、系统与工程实践", "保持好奇，持续构建", "把经验写下来，让时间检验"},
		"typewriter": true, "interval": 5000, "transition": "fade",
		"playerEnable": false, "playerUrl": []any{}, "playerMode": "order",
		"homeTextEnable": true, "titleSize": "3.8rem", "subtitleSize": "1.5rem",
		"typewriterSpeed": 100, "typewriterDeleteSpeed": 50, "typewriterPauseTime": 2000,
		"linksEnable": true, "links": defaultSocialLinks(), "carouselEnable": false,
		"position": "0% 20%", "postInfoMode": "description",
		"navbarTransparentMode": "semi", "navbarBlur": 6,
		"fullscreenLayout": "classic", "fullscreenPosition": "center", "fullscreenTransparentMode": "semifull", "fullscreenBlur": 6,
		"blurRampDesktop": true, "blurRampMobile": true,
		"wavesDesktop": true, "wavesMobile": true, "gradientDesktop": true, "gradientMobile": true, "gradientHeight": "15vh",
		"overlayZIndex": -1, "overlayOpacity": 0.8, "overlayBlur": 10, "overlayCardOpacity": 0.5,
	}},
	{"announcement", "公告", "扩展功能", map[string]any{
		"enable": false, "title": "", "content": "", "icon": "", "type": "", "closable": true,
		"linkEnabled": false, "linkText": "了解更多", "linkUrl": "/about", "external": false,
	}},
	{"displaySettings", "显示设置", "基础配置", map[string]any{
		"theme": "system", "hue": 165, "postsPerPage": 8, "pageWidth": 100, "cardBorder": true, "cardFollowTheme": false,
		"categoryBar": true, "categoryStyle": "rectangle", "tagStyle": "pill", "foldArticle": true,
		"postNavigation": true, "relatedPosts": true, "share": true,
		"showLastModified": true, "outdatedThreshold": 30, "randomPosts": true, "generateOgImages": false,
		"postList": map[string]any{
			"mode": "list", "mobileMode": "", "coverPosition": "right", "descriptionLines": 2, "showCover": true,
			"showPublished": true, "showCategory": true, "showTags": true, "tagCount": 3,
			"showStats": true, "showWords": true, "showReadingTime": true, "metaShowWords": false, "statsShowPublished": false,
			"showStatsIcons": true, "tagsPosition": "meta", "tagsBottomStyle": "chip",
			"masonry": false, "columnWidth": 320, "coverFullWidth": false,
		},
		"immersiveReading": map[string]any{"enable": true, "defaultOn": false, "tocEnabled": true, "tocPosition": "left"},
		"panel": map[string]any{
			"enable": false, "themeColorSwitchable": true, "layoutSwitchable": true,
			"cardBorderSwitchable": true, "cardFollowThemeSwitchable": true,
			"wallpaperModeSwitchable": false, "fullscreenLayoutSwitchable": true, "wavesSwitchable": true,
			"gradientSwitchable": true, "bannerTitleSwitchable": true, "bannerCarouselSwitchable": true,
			"overlayOpacitySwitchable": true, "overlayBlurSwitchable": true, "overlayCardOpacitySwitchable": true,
			"sakuraSwitchable": true,
		},
	}},
	{"features", "页面与阅读功能", "基础配置", map[string]any{
		"search": true, "archive": true, "categories": true, "tags": true, "about": true, "toc": true,
		"friends": true, "sponsor": true, "guestbook": true, "bangumi": true, "vndb": true, "gallery": true,
		"bilibili": true, "dynamic": true, "booknav": true, "mal": true, "projects": true, "series": true,
	}},

	// 功能配置模块
	{"font", "字体", "功能配置", map[string]any{
		"enable": true, "family": "", "selected": []any{"system"},
		"bannerTitleFont": "", "bannerSubtitleFont": "", "navbarTitleFont": "", "codeFont": "", "fontsList": []any{},
	}},
	{"expressiveCode", "代码块", "功能配置", map[string]any{
		"theme": "github-dark", "darkTheme": "one-dark-pro", "lightTheme": "one-light",
		"pluginCollapsible":   map[string]any{"enable": true, "lineThreshold": 15, "previewLines": 8, "defaultCollapsed": true},
		"pluginLanguageBadge": map[string]any{"enable": false},
		"pluginLanguageLogo":  map[string]any{"enable": false, "color": "mono", "excludedLangs": []any{}},
	}},
	{"comment", "评论", "功能配置", map[string]any{
		"provider": "none", "type": "none", "enabled": false,
		"waline": nil, "twikoo": nil, "giscus": nil, "disqus": nil, "artalk": nil,
	}},
	{"coverImage", "封面图", "功能配置", map[string]any{
		"enable": true, "mode": "banner", "enableInPost": true, "enableInPostOverlay": true, "showLoading": false,
		"randomCoverImage": map[string]any{"enable": false, "apis": []any{}, "fallback": ""},
	}},
	{"musicPlayer", "音乐播放器", "功能配置", map[string]any{
		"showInNavbar": true, "showInSidebar": true, "mode": "meting", "autoplay": false,
		"volume": 0.7, "playMode": "list", "showLyrics": true,
		"meting": map[string]any{
			"api":    "https://api.i-meto.com/meting/api?server=:server&type=:type&id=:id&r=:r",
			"server": "netease", "type": "playlist", "id": "", "auth": "", "fallbackApis": []any{},
		},
		"local":         map[string]any{"playlist": []any{}},
		"localPlaylist": nil,
	}},
	{"mermaid", "Mermaid 图表", "功能配置", map[string]any{
		"enable": true, "lightTheme": "editor-light", "darkTheme": "editor-dark",
	}},
	{"plantuml", "PlantUML 图表", "功能配置", map[string]any{
		"enable": true, "server": "https://www.plantuml.com/plantuml", "lightTheme": "", "darkTheme": "cyborg",
	}},

	// 页面配置模块
	{"dynamic", "动态页面", "页面配置", map[string]any{
		"enable": true, "title": "", "description": "", "profileUrl": "/about", "showComment": true,
		"itemsPerPage": 20, "apiUrl": "/api/dynamic.json",
		"memos": map[string]any{"enable": false, "apiUrl": "https://memos.example.com", "parent": "users/your-username"},
	}},
	{"friends", "友链", "页面配置", map[string]any{
		"enable": true, "title": "", "description": "", "showCustomContent": true, "customContent": "",
		"showComment": true, "randomizeSort": false,
	}},
	{"gallery", "相册", "页面配置", map[string]any{
		"enable": true, "title": "", "description": "", "columnWidth": 240, "albums": []any{},
	}},
	{"sponsor", "打赏", "页面配置", map[string]any{
		"enable": false, "title": "", "description": "", "usage": "",
		"showSponsorsList": true, "showComment": true, "showButtonInPost": true,
		"methods": []any{}, "sponsors": []any{},
	}},
	{"bilibili", "哔哩哔哩", "页面配置", map[string]any{
		"uid": "", "apiUrl": "https://api.bilibili.com",
	}},
	{"bangumi", "番组计划", "页面配置", map[string]any{
		"userId": "", "mode": "dynamic", "apiUrl": "https://api.bangumi.one", "subjectBaseUrl": "https://bangumi.one/subject/",
		"categoryOrder": []any{"anime", "book", "music", "game"}, "nsfw": "off",
	}},
	{"vndb", "VNDB", "页面配置", map[string]any{
		"userId": "", "mode": "static", "downloadCovers": false, "apiUrl": "https://api.vndb.org/kana",
		"vnBaseUrl": "https://vndb.org/", "apiToken": "", "nsfw": "blur",
	}},
	{"mal", "MyAnimeList", "页面配置", map[string]any{
		"username": "", "clientId": "", "apiUrl": "https://api.myanimelist.net/v2",
		"animeBaseUrl": "https://myanimelist.net/anime/", "mangaBaseUrl": "https://myanimelist.net/manga/", "nsfw": "off",
	}},
	{"booknav", "书签导航", "页面配置", map[string]any{
		"enable": false, "items": []any{}, "title": "", "description": "",
		"favicon": map[string]any{"enabled": true, "api": "https://a.favicon.im/{domain}"},
		"groups":  []any{},
	}},
	{"projects", "项目页面", "页面配置", map[string]any{
		"title": "", "description": "",
	}},

	// 扩展功能模块
	{"license", "许可协议", "扩展功能", map[string]any{"enable": true, "name": "CC BY-NC-SA 4.0", "url": "https://creativecommons.org/licenses/by-nc-sa/4.0/"}},
	{"sakura", "樱花特效", "扩展功能", map[string]any{
		"enable": false, "sakuraNum": 21, "limitTimes": -1, "zIndex": 100,
		"size":    map[string]any{"min": 0.5, "max": 1.1},
		"opacity": map[string]any{"min": 0.3, "max": 0.9},
		"speed": map[string]any{
			"horizontal": map[string]any{"min": -1.7, "max": -1.2},
			"vertical":   map[string]any{"min": 1.5, "max": 2.2},
			"rotation":   0.03, "fadeSpeed": 0.03,
		},
	}},
	{"analytics", "统计分析", "扩展功能", map[string]any{
		"enable": false, "provider": "",
		"googleAnalyticsId": "", "microsoftClarityId": "",
		"umamiAnalytics": map[string]any{
			"websiteId": "", "scriptUrl": "https://cloud.umami.is/script.js", "replaysScriptUrl": "https://cloud.umami.is/recorder.js",
			"trackOutboundLinks": true, "collectWebVitals": false,
			"replays": map[string]any{
				"enabled": false, "sampleRate": 0.15, "maskLevel": "moderate", "maxDuration": 300000, "blockSelector": "",
			},
		},
		"la51Analytics": map[string]any{
			"Id": "", "sdkUrl": "", "ck": "", "autoTrack": false, "hashMode": false, "screenRecord": true,
		},
	}},
	{"live2dWidget", "Live2D 看板娘", "扩展功能", map[string]any{
		"enable": false, "model": nil, "position": "bottom-left", "size": nil,
		"primaryColor": "rgba(96,165,250,0.9)", "transitionDuration": 1500, "transitionType": "slide",
		"menus": map[string]any{"items": []any{}, "extraItems": []any{}, "align": "right"},
		"tips": map[string]any{
			"enable": true, "welcomeMessage": []any{}, "messages": []any{}, "duration": 3000, "interval": 6000,
			"offset": map[string]any{"x": 0, "y": 0},
		},
		"responsive": map[string]any{"hideOnMobile": true, "mobileBreakpoint": 768},
		"zIndex":     1000,
	}},
	{"spineModel", "Spine 模型", "扩展功能", map[string]any{
		"enable": false, "model": map[string]any{"path": "", "scale": 1.0, "x": 0, "y": 0},
		"position": map[string]any{"corner": "bottom-left", "offsetX": 0, "offsetY": 0},
		"size":     map[string]any{"width": 135, "height": 165},
		"interactive": map[string]any{
			"enabled": true, "clickAnimations": []any{}, "clickMessages": []any{}, "messageDisplayTime": 3000,
			"idleAnimations": []any{}, "idleInterval": 8000,
		},
		"responsive": map[string]any{"hideOnMobile": true, "mobileBreakpoint": 768},
		"zIndex":     1000, "opacity": 1.0,
	}},

	// 订阅与图像优化
	{"feed", "订阅", "基础配置", map[string]any{"contentMode": "full"}},
	{"imageOptimization", "图像优化", "基础配置", map[string]any{
		"formats": "webp", "quality": 85, "noReferrerDomains": []any{"*.myanimelist.net", "*.hdslb.com"},
	}},

	// 以下仅为旧单模块接口保留的 key，不在集中设置页重复展示，已保存的数据继续兼容。
	{"friendsPage", "友链页面（旧）", "兼容模块", map[string]any{"enable": true, "title": "友链"}},
	{"booknavPage", "书签页面（旧）", "兼容模块", map[string]any{"enable": false, "title": "导航"}},
}

// siteSettingsModuleKeys 集中设置覆盖的所有文档模块，一次事务提交，保证配置间一致性。
var siteSettingsModuleKeys = []string{
	"site", "profile", "navbar", "sidebar", "backgroundWallpaper",
	"announcement", "displaySettings", "features",
	"font", "expressiveCode", "comment", "coverImage", "musicPlayer", "mermaid", "plantuml",
	"dynamic", "friends", "gallery", "sponsor", "bilibili", "bangumi", "vndb", "mal", "booknav", "projects",
	"license", "sakura", "analytics", "live2dWidget", "spineModel", "feed", "imageOptimization",
}

func findModule(key string) (configModule, bool) {
	for _, module := range configModules {
		if module.Key == key {
			return module, true
		}
	}
	return configModule{}, false
}

func (s *Server) overlayOf(key string) map[string]any {
	var raw string
	err := s.db.DB.QueryRow(`SELECT overlay FROM configs WHERE key = ?`, key).Scan(&raw)
	if err != nil {
		return map[string]any{}
	}
	overlay := map[string]any{}
	if err := json.Unmarshal([]byte(raw), &overlay); err != nil {
		return map[string]any{}
	}
	return overlay
}

func (s *Server) effectiveConfig(key string) (map[string]any, error) {
	module, ok := findModule(key)
	if !ok {
		return nil, fmt.Errorf("unknown config module: %s", key)
	}
	return deepMerge(module.Default, s.overlayOf(key)), nil
}

func (s *Server) featureEnabled(name string) bool {
	features, err := s.effectiveConfig("features")
	if err != nil {
		return true
	}
	enabled, ok := features[name].(bool)
	return !ok || enabled
}

// publicConfigKeys 只包含前台渲染所需的公开配置模块；私密令牌在输出前脱敏。
var publicConfigKeys = []string{
	"site", "profile", "navbar", "sidebar", "backgroundWallpaper",
	"announcement", "displaySettings", "comment", "musicPlayer",
	"friends", "dynamic", "gallery", "font", "license", "coverImage", "features",
	"expressiveCode", "mermaid", "plantuml", "sakura", "analytics", "sponsor", "booknav",
	"bilibili", "bangumi", "vndb", "mal", "projects", "feed", "imageOptimization", "live2dWidget", "spineModel",
}

// sanitizePublicModule 剔除仅能在服务端使用的凭据，防止私密令牌出现在公开接口响应中。
func sanitizePublicModule(key string, cfg map[string]any) map[string]any {
	out := make(map[string]any, len(cfg))
	for k, v := range cfg {
		out[k] = v
	}
	switch key {
	case "vndb":
		token := strings.TrimSpace(stringValue(cfg, "apiToken"))
		out["apiToken"] = ""
		out["hasApiToken"] = token != ""
	case "mal":
		clientID := strings.TrimSpace(stringValue(cfg, "clientId"))
		out["clientId"] = ""
		out["hasClientId"] = clientID != ""
	}
	return out
}

func (s *Server) publicConfigs(c *gin.Context) {
	result := make(map[string]any, len(publicConfigKeys))
	for _, key := range publicConfigKeys {
		effective, err := s.effectiveConfig(key)
		if err == nil {
			result[key] = sanitizePublicModule(key, effective)
		}
	}
	response.OK(c, result)
}

func (s *Server) publicConfig(c *gin.Context) {
	key := c.Param("key")
	allowed := false
	for _, item := range publicConfigKeys {
		if item == key {
			allowed = true
			break
		}
	}
	if !allowed {
		response.NotFound(c, "配置模块不存在")
		return
	}
	effective, err := s.effectiveConfig(key)
	if err != nil {
		response.Internal(c)
		return
	}
	response.OK(c, sanitizePublicModule(key, effective))
}

func (s *Server) effectiveSiteSettings() (map[string]any, error) {
	result := make(map[string]any, len(siteSettingsModuleKeys))
	for _, key := range siteSettingsModuleKeys {
		effective, err := s.effectiveConfig(key)
		if err != nil {
			return nil, err
		}
		result[key] = effective
	}
	return result, nil
}

func (s *Server) getSiteSettings(c *gin.Context) {
	configs, err := s.effectiveSiteSettings()
	if err != nil {
		response.Internal(c)
		return
	}
	response.OK(c, configs)
}

// updateSiteSettings 在单个 SQLite 事务中写入集中设置涉及的所有模块，避免部分保存导致前后端状态分裂。
func (s *Server) updateSiteSettings(c *gin.Context) {
	var patches map[string]map[string]any
	if err := c.ShouldBindJSON(&patches); err != nil {
		response.BadRequest(c, "配置必须是按模块组织的 JSON 对象")
		return
	}
	allowed := map[string]bool{}
	for _, key := range siteSettingsModuleKeys {
		allowed[key] = true
	}
	keys := make([]string, 0, len(patches))
	for key := range patches {
		if !allowed[key] {
			response.Error(c, 422, response.CodeSchema, "集中设置不支持模块 "+key)
			return
		}
		keys = append(keys, key)
	}
	sort.Strings(keys)

	type preparedWrite struct {
		key     string
		encoded string
	}
	writes := make([]preparedWrite, 0, len(keys))
	for _, key := range keys {
		module, _ := findModule(key)
		patch := normalizeModulePatch(key, patches[key])
		if err := validateAgainst(module.Default, patch, ""); err != nil {
			response.Error(c, 422, response.CodeSchema, err.Error())
			return
		}
		mergedOverlay := deepMerge(s.overlayOf(key), patch)
		effective := deepMerge(module.Default, mergedOverlay)
		if err := validateModuleConfig(key, effective); err != nil {
			response.Error(c, 422, response.CodeSchema, module.Title+"："+err.Error())
			return
		}
		encoded, err := json.Marshal(mergedOverlay)
		if err != nil {
			response.Internal(c)
			return
		}
		writes = append(writes, preparedWrite{key: key, encoded: string(encoded)})
	}

	tx, err := s.db.DB.Begin()
	if err != nil {
		response.Internal(c)
		return
	}
	for _, item := range writes {
		if _, err := tx.Exec(
			`INSERT INTO configs (key, overlay, updated_at) VALUES (?, ?, datetime('now'))
			 ON CONFLICT(key) DO UPDATE SET overlay = excluded.overlay, updated_at = excluded.updated_at`,
			item.key, item.encoded,
		); err != nil {
			tx.Rollback()
			s.log.Error("save site settings", "key", item.key, "error", err)
			response.Internal(c)
			return
		}
	}
	if err := tx.Commit(); err != nil {
		response.Internal(c)
		return
	}
	configs, err := s.effectiveSiteSettings()
	if err != nil {
		response.Internal(c)
		return
	}
	response.OK(c, configs)
}

func (s *Server) listConfigs(c *gin.Context) {
	overridden := map[string]bool{}
	rows, err := s.db.DB.Query(`SELECT key FROM configs`)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var key string
			if rows.Scan(&key) == nil {
				overridden[key] = true
			}
		}
	}
	items := make([]gin.H, 0, len(configModules))
	for _, module := range configModules {
		items = append(items, gin.H{
			"key": module.Key, "title": module.Title, "group": module.Group, "overridden": overridden[module.Key],
		})
	}
	response.OK(c, items)
}

func (s *Server) getConfig(c *gin.Context) {
	key := c.Param("key")
	module, ok := findModule(key)
	if !ok {
		response.NotFound(c, "配置模块不存在")
		return
	}
	overlay := s.overlayOf(key)
	response.OK(c, gin.H{
		"key": key, "effective": deepMerge(module.Default, overlay),
		"overlay": overlay, "schema": schemaFor(module.Default),
	})
}

func (s *Server) updateConfig(c *gin.Context) {
	key := c.Param("key")
	module, ok := findModule(key)
	if !ok {
		response.NotFound(c, "配置模块不存在")
		return
	}
	var patch map[string]any
	if err := c.ShouldBindJSON(&patch); err != nil {
		response.BadRequest(c, "配置必须是 JSON 对象")
		return
	}
	patch = normalizeModulePatch(key, patch)
	if err := validateAgainst(module.Default, patch, ""); err != nil {
		response.Error(c, 422, response.CodeSchema, err.Error())
		return
	}
	merged := deepMerge(s.overlayOf(key), patch)
	if err := validateModuleConfig(key, deepMerge(module.Default, merged)); err != nil {
		response.Error(c, 422, response.CodeSchema, module.Title+"："+err.Error())
		return
	}
	encoded, err := json.Marshal(merged)
	if err != nil {
		response.Internal(c)
		return
	}
	if _, err := s.db.DB.Exec(
		`INSERT INTO configs (key, overlay, updated_at) VALUES (?, ?, datetime('now'))
		 ON CONFLICT(key) DO UPDATE SET overlay = excluded.overlay, updated_at = excluded.updated_at`,
		key, string(encoded),
	); err != nil {
		s.log.Error("save config", "error", err)
		response.Internal(c)
		return
	}
	response.OK(c, gin.H{
		"key": key, "effective": deepMerge(module.Default, merged), "overlay": merged,
		"schema": schemaFor(module.Default),
	})
}

func (s *Server) resetConfig(c *gin.Context) {
	key := c.Param("key")
	if _, ok := findModule(key); !ok {
		response.NotFound(c, "配置模块不存在")
		return
	}
	if _, err := s.db.DB.Exec(`DELETE FROM configs WHERE key = ?`, key); err != nil {
		response.Internal(c)
		return
	}
	response.OK(c, gin.H{"reset": true, "key": key})
}

func (s *Server) musicConfig(c *gin.Context) {
	effective, err := s.effectiveConfig("musicPlayer")
	if err != nil {
		response.Internal(c)
		return
	}
	response.OK(c, effective)
}

func (s *Server) musicPlaylist(c *gin.Context) {
	effective, err := s.effectiveConfig("musicPlayer")
	if err != nil {
		response.Internal(c)
		return
	}
	if effective["mode"] == "local" {
		if local, ok := effective["local"].(map[string]any); ok {
			if playlist, ok := local["playlist"].([]any); ok && len(playlist) > 0 {
				response.OK(c, playlist)
				return
			}
		}
		if playlist, ok := effective["localPlaylist"].([]any); ok {
			response.OK(c, playlist)
			return
		}
	}
	response.OK(c, []any{})
}

func (s *Server) commentsConfig(c *gin.Context) {
	effective, err := s.effectiveConfig("comment")
	if err != nil {
		response.Internal(c)
		return
	}
	response.OK(c, effective)
}

func (s *Server) updateMusicConfig(c *gin.Context) {
	s.updateModuleOverlay(c, "musicPlayer")
}

func (s *Server) updateCommentsConfig(c *gin.Context) {
	s.updateModuleOverlay(c, "comment")
}

func (s *Server) updateModuleOverlay(c *gin.Context, key string) {
	module, _ := findModule(key)
	var patch map[string]any
	if err := c.ShouldBindJSON(&patch); err != nil {
		response.BadRequest(c, "配置必须是 JSON 对象")
		return
	}
	patch = normalizeModulePatch(key, patch)
	if err := validateAgainst(module.Default, patch, ""); err != nil {
		response.Error(c, 422, response.CodeSchema, err.Error())
		return
	}
	merged := deepMerge(s.overlayOf(key), patch)
	if err := validateModuleConfig(key, deepMerge(module.Default, merged)); err != nil {
		response.Error(c, 422, response.CodeSchema, module.Title+"："+err.Error())
		return
	}
	encoded, _ := json.Marshal(merged)
	if _, err := s.db.DB.Exec(
		`INSERT INTO configs (key, overlay, updated_at) VALUES (?, ?, datetime('now'))
		 ON CONFLICT(key) DO UPDATE SET overlay = excluded.overlay, updated_at = excluded.updated_at`,
		key, string(encoded),
	); err != nil {
		response.Internal(c)
		return
	}
	response.OK(c, gin.H{"key": key, "effective": deepMerge(module.Default, merged), "overlay": merged})
}

// deepMerge 递归合并计算覆盖层，保持默认值形状；未知旧字段原样保留以免丢失历史数据。
func deepMerge(base, overlay map[string]any) map[string]any {
	result := make(map[string]any, len(base)+len(overlay))
	for key, value := range base {
		result[key] = value
	}
	for key, value := range overlay {
		if nested, ok := value.(map[string]any); ok {
			if current, ok := result[key].(map[string]any); ok {
				result[key] = deepMerge(current, nested)
				continue
			}
		}
		result[key] = value
	}
	return result
}

func validateAgainst(base map[string]any, patch map[string]any, prefix string) error {
	for key, value := range patch {
		def, ok := base[key]
		if !ok {
			return fmt.Errorf("未知配置项 %s%s", prefix, key)
		}
		if def == nil {
			continue
		}
		if value == nil {
			return fmt.Errorf("配置项 %s%s 不能为 null", prefix, key)
		}
		if nested, ok := value.(map[string]any); ok {
			defMap, isMap := def.(map[string]any)
			if !isMap {
				return fmt.Errorf("配置项 %s%s 必须是对象", prefix, key)
			}
			if err := validateAgainst(defMap, nested, prefix+key+"."); err != nil {
				return err
			}
			continue
		}
		if !sameKind(def, value) {
			return fmt.Errorf("配置项 %s%s 类型不匹配", prefix, key)
		}
	}
	return nil
}

func sameKind(def, value any) bool {
	switch def.(type) {
	case string:
		_, ok := value.(string)
		return ok
	case bool:
		_, ok := value.(bool)
		return ok
	case float64, int:
		switch value.(type) {
		case float64, int:
			return true
		}
		return false
	case []any:
		_, ok := value.([]any)
		return ok
	case map[string]any:
		_, ok := value.(map[string]any)
		return ok
	}
	return true
}

func schemaFor(value any) map[string]any {
	switch typed := value.(type) {
	case map[string]any:
		properties := map[string]any{}
		keys := make([]string, 0, len(typed))
		for key := range typed {
			keys = append(keys, key)
		}
		sort.Strings(keys)
		for _, key := range keys {
			properties[key] = schemaFor(typed[key])
		}
		return map[string]any{"type": "object", "properties": properties}
	case []any:
		var items any = map[string]any{}
		if len(typed) > 0 {
			items = schemaFor(typed[0])
		}
		return map[string]any{"type": "array", "items": items}
	case string:
		return map[string]any{"type": "string"}
	case bool:
		return map[string]any{"type": "boolean"}
	case float64, int:
		return map[string]any{"type": "number"}
	default:
		return map[string]any{}
	}
}

func objectValue(m map[string]any, key string) map[string]any {
	v, _ := m[key].(map[string]any)
	return v
}

func stringValue(m map[string]any, key string) string {
	v, _ := m[key].(string)
	return v
}

func boolValue(m map[string]any, key string) bool {
	v, _ := m[key].(bool)
	return v
}

func numberValue(m map[string]any, key string) float64 {
	switch v := m[key].(type) {
	case float64:
		return v
	case int:
		return float64(v)
	default:
		return 0
	}
}

func oneOf(value string, options ...string) bool {
	for _, option := range options {
		if value == option {
			return true
		}
	}
	return false
}

// validLinkURL 拒绝 javascript:/data: 等危险 scheme，防止菜单、公告与社交链接造成存储型 XSS。
func validLinkURL(raw string, allowEmpty bool) bool {
	value := strings.TrimSpace(raw)
	if value == "" {
		return allowEmpty
	}
	lower := strings.ToLower(value)
	if strings.HasPrefix(lower, "javascript:") || strings.HasPrefix(lower, "data:") || strings.HasPrefix(lower, "vbscript:") {
		return false
	}
	parsed, err := url.Parse(value)
	if err != nil {
		return false
	}
	if parsed.Scheme != "" {
		return oneOf(strings.ToLower(parsed.Scheme), "http", "https", "mailto")
	}
	return strings.HasPrefix(value, "/") || strings.HasPrefix(value, "#") || strings.HasPrefix(value, "./")
}

func validImageURL(raw string, allowEmpty bool) bool {
	value := strings.TrimSpace(raw)
	if value == "" {
		return allowEmpty
	}
	lower := strings.ToLower(value)
	if strings.Contains(lower, "javascript:") || strings.HasPrefix(lower, "vbscript:") {
		return false
	}
	parsed, err := url.Parse(value)
	if err != nil {
		return false
	}
	if parsed.Scheme != "" {
		return oneOf(strings.ToLower(parsed.Scheme), "http", "https")
	}
	return strings.HasPrefix(value, "/") || strings.HasPrefix(value, "./")
}

func validateNavItems(items []any, depth int) error {
	if depth > 2 || len(items) > 40 {
		return errors.New("导航菜单最多支持三级嵌套，且单级不超过 40 项")
	}
	for _, raw := range items {
		item, ok := raw.(map[string]any)
		if !ok {
			return errors.New("导航项必须是对象")
		}
		name := strings.TrimSpace(stringValue(item, "name"))
		if name == "" || len([]rune(name)) > 50 {
			return errors.New("导航名称不能为空且不超过 50 字")
		}
		if !validLinkURL(stringValue(item, "url"), false) {
			return errors.New("导航「" + name + "」地址无效：请使用 / 开头的站内路径、# 分组或 http(s) 链接")
		}
		if external, exists := item["external"]; exists {
			if _, ok := external.(bool); !ok {
				return errors.New("导航 external 字段必须是布尔值")
			}
		}
		if icon, exists := item["icon"]; exists {
			if _, ok := icon.(string); !ok {
				return errors.New("导航 icon 字段必须是字符串")
			}
		}
		if pk, exists := item["pageKey"]; exists {
			s, ok := pk.(string)
			if !ok || len(s) > 50 {
				return errors.New("导航 pageKey 字段必须是不超过 50 字的字符串")
			}
		}
		if rawChildren, exists := item["children"]; exists {
			children, ok := rawChildren.([]any)
			if !ok {
				return errors.New("导航 children 字段必须是数组")
			}
			if err := validateNavItems(children, depth+1); err != nil {
				return err
			}
		}
	}
	return nil
}

func validateSocialLinks(items []any) error {
	if len(items) > 30 {
		return errors.New("社交链接最多 30 个")
	}
	for _, raw := range items {
		item, ok := raw.(map[string]any)
		if !ok {
			return errors.New("社交链接必须是对象")
		}
		name := strings.TrimSpace(stringValue(item, "name"))
		if name == "" || len([]rune(name)) > 50 {
			return errors.New("社交链接名称不能为空且不超过 50 字")
		}
		if !validLinkURL(stringValue(item, "url"), true) {
			return errors.New("社交链接「" + name + "」地址无效")
		}
		if v, exists := item["showName"]; exists {
			if _, ok := v.(bool); !ok {
				return errors.New("showName 必须是布尔值")
			}
		}
		if v, exists := item["show_name"]; exists {
			if _, ok := v.(bool); !ok {
				return errors.New("show_name 必须是布尔值")
			}
		}
	}
	return nil
}

func validateWidgetList(value any, field string) error {
	return validateWidgetListItems(value, field)
}

func validateModuleConfig(key string, cfg map[string]any) error {
	switch key {
	case "site":
		title := strings.TrimSpace(stringValue(cfg, "title"))
		if title == "" || len([]rune(title)) > 100 {
			return errors.New("站点名称不能为空且不超过 100 字")
		}
		if len([]rune(stringValue(cfg, "subtitle"))) > 200 || len([]rune(stringValue(cfg, "description"))) > 500 || len([]rune(stringValue(cfg, "footerText"))) > 200 {
			return errors.New("站点副标题、简介或页脚文案超长")
		}
		if len([]rune(stringValue(cfg, "copyrightName"))) > 50 || len([]rune(stringValue(cfg, "poweredBy"))) > 100 {
			return errors.New("页脚版权归属或技术署名超长")
		}
		if len([]rune(stringValue(cfg, "aboutContent"))) > 20000 {
			return errors.New("关于页正文不能超过 20000 字")
		}
		if start := stringValue(cfg, "startDate"); start != "" {
			var err error
			if strings.Contains(start, "T") {
				_, err = time.Parse(time.RFC3339, start)
			} else {
				_, err = time.Parse("2006-01-02", start)
			}
			if err != nil {
				return errors.New("站点起始日期格式应为 YYYY-MM-DD")
			}
		}
		if siteURL := stringValue(cfg, "siteURL"); siteURL != "" {
			u, err := url.Parse(siteURL)
			if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
				return errors.New("站点 URL 必须是完整的 http(s) 地址")
			}
		}
		if !oneOf(stringValue(cfg, "lang"), "zh-CN", "zh_CN", "zh_TW", "zh-TW", "en", "en-US", "ja", "ja_JP", "ru", "ko") {
			return errors.New("站点语言 lang 仅支持 zh_CN、zh_TW、en、ja、ru、ko（兼容 zh-CN 写法）")
		}
		tz := strings.TrimSpace(stringValue(cfg, "timezone"))
		if tz == "" {
			return errors.New("站点时区 timezone 不能为空")
		}
		if _, err := time.LoadLocation(tz); err != nil {
			return errors.New("站点时区 timezone 必须是有效的 IANA 时区（如 Asia/Shanghai）")
		}
		if err := validateStringList(cfg["keywords"], "站点关键词 keywords", 20, 50); err != nil {
			return err
		}
		if favs, ok := cfg["favicons"].([]any); ok && len(favs) > 10 {
			return errors.New("favicons 最多配置 10 个图标")
		}
		if favs, ok := cfg["favicons"].([]any); ok {
			for _, f := range favs {
				m, ok := f.(map[string]any)
				if !ok || !validImageURL(stringValue(m, "src"), false) {
					return errors.New("favicons 每项需包含有效的 src 图标地址")
				}
				if th, exists := m["theme"]; exists {
					ts, _ := th.(string)
					if ts != "" && !oneOf(ts, "light", "dark") {
						return errors.New("favicons.theme 只能是 light 或 dark")
					}
				}
			}
		}
		if len([]rune(stringValue(cfg, "footerHtml"))) > 20000 || len([]rune(stringValue(cfg, "guestbookContent"))) > 20000 {
			return errors.New("页脚自定义 HTML 或留言板正文不能超过 20000 字")
		}
		if rc := objectValue(cfg, "rehypeCallouts"); rc != nil {
			if err := validateEnumField(rc, "theme", "github", "obsidian", "vitepress", "docusaurus"); err != nil {
				return err
			}
			if err := requireBoolField(rc, "enablePythonMarkdownAdmonitions"); err != nil {
				return err
			}
		}
	case "profile":
		name := strings.TrimSpace(stringValue(cfg, "name"))
		if name == "" || len([]rune(name)) > 50 {
			return errors.New("作者显示名称不能为空且不超过 50 字")
		}
		if len([]rune(stringValue(cfg, "bio"))) > 500 {
			return errors.New("个人简介不能超过 500 字")
		}
		if !validImageURL(stringValue(cfg, "avatar"), true) {
			return errors.New("头像地址格式不正确")
		}
		if email := strings.TrimSpace(stringValue(cfg, "email")); email != "" {
			addr, err := mail.ParseAddress(email)
			if err != nil || addr.Address != email {
				return errors.New("联系邮箱格式不正确")
			}
		}
		if links, ok := cfg["links"].([]any); ok {
			return validateSocialLinks(links)
		}
	case "navbar":
		if len([]rune(stringValue(cfg, "title"))) > 50 {
			return errors.New("导航栏标题不能超过 50 字")
		}
		logoVal := stringValue(cfg, "logo")
		if stringValue(cfg, "logoType") == "icon" {
			if strings.Contains(logoVal, "javascript:") {
				return errors.New("Logo 图标名无效")
			}
		} else if !validImageURL(logoVal, true) {
			return errors.New("Logo 图片地址格式不正确")
		}
		if !validImageURL(stringValue(cfg, "favicon"), true) || !validImageURL(stringValue(cfg, "logoDark"), true) {
			return errors.New("站点图标或暗色 Logo 地址格式不正确")
		}
		if err := validateEnumField(cfg, "logoType", "image", "url", "icon"); err != nil {
			return err
		}
		if err := validateEnumField(cfg, "menuAlign", "left", "center"); err != nil {
			return err
		}
		if err := validateEnumField(cfg, "navbarMode", "static", "fixed", "dynamic"); err != nil {
			return err
		}
		for _, k := range []string{"widthFull", "followTheme"} {
			if err := requireBoolField(cfg, k); err != nil {
				return err
			}
		}
		if links, ok := cfg["links"].([]any); ok {
			return validateNavItems(links, 0)
		}
	case "sidebar":
		if !oneOf(stringValue(cfg, "position"), "left", "right", "both") {
			return errors.New("侧边栏位置只能是 left、right 或 both")
		}
		if err := validateEnumField(cfg, "tabletSidebar", "left", "right"); err != nil {
			return err
		}
		if v := numberValue(cfg, "noSidebarContentWidth"); v < 0 || v > 1 {
			return errors.New("noSidebarContentWidth 必须在 0–1 之间（0 表示不设置、铺满宽度）")
		}
		for _, field := range []string{"left", "right", "mobile"} {
			if err := validateWidgetList(cfg[field], field); err != nil {
				return err
			}
		}
		if legacy, ok := cfg["components"].([]any); ok && len(legacy) > 0 {
			return validateWidgetList(legacy, "components")
		}
	case "backgroundWallpaper":
		if !oneOf(stringValue(cfg, "mode"), "banner", "fullscreen", "overlay", "none") {
			return errors.New("壁纸模式只能是 banner、fullscreen、overlay 或 none")
		}
		if !oneOf(stringValue(cfg, "transition"), "zoom", "fade", "slide", "kenburns") {
			return errors.New("横幅切换效果只能是 fade、zoom、slide 或 kenburns")
		}
		interval := numberValue(cfg, "interval")
		if interval < 1000 || interval > 60000 {
			return errors.New("轮播间隔必须在 1000–60000 毫秒之间")
		}
		dim := numberValue(cfg, "dimOpacity")
		if dim < 0 || dim > 1 {
			return errors.New("横幅暗化透明度必须在 0–1 之间")
		}
		for _, field := range []string{"desktop", "mobile"} {
			images, ok := cfg[field].([]any)
			if !ok || len(images) > 30 {
				return errors.New("壁纸列表格式不正确或数量超过 30 张")
			}
			for _, raw := range images {
				urlStr, ok := raw.(string)
				if !ok || !validImageURL(urlStr, false) {
					return errors.New("壁纸地址必须是有效的站内路径或 http(s) 图片地址")
				}
			}
		}
		subtitles, ok := cfg["subtitles"].([]any)
		if !ok || len(subtitles) > 30 {
			return errors.New("副标题最多 30 句")
		}
		for _, raw := range subtitles {
			line, ok := raw.(string)
			if !ok || len([]rune(line)) > 200 {
				return errors.New("单句副标题不能超过 200 字")
			}
		}
		for _, field := range []string{"typewriterSpeed", "typewriterDeleteSpeed", "typewriterPauseTime"} {
			if err := validateRangedNumber(cfg, field, 10, 60000, true); err != nil {
				return err
			}
		}
		if !validCSSLength(stringValue(cfg, "titleSize")) || !validCSSLength(stringValue(cfg, "subtitleSize")) {
			return errors.New("横幅标题/副标题字号必须是合法 CSS 长度（如 3.8rem、24px）")
		}
		if !validCSSLength(stringValue(cfg, "gradientHeight")) {
			return errors.New("渐变高度 gradientHeight 必须是合法 CSS 长度（如 15vh）")
		}
		if !safeCSSValue(stringValue(cfg, "position")) || !safeCSSValue(stringValue(cfg, "fullscreenPosition")) {
			return errors.New("壁纸位置 object-position 含有非法字符")
		}
		if err := validateEnumField(cfg, "playerMode", "order", "random"); err != nil {
			return err
		}
		playerURLs, err := stringSliceAny(cfg["playerUrl"])
		if err != nil || len(playerURLs) > 20 {
			return errors.New("背景视频地址 playerUrl 必须是字符串数组且不超过 20 个")
		}
		for _, v := range playerURLs {
			if strings.TrimSpace(v) != "" && !validLinkURL(v, false) {
				return errors.New("背景视频地址无效：" + v)
			}
		}
		if links, ok := cfg["links"].([]any); ok {
			if err := validateSocialLinks(links); err != nil {
				return err
			}
		}
		for _, pair := range [][2]string{{"postInfoMode", "description|meta"}} {
			parts := strings.Split(pair[1], "|")
			if err := validateEnumField(cfg, pair[0], parts...); err != nil {
				return err
			}
		}
		for _, k := range []string{"navbarTransparentMode", "fullscreenTransparentMode"} {
			if err := validateEnumField(cfg, k, "semi", "semifull", "none"); err != nil {
				return err
			}
		}
		if err := validateEnumField(cfg, "fullscreenLayout", "classic", "hero"); err != nil {
			return err
		}
		for _, k := range []string{"navbarBlur", "fullscreenBlur"} {
			if err := validateRangedNumber(cfg, k, 0, 60, false); err != nil {
				return err
			}
		}
		for _, k := range []string{"overlayOpacity", "overlayCardOpacity"} {
			if err := validateRangedNumber(cfg, k, 0, 1, false); err != nil {
				return err
			}
		}
		if err := validateRangedNumber(cfg, "overlayBlur", 0, 80, false); err != nil {
			return err
		}
		if err := validateRangedNumber(cfg, "overlayZIndex", -100, 10000, true); err != nil {
			return err
		}
	case "announcement":
		if !oneOf(stringValue(cfg, "type"), "", "info", "warning", "success", "error") {
			return errors.New("公告类型 type 只能是 info、warning、success、error 或留空")
		}
		if len([]rune(stringValue(cfg, "icon"))) > 60 {
			return errors.New("公告图标名称不能超过 60 字")
		}
		if len([]rune(stringValue(cfg, "title"))) > 100 || len([]rune(stringValue(cfg, "content"))) > 2000 || len([]rune(stringValue(cfg, "linkText"))) > 50 {
			return errors.New("公告标题、正文或按钮文字超长")
		}
		if !validLinkURL(stringValue(cfg, "linkUrl"), true) {
			return errors.New("公告按钮地址格式不正确")
		}
	case "displaySettings":
		if !oneOf(stringValue(cfg, "theme"), "light", "dark", "system") {
			return errors.New("默认亮暗模式只能是 light、dark 或 system")
		}
		hue := numberValue(cfg, "hue")
		if hue < 0 || hue > 360 {
			return errors.New("主题色相必须在 0–360 之间")
		}
		perPage := numberValue(cfg, "postsPerPage")
		if perPage < 1 || perPage > 50 || perPage != float64(int(perPage)) {
			return errors.New("每页文章数必须是 1–50 的整数")
		}
		postList := objectValue(cfg, "postList")
		if postList == nil {
			return errors.New("缺少文章列表配置 postList")
		}
		if !oneOf(stringValue(postList, "mode"), "list", "grid") {
			return errors.New("文章列表布局只能是 list 或 grid")
		}
		lines := numberValue(postList, "descriptionLines")
		tags := numberValue(postList, "tagCount")
		if lines < 0 || lines > 10 || lines != float64(int(lines)) || tags < 0 || tags > 20 || tags != float64(int(tags)) {
			return errors.New("摘要行数应为 0–10（0 表示不截断），展示标签数应为 0–20（0 表示不限制）")
		}
		if !oneOf(stringValue(postList, "mobileMode"), "", "list", "grid") {
			return errors.New("移动端默认布局只能是留空、list 或 grid")
		}
		if err := validateEnumField(postList, "coverPosition", "left", "right"); err != nil {
			return err
		}
		if err := validateEnumField(postList, "tagsPosition", "meta", "bottom"); err != nil {
			return err
		}
		if err := validateEnumField(postList, "tagsBottomStyle", "chip", "text"); err != nil {
			return err
		}
		if err := validateRangedNumber(postList, "columnWidth", 160, 800, true); err != nil {
			return err
		}
		if err := validateRangedNumber(cfg, "pageWidth", 40, 200, false); err != nil {
			return err
		}
		if err := validateEnumField(cfg, "categoryStyle", "pill", "rectangle"); err != nil {
			return err
		}
		if err := validateEnumField(cfg, "tagStyle", "pill", "pill-gray", "rectangle"); err != nil {
			return err
		}
		if err := validateRangedNumber(cfg, "outdatedThreshold", 0, 3650, true); err != nil {
			return err
		}
		if ir := objectValue(cfg, "immersiveReading"); ir != nil {
			if err := validateEnumField(ir, "tocPosition", "left", "right"); err != nil {
				return err
			}
		}
		return nil
	case "features":
		if defMod, ok := findModule("features"); ok {
			for field := range defMod.Default {
				if _, ok := cfg[field].(bool); !ok {
					return errors.New("功能开关 " + field + " 必须是布尔值")
				}
			}
		}
		return nil
	case "license":
		if len([]rune(stringValue(cfg, "name"))) > 100 || (boolValue(cfg, "enable") && strings.TrimSpace(stringValue(cfg, "name")) == "") {
			return errors.New("启用许可协议时请填写不超过 100 字的名称")
		}
		if !validLinkURL(stringValue(cfg, "url"), true) {
			return errors.New("许可协议链接格式不正确")
		}
	case "comment":
		provider := stringValue(cfg, "provider")
		if provider == "" {
			provider = stringValue(cfg, "type")
		}
		if !oneOf(provider, "none", "waline", "twikoo", "giscus", "disqus", "artalk") {
			return errors.New("不支持的评论提供方 " + provider)
		}
		for _, providerKey := range []string{"waline", "twikoo", "giscus", "disqus", "artalk"} {
			if raw, exists := cfg[providerKey]; exists && raw != nil {
				if err := validateCommentSubfields(providerKey, raw); err != nil {
					return err
				}
			}
		}
		if !boolValue(cfg, "enabled") || provider == "none" {
			return nil
		}
		return validateActiveCommentProvider(provider, objectValue(cfg, provider))
	}
	_, err := validateExtendedModules(key, cfg)
	return err
}

func validateCommentSubfields(provider string, raw any) error {
	obj, ok := raw.(map[string]any)
	if !ok {
		return errors.New(provider + " 配置必须是对象")
	}
	allowedStringFields := map[string][]string{
		"waline": {"serverURL", "lang", "login"},
		"twikoo": {"envId", "lang", "jsUrl", "cssUrl"},
		"giscus": {"repo", "repoId", "category", "categoryId", "mapping", "strict", "reactionsEnabled", "emitMetadata", "inputPosition", "lang", "loading", "theme"},
		"disqus": {"shortname"},
		"artalk": {"server", "locale", "jsUrl", "cssUrl"},
	}[provider]
	for field, value := range obj {
		knownStr := false
		for _, f := range allowedStringFields {
			if field == f {
				knownStr = true
				break
			}
		}
		if knownStr {
			if _, ok := value.(string); !ok {
				return fmt.Errorf("%s.%s 必须是字符串", provider, field)
			}
			continue
		}
		switch field {
		case "visitorCount":
			if _, ok := value.(bool); !ok {
				return fmt.Errorf("%s.visitorCount 必须是布尔值", provider)
			}
		case "emoji":
			if err := validateStringList(value, provider+".emoji", 30, 500); err != nil {
				return err
			}
		default:
			return fmt.Errorf("评论 %s 不支持字段 %s", provider, field)
		}
	}
	if provider == "waline" {
		if login := stringValue(obj, "login"); login != "" && !oneOf(login, "enable", "force", "disable") {
			return errors.New("Waline login 只能是 enable、force 或 disable")
		}
	}
	if provider == "twikoo" {
		if js := strings.TrimSpace(stringValue(obj, "jsUrl")); js != "" && !validHTTPBaseURL(js, false) {
			return errors.New("Twikoo jsUrl 必须是有效的 http(s) 脚本地址")
		}
		if css := strings.TrimSpace(stringValue(obj, "cssUrl")); css != "" && !validLinkURL(css, true) {
			return errors.New("Twikoo cssUrl 地址无效")
		}
	}
	if provider == "artalk" {
		if js := strings.TrimSpace(stringValue(obj, "jsUrl")); js != "" && !validHTTPBaseURL(js, false) {
			return errors.New("Artalk jsUrl 必须是有效的 http(s) 脚本地址")
		}
		if css := strings.TrimSpace(stringValue(obj, "cssUrl")); css != "" && !validLinkURL(css, true) {
			return errors.New("Artalk cssUrl 地址无效")
		}
	}
	return nil
}

func validateActiveCommentProvider(provider string, cfg map[string]any) error {
	if cfg == nil {
		return errors.New("请填写所选评论提供方的配置")
	}
	switch provider {
	case "waline":
		server := strings.TrimSpace(stringValue(cfg, "serverURL"))
		u, err := url.Parse(server)
		if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
			return errors.New("请填写有效的 Waline 服务地址（http/https）")
		}
	case "twikoo":
		if strings.TrimSpace(stringValue(cfg, "envId")) == "" {
			return errors.New("请填写 Twikoo envId 或环境地址")
		}
	case "giscus":
		for _, field := range []string{"repo", "repoId", "category", "categoryId"} {
			if strings.TrimSpace(stringValue(cfg, field)) == "" {
				return errors.New("启用 Giscus 前请完整填写仓库、仓库 ID、分类与分类 ID")
			}
		}
	case "disqus":
		shortname := strings.TrimSpace(stringValue(cfg, "shortname"))
		if shortname == "" {
			return errors.New("请填写 Disqus shortname")
		}
	case "artalk":
		server := strings.TrimSpace(stringValue(cfg, "server"))
		u, err := url.Parse(server)
		if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
			return errors.New("启用 Artalk 前请填写有效的 Artalk 后端地址（http/https）")
		}
	}
	return nil
}
