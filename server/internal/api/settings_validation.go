package api

import (
	"errors"
	"fmt"
	"net/url"
	"regexp"
	"strings"
	"time"
)

var cssLengthPattern = regexp.MustCompile(`^\d+(\.\d+)?(rem|px|em|vh|vw|%)$`)
var cssVariablePattern = regexp.MustCompile(`^--[A-Za-z0-9_-]{1,64}$`)

func safeCSSValue(raw string) bool {
	value := strings.TrimSpace(raw)
	if value == "" {
		return false
	}
	return !strings.ContainsAny(value, `;{}<>"'\`+"\n\r")
}

func validCSSLength(raw string) bool {
	return cssLengthPattern.MatchString(strings.TrimSpace(raw))
}

func isNumber(v any) bool {
	switch v.(type) {
	case float64, int, int64:
		return true
	default:
		return false
	}
}

func requireBoolField(cfg map[string]any, key string) error {
	if v, exists := cfg[key]; exists {
		if _, ok := v.(bool); !ok {
			return fmt.Errorf("字段 %s 必须是布尔值", key)
		}
	}
	return nil
}

func validateStringList(raw any, field string, maxItems, maxLen int) error {
	items, ok := raw.([]any)
	if !ok {
		return fmt.Errorf("%s 必须是字符串数组", field)
	}
	if len(items) > maxItems {
		return fmt.Errorf("%s 最多 %d 项", field, maxItems)
	}
	for _, item := range items {
		s, ok := item.(string)
		if !ok || len([]rune(s)) > maxLen {
			return fmt.Errorf("%s 每项必须是长度不超过 %d 的字符串", field, maxLen)
		}
	}
	return nil
}

func validateEnumField(cfg map[string]any, key string, options ...string) error {
	v := stringValue(cfg, key)
	if !oneOf(v, options...) {
		return fmt.Errorf("字段 %s 取值 %q 无效（可选：%s）", key, v, strings.Join(options, ", "))
	}
	return nil
}

func validateRangedNumber(cfg map[string]any, key string, min, max float64, integerOnly bool) error {
	v := numberValue(cfg, key)
	if v < min || v > max {
		return fmt.Errorf("字段 %s 必须在 %v–%v 之间", key, min, max)
	}
	if integerOnly && v != float64(int64(v)) {
		return fmt.Errorf("字段 %s 必须是整数", key)
	}
	return nil
}

func validHTTPBaseURL(raw string, allowEmpty bool) bool {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return allowEmpty
	}
	u, err := url.Parse(trimmed)
	return err == nil && (u.Scheme == "http" || u.Scheme == "https") && u.Host != ""
}

func validateWidgetListItems(value any, field string) error {
	items, ok := value.([]any)
	if !ok {
		return errors.New("侧边栏 " + field + " 必须是数组")
	}
	if len(items) > 30 {
		return errors.New("每个侧边栏区域最多 30 个组件")
	}
	for _, raw := range items {
		item, ok := raw.(map[string]any)
		if !ok {
			return errors.New("侧边栏组件配置必须是对象")
		}
		typ := stringValue(item, "type")
		switch typ {
		case "profile", "announcement", "categories", "tags", "stats", "site_info", "siteInfo",
			"music", "calendar", "sidebar_toc", "sidebarToc", "advertisement", "dynamic":
		default:
			return errors.New("不支持的侧边栏组件类型 " + typ)
		}
		for _, bkey := range []string{"enable", "hideOnPostPage", "showOnPostPage", "hideOnNonPostPage", "showTitle"} {
			if err := requireBoolField(item, bkey); err != nil {
				return err
			}
		}
		if pos, exists := item["position"]; exists {
			if _, ok := pos.(string); !ok || !oneOf(stringValue(item, "position"), "top", "sticky") {
				return errors.New("组件 position 只能是 top 或 sticky")
			}
		}
		if v, exists := item["collapseThreshold"]; exists {
			if !isNumber(v) {
				return errors.New("组件 collapseThreshold 必须是数字")
			}
			n := numberValue(item, "collapseThreshold")
			if n < 0 || n > 100 || n != float64(int(n)) {
				return errors.New("组件折叠阈值必须是 0–100 的整数（0 表示不折叠）")
			}
		}
		if rawSpecific, exists := item["specificConfig"]; exists {
			specific, ok := rawSpecific.(map[string]any)
			if !ok {
				return errors.New("组件 specificConfig 必须是对象")
			}
			if adRaw, ok := specific["ad"]; ok {
				if err := validateAdConfig(adRaw); err != nil {
					return err
				}
			}
			if calRaw, ok := specific["calendar"]; ok {
				if calMap, ok := calRaw.(map[string]any); ok {
					if err := requireBoolField(calMap, "showHeatmap"); err != nil {
						return err
					}
				} else {
					return errors.New("calendar 配置必须是对象")
				}
			}
			if ct, ok := specific["collapseThreshold"]; ok && !isNumber(ct) {
				return errors.New("specificConfig.collapseThreshold 必须是数字")
			}
		}
	}
	return nil
}

func validateAdConfig(raw any) error {
	ad, ok := raw.(map[string]any)
	if !ok {
		return errors.New("广告配置 ad 必须是对象")
	}
	if err := requireBoolField(ad, "closable"); err != nil {
		return err
	}
	if dc, exists := ad["displayCount"]; exists {
		if !isNumber(dc) || numberValue(ad, "displayCount") < -1 || numberValue(ad, "displayCount") != float64(int(numberValue(ad, "displayCount"))) {
			return errors.New("广告 displayCount 必须是 -1 或非负整数")
		}
	}
	if exp := strings.TrimSpace(stringValue(ad, "expireDate")); exp != "" {
		if _, err := time.Parse("2006-01-02", exp); err != nil {
			if _, err2 := time.Parse(time.RFC3339, exp); err2 != nil {
				return errors.New("广告 expireDate 过期时间应为 YYYY-MM-DD 或 ISO 8601 格式")
			}
		}
	}
	if imgRaw, exists := ad["image"]; exists {
		img, ok := imgRaw.(map[string]any)
		if !ok {
			return errors.New("广告 image 必须是对象")
		}
		if !validImageURL(stringValue(img, "src"), true) || !validLinkURL(stringValue(img, "link"), true) {
			return errors.New("广告图片或跳转链接地址无效")
		}
		if err := requireBoolField(img, "external"); err != nil {
			return err
		}
	}
	if linkRaw, exists := ad["link"]; exists {
		link, ok := linkRaw.(map[string]any)
		if !ok {
			return errors.New("广告 link 必须是对象")
		}
		if !validLinkURL(stringValue(link, "url"), true) {
			return errors.New("广告按钮链接地址无效")
		}
		if err := requireBoolField(link, "external"); err != nil {
			return err
		}
	}
	if padRaw, exists := ad["padding"]; exists {
		pad, ok := padRaw.(map[string]any)
		if !ok {
			return errors.New("广告 padding 必须是对象")
		}
		for _, k := range []string{"all", "top", "right", "bottom", "left"} {
			if v, exists := pad[k]; exists {
				s, ok := v.(string)
				if !ok || (s != "" && !validCSSLength(s) && s != "0" && s != "auto") {
					return errors.New("广告 padding 边距必须是合法 CSS 长度（如 1rem、12px、0）")
				}
			}
		}
	}
	return nil
}

func validateBooknavGroups(raw any) error {
	groups, ok := raw.([]any)
	if !ok {
		return errors.New("书签导航 groups 必须是数组")
	}
	if len(groups) > 60 {
		return errors.New("书签分组最多 60 个")
	}
	seenIDs := map[string]bool{}
	for _, graw := range groups {
		g, ok := graw.(map[string]any)
		if !ok {
			return errors.New("书签分组必须是对象")
		}
		id := strings.TrimSpace(stringValue(g, "id"))
		name := strings.TrimSpace(stringValue(g, "name"))
		if id == "" || len(id) > 80 || strings.ContainsAny(id, " #?") {
			return errors.New("书签分组 id 不能为空、不含空格或 # ?，且不超过 80 字")
		}
		if seenIDs[id] {
			return errors.New("书签分组 id 重复：" + id)
		}
		seenIDs[id] = true
		if name == "" || len([]rune(name)) > 80 {
			return errors.New("书签分组名称不能为空且不超过 80 字")
		}
		if err := requireBoolField(g, "enabled"); err != nil {
			return err
		}
		if v, exists := g["weight"]; exists && !isNumber(v) {
			return errors.New("书签分组 weight 必须是数字")
		}
		items, ok := g["items"].([]any)
		if !ok {
			return errors.New("书签分组 items 必须是数组")
		}
		if len(items) > 200 {
			return errors.New("单个书签分组最多 200 条书签")
		}
		for _, iraw := range items {
			it, ok := iraw.(map[string]any)
			if !ok {
				return errors.New("书签项必须是对象")
			}
			title := strings.TrimSpace(stringValue(it, "title"))
			if title == "" || len([]rune(title)) > 120 {
				return errors.New("书签标题不能为空且不超过 120 字")
			}
			if !validLinkURL(stringValue(it, "url"), false) {
				return errors.New("书签「" + title + "」地址无效")
			}
			if icon := stringValue(it, "icon"); strings.HasPrefix(icon, "javascript:") || strings.HasPrefix(icon, "data:text/html") {
				return errors.New("书签图标地址无效")
			}
			if v, exists := it["weight"]; exists && !isNumber(v) {
				return errors.New("书签 weight 必须是数字")
			}
			if err := requireBoolField(it, "enabled"); err != nil {
				return err
			}
		}
	}
	return nil
}

func validateLive2DModel(raw any) error {
	if raw == nil {
		return nil
	}
	checkOne := func(m map[string]any) error {
		p := strings.TrimSpace(stringValue(m, "path"))
		if p != "" && !strings.HasPrefix(p, "/") && !strings.HasPrefix(p, "http://") && !strings.HasPrefix(p, "https://") && !strings.HasPrefix(p, "./") {
			return errors.New("Live2D 模型路径必须是站内路径或 http(s) URL")
		}
		if v, ok := m["volume"]; ok && (numberValue(m, "volume") < 0 || numberValue(m, "volume") > 1 || !isNumber(v)) {
			return errors.New("Live2D 模型音量 volume 必须在 0–1 之间")
		}
		if v, ok := m["scale"]; ok && (numberValue(m, "scale") < 0.05 || numberValue(m, "scale") > 10 || !isNumber(v)) {
			return errors.New("Live2D 模型缩放 scale 必须在 0.05–10 之间")
		}
		return nil
	}
	switch typed := raw.(type) {
	case map[string]any:
		return checkOne(typed)
	case []any:
		// 空数组与 nil 一样表示“未配置模型”（前端默认 models 为空数组 []），最多 10 个。
		if len(typed) > 10 {
			return errors.New("Live2D 模型数组最多包含 10 个模型")
		}
		for _, item := range typed {
			m, ok := item.(map[string]any)
			if !ok {
				return errors.New("Live2D model 数组项必须是对象")
			}
			if err := checkOne(m); err != nil {
				return err
			}
		}
		return nil
	default:
		return errors.New("Live2D model 必须是模型对象或模型对象数组")
	}
}

func validateLive2DMenuItems(raw any) error {
	items, ok := raw.([]any)
	if !ok {
		return errors.New("Live2D 菜单 items 必须是数组")
	}
	if len(items) > 20 {
		return errors.New("Live2D 菜单项最多 20 个")
	}
	for _, item := range items {
		m, ok := item.(map[string]any)
		if !ok {
			return errors.New("Live2D 菜单项必须是对象")
		}
		action := stringValue(m, "action")
		if !oneOf(action, "home", "scrollToTop", "sleep", "switchModel", "github") {
			return errors.New("Live2D 菜单 action 仅支持 home、scrollToTop、sleep、switchModel、github")
		}
	}
	return nil
}

// validateExtendedModules 处理新增/扩展模块的语义校验，返回 handled=true 表示已处理。
func validateExtendedModules(key string, cfg map[string]any) (bool, error) {
	switch key {
	case "gallery":
		if err := requireBoolField(cfg, "enable"); err != nil {
			return true, err
		}
		if err := validateRangedNumber(cfg, "columnWidth", 120, 800, true); err != nil {
			return true, err
		}
		if len([]rune(stringValue(cfg, "title"))) > 100 || len([]rune(stringValue(cfg, "description"))) > 500 {
			return true, errors.New("相册页面标题或描述超长")
		}
		return true, nil
	case "sponsor":
		if len([]rune(stringValue(cfg, "title"))) > 100 || len([]rune(stringValue(cfg, "description"))) > 500 || len([]rune(stringValue(cfg, "usage"))) > 2000 {
			return true, errors.New("打赏页面标题、描述或用途说明超长")
		}
		for _, k := range []string{"showSponsorsList", "showComment", "showButtonInPost"} {
			if err := requireBoolField(cfg, k); err != nil {
				return true, err
			}
		}
		methods, ok := cfg["methods"].([]any)
		if !ok || len(methods) > 20 {
			return true, errors.New("打赏方式 methods 必须是数组且不超过 20 项")
		}
		for _, raw := range methods {
			m, ok := raw.(map[string]any)
			if !ok {
				return true, errors.New("打赏方式必须是对象")
			}
			if strings.TrimSpace(stringValue(m, "name")) == "" {
				return true, errors.New("打赏方式名称不能为空")
			}
			if !validImageURL(stringValue(m, "qrCode"), true) || !validLinkURL(stringValue(m, "link"), true) {
				return true, errors.New("打赏方式收款码或打赏链接地址无效")
			}
			if err := requireBoolField(m, "enabled"); err != nil {
				return true, err
			}
		}
		sponsors, ok := cfg["sponsors"].([]any)
		if !ok || len(sponsors) > 500 {
			return true, errors.New("打赏者列表 sponsors 必须是数组且不超过 500 项")
		}
		for _, raw := range sponsors {
			s, ok := raw.(map[string]any)
			if !ok || strings.TrimSpace(stringValue(s, "name")) == "" {
				return true, errors.New("打赏者姓名不能为空")
			}
			if !validImageURL(stringValue(s, "avatar"), true) {
				return true, errors.New("打赏者头像地址无效")
			}
			if d := strings.TrimSpace(stringValue(s, "date")); d != "" {
				if _, err := time.Parse("2006-01-02", d); err != nil {
					return true, errors.New("打赏日期格式应为 YYYY-MM-DD")
				}
			}
		}
		return true, nil
	case "friends":
		if len([]rune(stringValue(cfg, "title"))) > 100 || len([]rune(stringValue(cfg, "description"))) > 500 || len([]rune(stringValue(cfg, "customContent"))) > 50000 {
			return true, errors.New("友链页面标题、描述或自定义内容超长")
		}
		for _, k := range []string{"showCustomContent", "showComment", "randomizeSort"} {
			if err := requireBoolField(cfg, k); err != nil {
				return true, err
			}
		}
		return true, nil
	case "booknav":
		if fav, ok := cfg["favicon"].(map[string]any); ok {
			if err := requireBoolField(fav, "enabled"); err != nil {
				return true, err
			}
			api := strings.TrimSpace(stringValue(fav, "api"))
			if api != "" && (!validHTTPBaseURL(strings.ReplaceAll(api, "{domain}", "example.com"), false)) {
				return true, errors.New("favicon 接口地址必须是合法的 http(s) URL")
			}
			if boolValue(fav, "enabled") && api != "" && !strings.Contains(api, "{domain}") {
				return true, errors.New("favicon 接口地址需包含 {domain} 占位符（或关闭自动获取）")
			}
		} else if raw, exists := cfg["favicon"]; exists {
			_ = raw
			return true, errors.New("favicon 配置必须是对象")
		}
		if err := validateBooknavGroups(cfg["groups"]); err != nil {
			return true, err
		}
		return true, nil
	case "dynamic":
		if len([]rune(stringValue(cfg, "title"))) > 100 || len([]rune(stringValue(cfg, "description"))) > 500 {
			return true, errors.New("动态页面标题或描述超长")
		}
		if !validLinkURL(stringValue(cfg, "profileUrl"), true) {
			return true, errors.New("动态 profileUrl 地址无效")
		}
		if !validLinkURL(stringValue(cfg, "apiUrl"), false) && !strings.HasPrefix(stringValue(cfg, "apiUrl"), "/api") {
			return true, errors.New("动态 apiUrl 必须是站内路径或 http(s) 地址")
		}
		if err := validateRangedNumber(cfg, "itemsPerPage", 1, 100, true); err != nil {
			return true, err
		}
		if err := requireBoolField(cfg, "showComment"); err != nil {
			return true, err
		}
		if memos, ok := cfg["memos"].(map[string]any); ok {
			if err := requireBoolField(memos, "enable"); err != nil {
				return true, err
			}
			if boolValue(memos, "enable") {
				if !validHTTPBaseURL(stringValue(memos, "apiUrl"), false) || strings.TrimSpace(stringValue(memos, "parent")) == "" {
					return true, errors.New("启用 Memos 数据源时请填写有效的实例地址 apiUrl 与用户标识 parent")
				}
			}
		}
		return true, nil
	case "projects":
		if len([]rune(stringValue(cfg, "title"))) > 100 || len([]rune(stringValue(cfg, "description"))) > 500 {
			return true, errors.New("项目页面标题或描述超长")
		}
		return true, nil
	case "bilibili":
		uid := strings.TrimSpace(stringValue(cfg, "uid"))
		if uid != "" {
			for _, r := range uid {
				if r < '0' || r > '9' {
					return true, errors.New("Bilibili UID 必须是纯数字")
				}
			}
		}
		if !validHTTPBaseURL(stringValue(cfg, "apiUrl"), false) {
			return true, errors.New("Bilibili apiUrl 必须是有效的 http(s) 地址")
		}
		return true, nil
	case "bangumi":
		if err := validateEnumField(cfg, "mode", "static", "dynamic"); err != nil {
			return true, err
		}
		if err := validateEnumField(cfg, "nsfw", "off", "blur", "hide"); err != nil {
			return true, err
		}
		if !validHTTPBaseURL(stringValue(cfg, "apiUrl"), false) || !validHTTPBaseURL(stringValue(cfg, "subjectBaseUrl"), false) {
			return true, errors.New("Bangumi apiUrl 或 subjectBaseUrl 必须是有效的 http(s) 地址")
		}
		order, err := stringSliceAny(cfg["categoryOrder"])
		if err != nil || len(order) > 6 {
			return true, errors.New("Bangumi categoryOrder 必须是字符串数组")
		}
		for _, item := range order {
			if !oneOf(item, "anime", "book", "music", "game", "real") {
				return true, errors.New("Bangumi categoryOrder 取值只能是 anime、book、music、game、real")
			}
		}
		return true, nil
	case "vndb":
		if err := validateEnumField(cfg, "mode", "static", "dynamic"); err != nil {
			return true, err
		}
		if err := validateEnumField(cfg, "nsfw", "off", "blur", "hide"); err != nil {
			return true, err
		}
		if !validHTTPBaseURL(stringValue(cfg, "apiUrl"), false) || !validHTTPBaseURL(stringValue(cfg, "vnBaseUrl"), false) {
			return true, errors.New("VNDB apiUrl 或 vnBaseUrl 必须是有效的 http(s) 地址")
		}
		if err := requireBoolField(cfg, "downloadCovers"); err != nil {
			return true, err
		}
		return true, nil
	case "mal":
		if err := validateEnumField(cfg, "nsfw", "off", "blur", "hide"); err != nil {
			return true, err
		}
		for _, k := range []string{"apiUrl", "animeBaseUrl", "mangaBaseUrl"} {
			if !validHTTPBaseURL(stringValue(cfg, k), false) {
				return true, fmt.Errorf("MAL %s 必须是有效的 http(s) 地址", k)
			}
		}
		return true, nil
	case "coverImage":
		for _, k := range []string{"enableInPost", "enableInPostOverlay", "showLoading"} {
			if err := requireBoolField(cfg, k); err != nil {
				return true, err
			}
		}
		rc, ok := cfg["randomCoverImage"].(map[string]any)
		if !ok {
			return true, errors.New("randomCoverImage 必须是对象")
		}
		if err := requireBoolField(rc, "enable"); err != nil {
			return true, err
		}
		apis, err := stringSliceAny(rc["apis"])
		if err != nil || len(apis) > 20 {
			return true, errors.New("randomCoverImage.apis 必须是字符串数组且不超过 20 个")
		}
		for _, api := range apis {
			if strings.TrimSpace(api) != "" && !validHTTPBaseURL(api, false) {
				return true, errors.New("随机封面 API 必须是 http(s) 地址：" + api)
			}
		}
		if !validImageURL(stringValue(rc, "fallback"), true) {
			return true, errors.New("随机封面 fallback 回退图片地址无效")
		}
		return true, nil
	case "musicPlayer":
		if err := validateEnumField(cfg, "mode", "meting", "local"); err != nil {
			return true, err
		}
		if err := validateEnumField(cfg, "playMode", "list", "one", "random"); err != nil {
			return true, err
		}
		for _, k := range []string{"showInNavbar", "showInSidebar", "showLyrics", "autoplay"} {
			if err := requireBoolField(cfg, k); err != nil {
				return true, err
			}
		}
		if err := validateRangedNumber(cfg, "volume", 0, 1, false); err != nil {
			return true, err
		}
		meting, ok := cfg["meting"].(map[string]any)
		if !ok {
			return true, errors.New("meting 配置必须是对象")
		}
		if !oneOf(stringValue(meting, "server"), "netease", "tencent", "kugou", "xiami", "baidu") {
			return true, errors.New("meting.server 不支持的音乐平台")
		}
		if !oneOf(stringValue(meting, "type"), "song", "playlist", "album", "search", "artist") {
			return true, errors.New("meting.type 不支持的类型")
		}
		if api := strings.TrimSpace(stringValue(meting, "api")); api != "" && !validHTTPBaseURL(api, false) {
			return true, errors.New("meting.api 必须是有效的 http(s) 地址模板")
		}
		fallbacks, _ := stringSliceAny(meting["fallbackApis"])
		for _, fb := range fallbacks {
			if strings.TrimSpace(fb) != "" && !validHTTPBaseURL(fb, false) {
				return true, errors.New("meting.fallbackApis 中的地址必须是 http(s) URL")
			}
		}
		if local, ok := cfg["local"].(map[string]any); ok {
			if plRaw, ok := local["playlist"]; ok {
				pl, ok := plRaw.([]any)
				if !ok || len(pl) > 200 {
					return true, errors.New("local.playlist 必须是数组且不超过 200 首")
				}
				for _, item := range pl {
					s, ok := item.(map[string]any)
					if !ok || strings.TrimSpace(stringValue(s, "name")) == "" || strings.TrimSpace(stringValue(s, "url")) == "" {
						return true, errors.New("本地歌曲 name 与 url 不能为空")
					}
					if !validLinkURL(stringValue(s, "url"), false) || !validImageURL(stringValue(s, "cover"), true) {
						return true, errors.New("本地歌曲 url 或封面地址无效")
					}
				}
			}
		}
		return true, nil
	case "mermaid":
		if err := requireBoolField(cfg, "enable"); err != nil {
			return true, err
		}
		if !oneOf(stringValue(cfg, "lightTheme"), "editor-light", "gruvbox-light", "ayu-light") {
			return true, errors.New("Mermaid lightTheme 仅支持 editor-light、gruvbox-light、ayu-light")
		}
		if !oneOf(stringValue(cfg, "darkTheme"), "editor-dark", "one-dark", "gruvbox-dark", "ayu-dark") {
			return true, errors.New("Mermaid darkTheme 仅支持 editor-dark、one-dark、gruvbox-dark、ayu-dark")
		}
		return true, nil
	case "plantuml":
		if err := requireBoolField(cfg, "enable"); err != nil {
			return true, err
		}
		if !validHTTPBaseURL(stringValue(cfg, "server"), false) {
			return true, errors.New("PlantUML server 必须是有效的 http(s) 服务地址")
		}
		if len(stringValue(cfg, "lightTheme")) > 50 || len(stringValue(cfg, "darkTheme")) > 50 {
			return true, errors.New("PlantUML 主题名称过长")
		}
		return true, nil
	case "font":
		if err := requireBoolField(cfg, "enable"); err != nil {
			return true, err
		}
		if err := validateStringList(cfg["selected"], "font.selected", 10, 80); err != nil {
			return true, err
		}
		for _, k := range []string{"bannerTitleFont", "bannerSubtitleFont", "navbarTitleFont", "codeFont"} {
			v := strings.TrimSpace(stringValue(cfg, k))
			if v != "" && v != "system" && !cssVariablePattern.MatchString(v) {
				return true, fmt.Errorf("字体变量 %s 必须是 --font-xxx 形式的 CSS 变量名或留空", k)
			}
		}
		fonts, ok := cfg["fontsList"].([]any)
		if !ok || len(fonts) > 40 {
			return true, errors.New("fontsList 必须是数组且不超过 40 项")
		}
		for _, f := range fonts {
			m, ok := f.(map[string]any)
			if !ok || strings.TrimSpace(stringValue(m, "name")) == "" || strings.TrimSpace(stringValue(m, "cssVariable")) == "" {
				return true, errors.New("字体定义 name 与 cssVariable 不能为空")
			}
			if !cssVariablePattern.MatchString(stringValue(m, "cssVariable")) {
				return true, errors.New("字体 cssVariable 必须以 -- 开头（如 --font-inter）")
			}
			provider := strings.TrimSpace(stringValue(m, "provider"))
			if !oneOf(provider, "google", "fontsource", "local", "bunny", "fontshare", "npm") {
				return true, errors.New("字体 provider 仅支持 google、fontsource、local、bunny、fontshare、npm")
			}
			if w, exists := m["weights"]; exists && w != nil {
				if err := validateStringList(w, "weights", 20, 20); err != nil {
					return true, err
				}
			}
		}
		return true, nil
	case "expressiveCode":
		if len([]rune(stringValue(cfg, "darkTheme"))) > 50 || len([]rune(stringValue(cfg, "lightTheme"))) > 50 {
			return true, errors.New("代码主题名称过长")
		}
		if pc, ok := cfg["pluginCollapsible"].(map[string]any); ok {
			if err := requireBoolField(pc, "enable"); err != nil {
				return true, err
			}
			if err := requireBoolField(pc, "defaultCollapsed"); err != nil {
				return true, err
			}
			if err := validateRangedNumber(pc, "lineThreshold", 1, 500, true); err != nil {
				return true, err
			}
			if err := validateRangedNumber(pc, "previewLines", 1, 200, true); err != nil {
				return true, err
			}
		}
		if pl, ok := cfg["pluginLanguageLogo"].(map[string]any); ok {
			color := stringValue(pl, "color")
			if !oneOf(color, "mono", "original", "theme") && !regexp.MustCompile(`^#[0-9a-fA-F]{6}$`).MatchString(color) {
				return true, errors.New("语言 Logo 颜色 color 仅支持 mono、original、theme 或 #RRGGBB")
			}
			if err := validateStringList(pl["excludedLangs"], "excludedLangs", 50, 40); err != nil {
				return true, err
			}
		}
		return true, nil
	case "sakura":
		for _, k := range []string{"sakuraNum", "limitTimes", "zIndex"} {
			if !isNumber(cfg[k]) {
				return true, fmt.Errorf("樱花配置 %s 必须是数字", k)
			}
		}
		if numberValue(cfg, "sakuraNum") < 1 || numberValue(cfg, "sakuraNum") > 200 {
			return true, errors.New("樱花数量 sakuraNum 必须在 1–200 之间")
		}
		if numberValue(cfg, "limitTimes") < -1 || numberValue(cfg, "limitTimes") > 1000 {
			return true, errors.New("越界限制 limitTimes 必须是 -1 或非负整数")
		}
		size := objectValue(cfg, "size")
		opacity := objectValue(cfg, "opacity")
		speed := objectValue(cfg, "speed")
		if size == nil || opacity == nil || speed == nil {
			return true, errors.New("樱花 size、opacity、speed 配置缺失")
		}
		smin, smax := numberValue(size, "min"), numberValue(size, "max")
		omin, omax := numberValue(opacity, "min"), numberValue(opacity, "max")
		if smin <= 0 || smax < smin || smax > 5 {
			return true, errors.New("樱花尺寸 size.min/max 不合法（需满足 0 < min ≤ max ≤ 5）")
		}
		if omin < 0 || omax > 1 || omax < omin {
			return true, errors.New("樱花不透明度 opacity.min/max 需在 0–1 之间且 min ≤ max")
		}
		fadeSpeed := numberValue(speed, "fadeSpeed")
		if fadeSpeed <= 0 || fadeSpeed > omin {
			return true, errors.New("樱花消失速度 fadeSpeed 必须大于 0 且不大于最小不透明度 opacity.min")
		}
		hv := objectValue(speed, "horizontal")
		vv := objectValue(speed, "vertical")
		if hv == nil || vv == nil || numberValue(hv, "min") > numberValue(hv, "max") || numberValue(vv, "min") > numberValue(vv, "max") {
			return true, errors.New("樱花移动速度 horizontal / vertical 范围不合法（min ≤ max）")
		}
		return true, nil
	case "analytics":
		umami := objectValue(cfg, "umamiAnalytics")
		la51 := objectValue(cfg, "la51Analytics")
		if umami == nil || la51 == nil {
			return true, errors.New("缺少 umamiAnalytics 或 la51Analytics 配置对象")
		}
		if !validHTTPBaseURL(stringValue(umami, "scriptUrl"), true) || !validHTTPBaseURL(stringValue(umami, "replaysScriptUrl"), true) {
			return true, errors.New("Umami 脚本地址必须是有效的 http(s) URL")
		}
		rep := objectValue(umami, "replays")
		if rep != nil {
			if err := validateRangedNumber(rep, "sampleRate", 0, 1, false); err != nil {
				return true, err
			}
			if err := validateEnumField(rep, "maskLevel", "moderate", "strict"); err != nil {
				return true, err
			}
			if err := validateRangedNumber(rep, "maxDuration", 1000, 3600000, true); err != nil {
				return true, err
			}
			if len([]rune(stringValue(rep, "blockSelector"))) > 200 {
				return true, errors.New("Umami blockSelector 过长")
			}
		}
		if sdk := strings.TrimSpace(stringValue(la51, "sdkUrl")); sdk != "" && !validHTTPBaseURL(sdk, false) {
			return true, errors.New("51la 自定义 sdkUrl 必须是有效的 http(s) 地址")
		}
		return true, nil
	case "live2dWidget":
		if err := requireBoolField(cfg, "enable"); err != nil {
			return true, err
		}
		if err := validateLive2DModel(cfg["model"]); err != nil {
			return true, err
		}
		if err := validateEnumField(cfg, "position", "bottom-left", "bottom-right"); err != nil {
			return true, err
		}
		if err := validateEnumField(cfg, "transitionType", "slide", "fade"); err != nil {
			return true, err
		}
		if sz := cfg["size"]; sz != nil {
			switch t := sz.(type) {
			case float64, int:
				if numberValue(map[string]any{"v": sz}, "v") < 50 || numberValue(map[string]any{"v": sz}, "v") > 800 {
					return true, errors.New("Live2D size 数值需在 50–800 之间")
				}
			case map[string]any:
				w, h := numberValue(t, "width"), numberValue(t, "height")
				if w < 50 || w > 800 || h < 50 || h > 800 {
					return true, errors.New("Live2D size.width/height 需在 50–800 之间")
				}
			default:
				return true, errors.New("Live2D size 必须是数字或 {width, height} 对象")
			}
		}
		if err := validateRangedNumber(cfg, "transitionDuration", 0, 10000, true); err != nil {
			return true, err
		}
		menus := objectValue(cfg, "menus")
		if menus != nil {
			if err := validateEnumField(menus, "align", "left", "right"); err != nil {
				return true, err
			}
			for _, k := range []string{"items", "extraItems"} {
				if v, exists := menus[k]; exists {
					if err := validateLive2DMenuItems(v); err != nil {
						return true, err
					}
				}
			}
		}
		tips := objectValue(cfg, "tips")
		if tips != nil {
			for _, k := range []string{"welcomeMessage", "messages"} {
				if v, exists := tips[k]; exists {
					if err := validateStringList(v, "tips."+k, 50, 200); err != nil {
						return true, err
					}
				}
			}
		}
		if err := requireBoolField(objectValue(cfg, "responsive"), "hideOnMobile"); err != nil {
			return true, err
		}
		if resp := objectValue(cfg, "responsive"); resp != nil {
			if err := validateRangedNumber(resp, "mobileBreakpoint", 320, 2560, true); err != nil {
				return true, err
			}
		}
		return true, nil
	case "spineModel":
		if err := requireBoolField(cfg, "enable"); err != nil {
			return true, err
		}
		m := objectValue(cfg, "model")
		if m == nil {
			return true, errors.New("Spine model 配置缺失")
		}
		if p := strings.TrimSpace(stringValue(m, "path")); boolValue(cfg, "enable") && p == "" {
			return true, errors.New("启用 Spine 看板娘时请填写模型 .json 文件路径 model.path")
		} else if p != "" && !strings.HasSuffix(strings.ToLower(p), ".json") {
			return true, errors.New("Spine model.path 必须指向 .json 模型文件")
		}
		if err := validateEnumField(objectValue(cfg, "position"), "corner", "bottom-left", "bottom-right", "top-left", "top-right"); err != nil {
			return true, err
		}
		if sz := objectValue(cfg, "size"); sz != nil {
			if numberValue(sz, "width") < 20 || numberValue(sz, "height") < 20 || numberValue(sz, "width") > 1200 || numberValue(sz, "height") > 1200 {
				return true, errors.New("Spine 容器尺寸 width/height 需在 20–1200 之间")
			}
		}
		if err := validateRangedNumber(cfg, "opacity", 0.05, 1, false); err != nil {
			return true, err
		}
		if inter := objectValue(cfg, "interactive"); inter != nil {
			for _, k := range []string{"clickAnimations", "clickMessages", "idleAnimations"} {
				if v, exists := inter[k]; exists {
					if err := validateStringList(v, "interactive."+k, 50, 300); err != nil {
						return true, err
					}
				}
			}
		}
		if resp := objectValue(cfg, "responsive"); resp != nil {
			if err := validateRangedNumber(resp, "mobileBreakpoint", 320, 2560, true); err != nil {
				return true, err
			}
		}
		return true, nil
	case "feed":
		if err := validateEnumField(cfg, "contentMode", "full", "summary"); err != nil {
			return true, err
		}
		return true, nil
	case "imageOptimization":
		if err := validateEnumField(cfg, "formats", "webp", "avif", "both"); err != nil {
			return true, err
		}
		if err := validateRangedNumber(cfg, "quality", 1, 100, true); err != nil {
			return true, err
		}
		if err := validateStringList(cfg["noReferrerDomains"], "noReferrerDomains", 100, 120); err != nil {
			return true, err
		}
		return true, nil
	}
	return false, nil
}

func stringSliceAny(raw any) ([]string, error) {
	items, ok := raw.([]any)
	if !ok {
		return nil, errors.New("not slice")
	}
	out := make([]string, 0, len(items))
	for _, item := range items {
		s, ok := item.(string)
		if !ok {
			return nil, errors.New("not string")
		}
		out = append(out, s)
	}
	return out, nil
}
