package model

import (
	"encoding/json"
	"net/url"
	"strings"
	"unicode/utf8"
)

// ThemeConfig is the public-site appearance and content configuration that the
// administrator can change at runtime. It is persisted as JSON in
// site_settings.theme_config so extending the theme does not require a new
// database column for every switch.
type ThemeConfig struct {
	ThemeHue              int                     `json:"theme_hue"`
	DefaultMode           string                  `json:"default_mode"`
	SiteStartDate         string                  `json:"site_start_date"`
	NavbarTitle           string                  `json:"navbar_title"`
	NavbarLogo            string                  `json:"navbar_logo"`
	Favicon               string                  `json:"favicon"`
	CopyrightName         string                  `json:"copyright_name"`
	PoweredBy             string                  `json:"powered_by"`
	PostsPerPage          int                     `json:"posts_per_page"`
	PostList              ThemePostListConfig     `json:"post_list"`
	CategoryBar           bool                    `json:"category_bar"`
	FoldArticle           bool                    `json:"fold_article"`
	SidebarEnabled        bool                    `json:"sidebar_enabled"`
	SidebarPosition       string                  `json:"sidebar_position"`
	HideSidebarOnPostPage bool                    `json:"hide_sidebar_on_post_page"`
	PostNavigation        bool                    `json:"post_navigation"`
	RelatedPosts          bool                    `json:"related_posts"`
	Share                 bool                    `json:"share"`
	CommentsEnabled       bool                    `json:"comments_enabled"`
	CommentsReview        bool                    `json:"comments_review"`
	AboutContent          string                  `json:"about_content"`
	NavLinks              []ThemeNavLink          `json:"nav_links"`
	SocialLinks           []ThemeSocialLink       `json:"social_links"`
	Banner                ThemeBannerConfig       `json:"banner"`
	Announcement          ThemeAnnouncementConfig `json:"announcement"`
	Sidebar               ThemeSidebarConfig      `json:"sidebar"`
}

type ThemeNavLink struct {
	Name     string         `json:"name"`
	URL      string         `json:"url"`
	Icon     string         `json:"icon"`
	External bool           `json:"external"`
	Children []ThemeNavLink `json:"children,omitempty"`
}

type ThemeSocialLink struct {
	Name     string `json:"name"`
	Icon     string `json:"icon"`
	URL      string `json:"url"`
	ShowName bool   `json:"show_name"`
}

type ThemePostListConfig struct {
	Mode             string `json:"mode"`
	DescriptionLines int    `json:"description_lines"`
	ShowCover        bool   `json:"show_cover"`
	ShowPublished    bool   `json:"show_published"`
	ShowCategory     bool   `json:"show_category"`
	ShowTags         bool   `json:"show_tags"`
	TagCount         int    `json:"tag_count"`
	ShowStats        bool   `json:"show_stats"`
	ShowWords        bool   `json:"show_words"`
	ShowReadingTime  bool   `json:"show_reading_time"`
}

type ThemeBannerConfig struct {
	Enable     bool     `json:"enable"`
	Mode       string   `json:"mode"`
	Desktop    []string `json:"desktop"`
	Mobile     []string `json:"mobile"`
	DimOpacity float64  `json:"dim_opacity"`
	Title      string   `json:"title"`
	Subtitles  []string `json:"subtitles"`
	Typewriter bool     `json:"typewriter"`
	Interval   int      `json:"interval"`
	Transition string   `json:"transition"`
}

type ThemeAnnouncementConfig struct {
	Enable      bool   `json:"enable"`
	Title       string `json:"title"`
	Content     string `json:"content"`
	Closable    bool   `json:"closable"`
	LinkEnabled bool   `json:"link_enabled"`
	LinkText    string `json:"link_text"`
	LinkURL     string `json:"link_url"`
	External    bool   `json:"external"`
}

type ThemeWidget struct {
	Type              string `json:"type"`
	Enable            bool   `json:"enable"`
	CollapseThreshold int    `json:"collapse_threshold"`
	HideOnPostPage    bool   `json:"hide_on_post_page"`
}

type ThemeSidebarConfig struct {
	Left   []ThemeWidget `json:"left"`
	Right  []ThemeWidget `json:"right"`
	Mobile []ThemeWidget `json:"mobile"`
}

const defaultAboutContent = `## 关于这个站点

这是一个使用 Go、React 与 MySQL 构建的全栈博客。公开阅读站点采用 Firefly 主题的视觉语言：横幅壁纸、玻璃拟态导航栏、个人资料侧栏、卡片式文章列表，以及覆盖归档、分类、标签和搜索的完整阅读路径。

## 我在做什么

- 用 Go 构建可维护的后端服务，关注边界、可观测性与失败处理。
- 把前端当作产品来打磨，重视可访问性、响应式与阅读体验。
- 持续写作与复盘，让经验可以被检索、被讨论，也被时间检验。

## 联系我

如果你对文章内容有疑问，或者想聊聊工程实践，欢迎通过侧栏或页脚的联系方式与我交流。`

// DefaultThemeConfig mirrors the defaults that used to live in the frontend
// firefly.ts file. It is also the merge base when stored JSON omits a field.
func DefaultThemeConfig() ThemeConfig {
	return ThemeConfig{
		ThemeHue:      165,
		DefaultMode:   "system",
		SiteStartDate: "2025-01-01",
		NavbarTitle:   "",
		NavbarLogo:    "/firefly/logo-light.png",
		Favicon:       "/favicon.svg",
		CopyrightName: "",
		PoweredBy:     "Powered by GoPress & Firefly",
		PostsPerPage:  8,
		PostList: ThemePostListConfig{
			Mode: "list", DescriptionLines: 2, ShowCover: true,
			ShowPublished: true, ShowCategory: true, ShowTags: true, TagCount: 3,
			ShowStats: true, ShowWords: true, ShowReadingTime: true,
		},
		CategoryBar:           true,
		FoldArticle:           true,
		SidebarEnabled:        true,
		SidebarPosition:       "both",
		HideSidebarOnPostPage: false,
		PostNavigation:        true,
		RelatedPosts:          true,
		Share:                 true,
		CommentsEnabled:       true,
		CommentsReview:        false,
		AboutContent:          defaultAboutContent,
		NavLinks: []ThemeNavLink{
			{Name: "主页", URL: "/", Icon: "home"},
			{
				Name: "文章", URL: "#", Icon: "article", Children: []ThemeNavLink{
					{Name: "归档", URL: "/archive", Icon: "archive"},
					{Name: "分类", URL: "/categories", Icon: "folder"},
					{Name: "标签", URL: "/tags", Icon: "tag"},
				},
			},
			{
				Name: "关于", URL: "#", Icon: "info", Children: []ThemeNavLink{
					{Name: "关于我", URL: "/about", Icon: "info"},
					{Name: "全部文章", URL: "/posts", Icon: "article"},
				},
			},
		},
		SocialLinks: []ThemeSocialLink{
			{Name: "Email", Icon: "mail", URL: "mailto:"},
			{Name: "RSS", Icon: "rss", URL: "/api/v1/feed.xml"},
		},
		Banner: ThemeBannerConfig{
			Enable: true,
			Mode:   "banner",
			Desktop: []string{
				"/firefly/wallpaper/d1.avif",
				"/firefly/wallpaper/d2.avif",
				"/firefly/wallpaper/d3.avif",
				"/firefly/wallpaper/d4.avif",
				"/firefly/wallpaper/d5.avif",
				"/firefly/wallpaper/d6.avif",
			},
			Mobile: []string{
				"/firefly/mobile/m1.avif",
				"/firefly/mobile/m2.avif",
				"/firefly/mobile/m3.avif",
				"/firefly/mobile/m4.avif",
				"/firefly/mobile/m5.avif",
				"/firefly/mobile/m6.avif",
			},
			DimOpacity: 0.2,
			Title:      "",
			Subtitles: []string{
				"记录代码、系统与工程实践",
				"保持好奇，持续构建",
				"把经验写下来，让时间检验",
			},
			Typewriter: true,
			Interval:   6000,
			Transition: "zoom",
		},
		Announcement: ThemeAnnouncementConfig{
			Enable:      false,
			Title:       "",
			Content:     "",
			Closable:    true,
			LinkEnabled: false,
			LinkText:    "了解更多",
			LinkURL:     "/about",
		},
		Sidebar: ThemeSidebarConfig{
			Left: []ThemeWidget{
				{Type: "profile", Enable: true},
				{Type: "announcement", Enable: true},
				{Type: "categories", Enable: true, CollapseThreshold: 5},
				{Type: "tags", Enable: true, CollapseThreshold: 10},
			},
			Right: []ThemeWidget{
				{Type: "stats", Enable: true},
				{Type: "site_info", Enable: true},
			},
			Mobile: []ThemeWidget{
				{Type: "profile", Enable: true},
				{Type: "announcement", Enable: true},
				{Type: "categories", Enable: true, CollapseThreshold: 5},
				{Type: "tags", Enable: true, CollapseThreshold: 10},
				{Type: "stats", Enable: true},
			},
		},
	}
}

// ParseThemeConfig merges the stored JSON over the defaults. Unknown keys are
// ignored and malformed JSON falls back to defaults instead of breaking the
// public site.
func ParseThemeConfig(raw string) ThemeConfig {
	cfg := DefaultThemeConfig()
	if strings.TrimSpace(raw) == "" {
		return cfg
	}
	_ = json.Unmarshal([]byte(raw), &cfg)
	NormalizeThemeConfig(&cfg)
	return cfg
}

// NormalizeThemeConfig clamps values that would break the public layout and
// drops links with unsafe URL schemes (for example javascript:).
func NormalizeThemeConfig(cfg *ThemeConfig) {
	if cfg.ThemeHue < 0 || cfg.ThemeHue > 360 {
		cfg.ThemeHue = 165
	}
	switch cfg.DefaultMode {
	case "light", "dark", "system":
	default:
		cfg.DefaultMode = "system"
	}
	if cfg.PostsPerPage < 1 || cfg.PostsPerPage > 50 {
		cfg.PostsPerPage = 8
	}
	if cfg.PostList.Mode != "list" && cfg.PostList.Mode != "grid" {
		cfg.PostList.Mode = "list"
	}
	if cfg.PostList.DescriptionLines < 1 || cfg.PostList.DescriptionLines > 10 {
		cfg.PostList.DescriptionLines = 2
	}
	if cfg.PostList.TagCount < 0 || cfg.PostList.TagCount > 10 {
		cfg.PostList.TagCount = 3
	}
	switch cfg.SidebarPosition {
	case "left", "right", "both":
	default:
		cfg.SidebarPosition = "both"
	}
	cfg.SiteStartDate = truncateRunes(cfg.SiteStartDate, 10)
	cfg.NavbarTitle = truncateRunes(strings.TrimSpace(cfg.NavbarTitle), 100)
	cfg.NavbarLogo = sanitizeThemeURL(cfg.NavbarLogo, 500)
	cfg.Favicon = sanitizeThemeURL(cfg.Favicon, 500)
	cfg.CopyrightName = truncateRunes(strings.TrimSpace(cfg.CopyrightName), 100)
	cfg.PoweredBy = truncateRunes(strings.TrimSpace(cfg.PoweredBy), 255)
	cfg.AboutContent = truncateRunes(cfg.AboutContent, 20000)

	cfg.NavLinks = normalizeNavLinks(cfg.NavLinks)
	cfg.SocialLinks = normalizeSocialLinks(cfg.SocialLinks)

	if cfg.Banner.Mode != "banner" && cfg.Banner.Mode != "fullscreen" && cfg.Banner.Mode != "none" {
		cfg.Banner.Mode = "banner"
	}
	if cfg.Banner.Mode == "none" {
		cfg.Banner.Enable = false
	}
	cfg.Banner.Desktop = normalizeImageList(cfg.Banner.Desktop)
	cfg.Banner.Mobile = normalizeImageList(cfg.Banner.Mobile)
	if cfg.Banner.DimOpacity < 0 || cfg.Banner.DimOpacity > 1 {
		cfg.Banner.DimOpacity = 0.2
	}
	cfg.Banner.Title = truncateRunes(strings.TrimSpace(cfg.Banner.Title), 200)
	cfg.Banner.Subtitles = normalizeTextList(cfg.Banner.Subtitles, 200, 10)
	if cfg.Banner.Interval < 1000 || cfg.Banner.Interval > 60000 {
		cfg.Banner.Interval = 6000
	}
	if cfg.Banner.Transition != "fade" && cfg.Banner.Transition != "zoom" {
		cfg.Banner.Transition = "zoom"
	}

	cfg.Announcement.Title = truncateRunes(strings.TrimSpace(cfg.Announcement.Title), 100)
	cfg.Announcement.Content = truncateRunes(cfg.Announcement.Content, 2000)
	cfg.Announcement.LinkText = truncateRunes(strings.TrimSpace(cfg.Announcement.LinkText), 50)
	cfg.Announcement.LinkURL = sanitizeThemeURL(cfg.Announcement.LinkURL, 500)
	if !cfg.Announcement.LinkEnabled || cfg.Announcement.LinkURL == "" {
		cfg.Announcement.LinkEnabled = false
	}

	cfg.Sidebar.Left = normalizeWidgets(cfg.Sidebar.Left)
	cfg.Sidebar.Right = normalizeWidgets(cfg.Sidebar.Right)
	cfg.Sidebar.Mobile = normalizeWidgets(cfg.Sidebar.Mobile)
}

func normalizeNavLinks(links []ThemeNavLink) []ThemeNavLink {
	result := make([]ThemeNavLink, 0, len(links))
	for _, link := range links {
		if len(result) >= 12 {
			break
		}
		name := truncateRunes(strings.TrimSpace(link.Name), 50)
		linkURL := sanitizeThemeURL(link.URL, 500)
		if name == "" || linkURL == "" {
			continue
		}
		item := ThemeNavLink{
			Name: name, URL: linkURL, Icon: truncateRunes(strings.TrimSpace(link.Icon), 30),
			External: link.External && isExternalURL(linkURL),
		}
		children := make([]ThemeNavLink, 0, len(link.Children))
		for _, child := range link.Children {
			if len(children) >= 20 {
				break
			}
			childName := truncateRunes(strings.TrimSpace(child.Name), 50)
			childURL := sanitizeThemeURL(child.URL, 500)
			if childName == "" || childURL == "" {
				continue
			}
			children = append(children, ThemeNavLink{
				Name: childName, URL: childURL, Icon: truncateRunes(strings.TrimSpace(child.Icon), 30),
				External: child.External && isExternalURL(childURL),
			})
		}
		item.Children = children
		result = append(result, item)
	}
	return result
}

func normalizeSocialLinks(links []ThemeSocialLink) []ThemeSocialLink {
	result := make([]ThemeSocialLink, 0, len(links))
	for _, link := range links {
		if len(result) >= 12 {
			break
		}
		name := truncateRunes(strings.TrimSpace(link.Name), 50)
		linkURL := sanitizeThemeURL(link.URL, 500)
		if name == "" || linkURL == "" {
			continue
		}
		result = append(result, ThemeSocialLink{
			Name: name, Icon: truncateRunes(strings.TrimSpace(link.Icon), 30),
			URL: linkURL, ShowName: link.ShowName,
		})
	}
	return result
}

func normalizeImageList(values []string) []string {
	result := make([]string, 0, len(values))
	for _, value := range values {
		if len(result) >= 20 {
			break
		}
		if cleaned := sanitizeThemeURL(value, 500); cleaned != "" {
			result = append(result, cleaned)
		}
	}
	return result
}

func normalizeTextList(values []string, maxRunes, maxItems int) []string {
	result := make([]string, 0, len(values))
	for _, value := range values {
		if len(result) >= maxItems {
			break
		}
		if cleaned := strings.TrimSpace(value); cleaned != "" {
			result = append(result, truncateRunes(cleaned, maxRunes))
		}
	}
	return result
}

func normalizeWidgets(widgets []ThemeWidget) []ThemeWidget {
	allowed := map[string]struct{}{
		"profile": {}, "announcement": {}, "categories": {},
		"tags": {}, "stats": {}, "site_info": {},
	}
	result := make([]ThemeWidget, 0, len(widgets))
	seen := make(map[string]struct{}, len(widgets))
	for _, widget := range widgets {
		if len(result) >= 8 {
			break
		}
		kind := strings.TrimSpace(widget.Type)
		if _, ok := allowed[kind]; !ok {
			continue
		}
		if _, ok := seen[kind]; ok {
			continue
		}
		seen[kind] = struct{}{}
		threshold := widget.CollapseThreshold
		if threshold < 0 || threshold > 100 {
			threshold = 0
		}
		result = append(result, ThemeWidget{
			Type: kind, Enable: widget.Enable,
			CollapseThreshold: threshold, HideOnPostPage: widget.HideOnPostPage,
		})
	}
	return result
}

// sanitizeThemeURL allows site-relative paths plus http, https and mailto.
// Anything else (notably javascript:) becomes an empty string and is dropped.
func sanitizeThemeURL(raw string, maxRunes int) string {
	value := strings.TrimSpace(raw)
	if value == "" {
		return ""
	}
	if strings.HasPrefix(value, "/") && !strings.HasPrefix(value, "//") {
		return truncateRunes(value, maxRunes)
	}
	if value == "#" {
		return value
	}
	parsed, err := url.Parse(value)
	if err != nil || parsed.Scheme == "" {
		return ""
	}
	switch strings.ToLower(parsed.Scheme) {
	case "http", "https", "mailto":
		return truncateRunes(value, maxRunes)
	default:
		return ""
	}
}

func isExternalURL(value string) bool {
	return strings.HasPrefix(value, "http://") || strings.HasPrefix(value, "https://")
}

func truncateRunes(value string, max int) string {
	if utf8.RuneCountInString(value) <= max {
		return value
	}
	return string([]rune(value)[:max])
}
