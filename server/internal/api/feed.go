package api

import (
	"encoding/xml"
	"fmt"
	"html"
	"net/url"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"

	"firefly/internal/content"
)

type rssDocument struct {
	XMLName      xml.Name   `xml:"rss"`
	Version      string     `xml:"version,attr"`
	XMLNSContent string     `xml:"xmlns:content,attr,omitempty"`
	Channel      rssChannel `xml:"channel"`
}

type rssChannel struct {
	Title       string    `xml:"title"`
	Link        string    `xml:"link"`
	Description string    `xml:"description"`
	Language    string    `xml:"language"`
	LastBuild   string    `xml:"lastBuildDate,omitempty"`
	Items       []rssItem `xml:"item"`
}

type rssItem struct {
	Title       string `xml:"title"`
	Link        string `xml:"link"`
	GUID        string `xml:"guid"`
	Description string `xml:"description"`
	Content     string `xml:"content:encoded,omitempty"`
	PubDate     string `xml:"pubDate"`
	Category    string `xml:"category,omitempty"`
}

type atomDocument struct {
	XMLName  xml.Name    `xml:"feed"`
	XMLNS    string      `xml:"xmlns,attr"`
	ID       string      `xml:"id"`
	Title    string      `xml:"title"`
	Subtitle string      `xml:"subtitle,omitempty"`
	Updated  string      `xml:"updated"`
	Links    []atomLink  `xml:"link"`
	Entries  []atomEntry `xml:"entry"`
}

type atomLink struct {
	Rel  string `xml:"rel,attr,omitempty"`
	Href string `xml:"href,attr"`
}

type atomEntry struct {
	ID        string     `xml:"id"`
	Title     string     `xml:"title"`
	Updated   string     `xml:"updated"`
	Published string     `xml:"published"`
	Links     []atomLink `xml:"link"`
	Summary   atomText   `xml:"summary"`
	Content   *atomText  `xml:"content,omitempty"`
}

type atomText struct {
	Type string `xml:"type,attr"`
	Body string `xml:",chardata"`
}

func (s *Server) siteBaseURL(c *gin.Context) string {
	site, _ := s.effectiveConfig("site")
	base := strings.TrimRight(strings.TrimSpace(stringValue(site, "siteURL")), "/")
	if base == "" {
		base = strings.TrimRight(strings.TrimSpace(s.cfg.BaseURL), "/")
	}
	if base == "" {
		scheme := "http"
		if forwarded := strings.TrimSpace(strings.Split(c.GetHeader("X-Forwarded-Proto"), ",")[0]); forwarded == "https" || forwarded == "http" {
			scheme = forwarded
		} else if c.Request.TLS != nil {
			scheme = "https"
		}
		base = scheme + "://" + c.Request.Host
	}
	return base
}

func plainExcerpt(raw string, limit int) string {
	text := strings.TrimSpace(tagPattern.ReplaceAllString(raw, " "))
	text = strings.Join(strings.Fields(text), " ")
	runes := []rune(text)
	if len(runes) > limit {
		return string(runes[:limit]) + "…"
	}
	return text
}

// subscriptionBody 返回订阅条目正文：加密文章绝不输出正文，summary 模式仅输出摘要。
func (s *Server) subscriptionBody(post content.Post, mode string) (summary string, full string) {
	summary = strings.TrimSpace(post.Description)
	if post.Password != "" {
		// 加密文章：仅使用显式填写的描述元数据，绝不从正文回退截取摘要。
		if summary == "" {
			summary = "本文已加密，请访问站点输入密码后阅读。"
		}
		return summary, ""
	}
	if summary == "" {
		summary = plainExcerpt(post.Raw, 200)
	}
	if mode != "full" {
		return summary, ""
	}
	bodyHTML := strings.TrimSpace(post.HTML)
	if bodyHTML == "" {
		if rendered, err := s.content.Render(post.Raw); err == nil {
			bodyHTML = rendered
		}
	}
	return summary, bodyHTML
}

func (s *Server) feed(c *gin.Context) {
	site, _ := s.effectiveConfig("site")
	feedCfg, _ := s.effectiveConfig("feed")
	mode := stringValue(feedCfg, "contentMode")
	if !oneOf(mode, "full", "summary") {
		mode = "full"
	}
	base := s.siteBaseURL(c)
	channel := rssChannel{
		Title: stringValue(site, "title"), Link: base + "/", Description: stringValue(site, "description"),
		Language: defaultNonEmpty(stringValue(site, "lang"), "zh-CN"),
		Items:    make([]rssItem, 0),
	}
	posts := s.content.AllPublic()
	if len(posts) > 20 {
		posts = posts[:20]
	}
	for _, post := range posts {
		link := base + "/posts/" + url.PathEscape(post.Slug)
		summary, full := s.subscriptionBody(post, mode)
		channel.Items = append(channel.Items, rssItem{
			Title: post.Title, Link: link, GUID: link, Description: summary, Content: full,
			PubDate: post.Published.UTC().Format(time.RFC1123Z), Category: post.Category,
		})
	}
	if latest := s.content.LastUpdated(); !latest.IsZero() {
		channel.LastBuild = latest.UTC().Format(time.RFC1123Z)
	}
	doc := rssDocument{
		Version: "2.0", XMLNSContent: "http://purl.org/rss/1.0/modules/content/",
		Channel: channel,
	}
	body, err := xml.MarshalIndent(doc, "", "  ")
	if err != nil {
		c.Data(500, "application/xml; charset=utf-8", []byte("<?xml version=\"1.0\"?><error/>"))
		return
	}
	c.Data(200, "application/rss+xml; charset=utf-8", append([]byte(xml.Header), body...))
}

func (s *Server) atomFeed(c *gin.Context) {
	site, _ := s.effectiveConfig("site")
	feedCfg, _ := s.effectiveConfig("feed")
	mode := stringValue(feedCfg, "contentMode")
	if !oneOf(mode, "full", "summary") {
		mode = "full"
	}
	base := s.siteBaseURL(c)
	updated := s.content.LastUpdated()
	if updated.IsZero() {
		updated = time.Now()
	}
	doc := atomDocument{
		XMLNS: "http://www.w3.org/2005/Atom", ID: base + "/", Title: stringValue(site, "title"),
		Subtitle: stringValue(site, "description"), Updated: updated.UTC().Format(time.RFC3339),
		Links: []atomLink{{Rel: "alternate", Href: base + "/"}, {Rel: "self", Href: base + "/atom.xml"}},
	}
	posts := s.content.AllPublic()
	if len(posts) > 20 {
		posts = posts[:20]
	}
	for _, post := range posts {
		link := base + "/posts/" + url.PathEscape(post.Slug)
		summary, full := s.subscriptionBody(post, mode)
		entry := atomEntry{
			ID: link, Title: post.Title, Updated: post.Updated.UTC().Format(time.RFC3339),
			Published: post.Published.UTC().Format(time.RFC3339), Links: []atomLink{{Href: link}},
			Summary: atomText{Type: "html", Body: summary},
		}
		if full != "" {
			entry.Content = &atomText{Type: "html", Body: full}
		}
		doc.Entries = append(doc.Entries, entry)
	}
	body, err := xml.MarshalIndent(doc, "", "  ")
	if err != nil {
		c.Data(500, "application/xml; charset=utf-8", []byte("<?xml version=\"1.0\"?><error/>"))
		return
	}
	c.Data(200, "application/atom+xml; charset=utf-8", append([]byte(xml.Header), body...))
}

func defaultNonEmpty(value, fallback string) string {
	if strings.TrimSpace(value) == "" {
		return fallback
	}
	return value
}

// llmsTxt 按 llms.txt 规范输出站点说明、已开启页面和最近文章索引。
func (s *Server) llmsTxt(c *gin.Context) {
	site, _ := s.effectiveConfig("site")
	base := s.siteBaseURL(c)
	var b strings.Builder
	b.WriteString("# " + defaultNonEmpty(stringValue(site, "title"), "Firefly") + "\n\n")
	if desc := strings.TrimSpace(stringValue(site, "description")); desc != "" {
		b.WriteString("> " + strings.Join(strings.Fields(desc), " ") + "\n\n")
	}
	b.WriteString("## 主要页面\n\n")
	b.WriteString("- [主页](" + base + "/)：站点首页与最新文章\n")
	pageLinks := []struct {
		feature string
		title   string
		path    string
	}{
		{"archive", "归档", "/archive"}, {"categories", "分类", "/categories"}, {"tags", "标签", "/tags"},
		{"series", "文章系列", "/series"}, {"dynamic", "动态", "/dynamic"}, {"friends", "友链", "/friends"},
		{"gallery", "相册", "/gallery"}, {"booknav", "书签导航", "/booknav"}, {"sponsor", "打赏", "/sponsor"},
		{"projects", "项目", "/projects"}, {"guestbook", "留言板", "/guestbook"}, {"about", "关于", "/about"},
	}
	for _, item := range pageLinks {
		if s.featureEnabled(item.feature) {
			b.WriteString("- [" + item.title + "](" + base + item.path + ")\n")
		}
	}
	b.WriteString("\n## 最近文章\n\n")
	posts := s.content.AllPublic()
	if len(posts) > 30 {
		posts = posts[:30]
	}
	for _, post := range posts {
		link := base + "/posts/" + url.PathEscape(post.Slug)
		desc := strings.TrimSpace(post.Description)
		if desc != "" {
			b.WriteString("- [" + post.Title + "](" + link + "): " + strings.Join(strings.Fields(desc), " ") + "\n")
		} else {
			b.WriteString("- [" + post.Title + "](" + link + ")\n")
		}
	}
	c.Data(200, "text/markdown; charset=utf-8", []byte(b.String()))
}

func wrapRunes(text string, width, maxLines int) []string {
	runes := []rune(strings.TrimSpace(text))
	lines := make([]string, 0, maxLines)
	for len(runes) > 0 && len(lines) < maxLines {
		cut := width
		if len(runes) < cut {
			cut = len(runes)
		}
		if len(lines) == maxLines-1 && len(runes) > width {
			cut = width - 1
			if cut < 1 {
				cut = 1
			}
			lines = append(lines, string(runes[:cut])+"…")
			return lines
		}
		lines = append(lines, string(runes[:cut]))
		runes = runes[cut:]
	}
	return lines
}

// ogImageSVG 生成 1200x630 的 OpenGraph SVG 分享卡（纯标准库，零外部依赖）。
func (s *Server) ogImageSVG(c *gin.Context) {
	slug := strings.TrimSuffix(c.Param("slug"), ".svg")
	post, err := s.content.Get(slug)
	if err != nil {
		response404Plain(c)
		return
	}
	site, _ := s.effectiveConfig("site")
	display, _ := s.effectiveConfig("displaySettings")
	title := stringValue(site, "title")
	hue := int(numberValue(display, "hue"))
	if hue < 0 || hue > 360 {
		hue = 165
	}
	lines := wrapRunes(post.Title, 22, 3)
	var textLines strings.Builder
	for i, line := range lines {
		y := 250 + i*76
		textLines.WriteString(fmt.Sprintf(`<text x="90" y="%d" font-family="'PingFang SC','Microsoft YaHei',system-ui,sans-serif" font-size="56" font-weight="700" fill="#ffffff">%s</text>`+"\n", y, html.EscapeString(line)))
	}
	subtitle := strings.TrimSpace(post.Description)
	if utf8.RuneCountInString(subtitle) > 56 {
		subtitle = string([]rune(subtitle)[:56]) + "…"
	}
	svg := fmt.Sprintf(`<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%%" stop-color="hsl(%d, 52%%, 22%%)"/>
      <stop offset="100%%" stop-color="hsl(%d, 62%%, 12%%)"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <circle cx="1040" cy="120" r="260" fill="hsl(%d, 70%%, 50%%)" opacity="0.18"/>
  <circle cx="120" cy="560" r="180" fill="hsl(%d, 70%%, 60%%)" opacity="0.12"/>
  <text x="90" y="110" font-family="system-ui,sans-serif" font-size="30" font-weight="600" fill="hsl(%d, 85%%, 78%%)">%s</text>
  %s
  <text x="90" y="520" font-family="system-ui,sans-serif" font-size="24" fill="#d6e4df">%s</text>
  <text x="90" y="575" font-family="system-ui,sans-serif" font-size="20" fill="#9fbab1">%s · %s</text>
</svg>`,
		hue, (hue+40)%360, hue, hue, hue, html.EscapeString(title), textLines.String(),
		html.EscapeString(subtitle), post.Published.Format("2006-01-02"), strconv.Itoa(post.WordCount)+" 字")
	c.Header("Cache-Control", "public, max-age=3600")
	c.Data(200, "image/svg+xml; charset=utf-8", []byte(svg))
}

func response404Plain(c *gin.Context) {
	c.Data(404, "text/plain; charset=utf-8", []byte("not found"))
}
