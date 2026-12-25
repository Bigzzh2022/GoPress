package api

import (
	"database/sql"
	"encoding/json"
	"errors"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"firefly/internal/content"
	"firefly/internal/response"
)

type projectLink struct {
	Label string `json:"label"`
	Icon  string `json:"icon"`
	Value string `json:"value"`
}

type projectInput struct {
	Slug        string          `json:"slug"`
	Title       string          `json:"title"`
	Published   json.RawMessage `json:"published"`
	Draft       *bool           `json:"draft"`
	Order       *int            `json:"order"`
	Description string          `json:"description"`
	Image       string          `json:"image"`
	Tags        []string        `json:"tags"`
	Links       []projectLink   `json:"links"`
	Link        []projectLink   `json:"link"`
	Status      string          `json:"status"`
	Lang        string          `json:"lang"`
	Content     string          `json:"content"`
}

var knownProjectStatuses = map[string]bool{"planning": true, "developing": true, "published": true, "archived": true}

func validateProjectInput(input projectInput) string {
	title := strings.TrimSpace(input.Title)
	if title == "" || len([]rune(title)) > 150 {
		return "项目标题不能为空且不超过 150 字"
	}
	if len([]rune(input.Description)) > 1000 {
		return "项目描述不能超过 1000 字"
	}
	if input.Image != "" && !validImageURL(input.Image, true) {
		return "项目封面图地址无效"
	}
	links := input.Links
	if len(links) == 0 {
		links = input.Link
	}
	if len(links) > 20 {
		return "项目外链按钮最多 20 个"
	}
	for _, item := range links {
		if strings.TrimSpace(item.Label) == "" || strings.TrimSpace(item.Value) == "" {
			return "项目外链按钮的 label 与 value 不能为空"
		}
		if !validLinkURL(item.Value, false) {
			return "项目外链地址无效：" + item.Value
		}
	}
	return ""
}

func normalizeProjectSlug(raw, title string, existingIDs map[string]bool) string {
	slug := strings.TrimSpace(raw)
	if slug == "" {
		slug = content.Slugify(title)
	}
	slug = strings.Trim(slug, "-")
	if len(slug) > 120 {
		slug = strings.Trim(slug[:120], "-")
	}
	if slug == "" {
		slug = "project-" + randomToken(3)
	}
	base := slug
	for i := 2; existingIDs[slug]; i++ {
		slug = base
		if len(base) > 114 {
			base = base[:114]
		}
		slug = base + "-" + strconv.Itoa(i)
	}
	return slug
}

func projectStatusOrDefault(raw string) string {
	s := strings.TrimSpace(raw)
	if s == "" {
		return "published"
	}
	return s
}

func (s *Server) scanProjectRows(rows *sql.Rows, includeContent bool) (map[string]any, error) {
	var slug, title, published, description, image, tagsJSON, linksJSON, status, lang, body, createdAt, updatedAt string
	var draft, order int
	if err := rows.Scan(&slug, &title, &published, &draft, &order, &description, &image, &tagsJSON, &linksJSON, &status, &lang, &body, &createdAt, &updatedAt); err != nil {
		return nil, err
	}
	tags := []string{}
	_ = json.Unmarshal([]byte(tagsJSON), &tags)
	links := []projectLink{}
	_ = json.Unmarshal([]byte(linksJSON), &links)
	if links == nil {
		links = []projectLink{}
	}
	item := gin.H{
		"id": slug, "slug": slug, "title": title, "published": published, "published_at": published,
		"draft": draft == 1, "order": order, "description": description, "image": image,
		"tags": tags, "links": links, "link": links, "status": status, "statusKnown": knownProjectStatuses[status],
		"lang": lang, "createdAt": createdAt, "updatedAt": updatedAt,
	}
	if includeContent {
		item["content"] = body
	}
	return item, nil
}

const projectSelectColumns = `slug, title, published, draft, sort_order, description, image, tags, links, status, lang, content, created_at, updated_at`

func (s *Server) queryProjects(includeDraft bool) ([]gin.H, error) {
	where := ""
	if !includeDraft {
		where = " WHERE draft = 0"
	}
	rows, err := s.db.DB.Query(`SELECT ` + projectSelectColumns + ` FROM projects` + where +
		` ORDER BY sort_order DESC, published DESC, title ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := make([]gin.H, 0)
	for rows.Next() {
		item, err := s.scanProjectRows(rows, true)
		if err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	return items, nil
}

func (s *Server) listProjects(c *gin.Context) {
	if !s.featureEnabled("projects") {
		response.NotFound(c, "项目页面已在站点设置中关闭")
		return
	}
	items, err := s.queryProjects(false)
	if err != nil {
		response.Internal(c)
		return
	}
	statusFilter := strings.TrimSpace(c.Query("status"))
	keyword := strings.ToLower(strings.TrimSpace(c.Query("keyword")))
	filtered := make([]gin.H, 0, len(items))
	for _, item := range items {
		if statusFilter != "" && statusFilter != "all" && item["status"] != statusFilter {
			continue
		}
		if keyword != "" {
			tags, _ := json.Marshal(item["tags"])
			hay := strings.ToLower(item["title"].(string) + " " + item["description"].(string) + " " + string(tags))
			if !strings.Contains(hay, keyword) {
				continue
			}
		}
		filtered = append(filtered, item)
	}
	response.OK(c, filtered)
}

func (s *Server) adminListProjects(c *gin.Context) {
	items, err := s.queryProjects(true)
	if err != nil {
		response.Internal(c)
		return
	}
	response.OK(c, items)
}

func (s *Server) getPublicProject(c *gin.Context) {
	if !s.featureEnabled("projects") {
		response.NotFound(c, "项目页面已在站点设置中关闭")
		return
	}
	rows, err := s.db.DB.Query(`SELECT `+projectSelectColumns+` FROM projects WHERE slug = ? AND draft = 0`, c.Param("slug"))
	if err != nil {
		response.Internal(c)
		return
	}
	defer rows.Close()
	if !rows.Next() {
		response.NotFound(c, "项目不存在或尚未发布")
		return
	}
	item, err := s.scanProjectRows(rows, true)
	if err != nil {
		response.Internal(c)
		return
	}
	response.OK(c, item)
}

func (s *Server) adminGetProject(c *gin.Context) {
	rows, err := s.db.DB.Query(`SELECT `+projectSelectColumns+` FROM projects WHERE slug = ?`, c.Param("slug"))
	if err != nil {
		response.Internal(c)
		return
	}
	defer rows.Close()
	if !rows.Next() {
		response.NotFound(c, "项目不存在")
		return
	}
	item, err := s.scanProjectRows(rows, true)
	if err != nil {
		response.Internal(c)
		return
	}
	response.OK(c, item)
}

func (s *Server) createProject(c *gin.Context) {
	var input projectInput
	if err := c.ShouldBindJSON(&input); err != nil {
		response.BadRequest(c, "请求参数校验失败")
		return
	}
	if message := validateProjectInput(input); message != "" {
		response.BadRequest(c, message)
		return
	}
	if input.Slug != "" {
		if err := content.ValidateSlug(strings.TrimSpace(input.Slug)); err != nil {
			response.BadRequest(c, "项目 slug 仅支持小写字母、数字和连字符（1–120 个字符）")
			return
		}
	}
	all, err := s.queryProjects(true)
	if err != nil {
		response.Internal(c)
		return
	}
	ids := map[string]bool{}
	for _, item := range all {
		ids[item["slug"].(string)] = true
	}
	slug := normalizeProjectSlug(input.Slug, input.Title, ids)
	published := time.Now().UTC()
	if len(input.Published) > 0 {
		if parsed, parseErr := parseFlexibleTime(input.Published); parseErr != nil {
			response.BadRequest(c, "项目日期格式无效，请使用 YYYY-MM-DD 或 ISO 时间")
			return
		} else if !parsed.IsZero() {
			published = parsed.UTC()
		}
	}
	draft := false
	if input.Draft != nil {
		draft = *input.Draft
	}
	order := 0
	if input.Order != nil {
		order = *input.Order
	}
	links := input.Links
	if len(links) == 0 && input.Link != nil {
		links = input.Link
	}
	tagsJSON, _ := json.Marshal(nonNilStrings(input.Tags))
	linksJSON, _ := json.Marshal(nonNilSliceLinks(links))
	now := time.Now().UTC().Format(time.RFC3339)
	if _, err := s.db.DB.Exec(
		`INSERT INTO projects (slug, title, published, draft, sort_order, description, image, tags, links, status, lang, content, created_at, updated_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		slug, strings.TrimSpace(input.Title), published.Format(time.RFC3339), boolInt(draft), order,
		input.Description, input.Image, string(tagsJSON), string(linksJSON), projectStatusOrDefault(input.Status), input.Lang, input.Content, now, now,
	); err != nil {
		response.Conflict(c, "项目 slug 已存在")
		return
	}
	response.Created(c, gin.H{"slug": slug})
}

func nonNilSliceLinks(links []projectLink) []projectLink {
	if links == nil {
		return []projectLink{}
	}
	return links
}

func (s *Server) updateProject(c *gin.Context) {
	currentSlug := c.Param("slug")
	var exTitle, exPublished, exDesc, exImage, exTags, exLinks, exStatus, exLang, exContent, exCreated string
	var exDraft, exOrder int
	err := s.db.DB.QueryRow(
		`SELECT title, published, draft, sort_order, description, image, tags, links, status, lang, content, created_at FROM projects WHERE slug = ?`, currentSlug).
		Scan(&exTitle, &exPublished, &exDraft, &exOrder, &exDesc, &exImage, &exTags, &exLinks, &exStatus, &exLang, &exContent, &exCreated)
	if errors.Is(err, sql.ErrNoRows) {
		response.NotFound(c, "项目不存在")
		return
	}
	if err != nil {
		response.Internal(c)
		return
	}
	rawBytes, _ := c.GetRawData()
	var input projectInput
	rawMap := map[string]any{}
	if json.Unmarshal(rawBytes, &input) != nil || json.Unmarshal(rawBytes, &rawMap) != nil {
		response.BadRequest(c, "请求参数校验失败")
		return
	}
	if _, ok := rawMap["title"]; !ok {
		input.Title = exTitle
	}
	if _, ok := rawMap["description"]; !ok {
		input.Description = exDesc
	}
	if _, ok := rawMap["image"]; !ok {
		input.Image = exImage
	}
	if _, ok := rawMap["status"]; !ok {
		input.Status = exStatus
	}
	if _, ok := rawMap["lang"]; !ok {
		input.Lang = exLang
	}
	if _, ok := rawMap["content"]; !ok {
		input.Content = exContent
	}
	if _, ok := rawMap["tags"]; !ok {
		_ = json.Unmarshal([]byte(exTags), &input.Tags)
	}
	if _, ok := rawMap["links"]; !ok {
		_ = json.Unmarshal([]byte(exLinks), &input.Links)
	}
	draft := exDraft == 1
	if input.Draft != nil {
		draft = *input.Draft
	}
	order := exOrder
	if input.Order != nil {
		order = *input.Order
	}
	published := exPublished
	if input.Published != nil {
		parsed, parseErr := parseFlexibleTime(input.Published)
		if parseErr != nil {
			response.BadRequest(c, "项目日期格式无效，请使用 YYYY-MM-DD 或 ISO 时间")
			return
		}
		if !parsed.IsZero() {
			published = parsed.UTC().Format(time.RFC3339)
		}
	}
	if message := validateProjectInput(input); message != "" {
		response.BadRequest(c, message)
		return
	}
	nextSlug := currentSlug
	if rawSlug, ok := rawMap["slug"].(string); ok && strings.TrimSpace(rawSlug) != "" {
		nextSlug = strings.TrimSpace(rawSlug)
	}
	if nextSlug != currentSlug {
		if err := content.ValidateSlug(nextSlug); err != nil {
			response.BadRequest(c, "项目 slug 仅支持小写字母、数字和连字符（1–120 个字符）")
			return
		}
		var exists int
		_ = s.db.DB.QueryRow(`SELECT COUNT(1) FROM projects WHERE slug = ?`, nextSlug).Scan(&exists)
		if exists > 0 {
			response.Conflict(c, "目标 slug 已被其他项目占用")
			return
		}
	}
	tagsJSON, _ := json.Marshal(nonNilStrings(input.Tags))
	linksJSON, _ := json.Marshal(nonNilSliceLinks(input.Links))
	now := time.Now().UTC().Format(time.RFC3339)
	if _, err := s.db.DB.Exec(
		`UPDATE projects SET slug=?, title=?, published=?, draft=?, sort_order=?, description=?, image=?, tags=?, links=?, status=?, lang=?, content=?, updated_at=? WHERE slug=?`,
		nextSlug, strings.TrimSpace(input.Title), published, boolInt(draft), order, input.Description, input.Image,
		string(tagsJSON), string(linksJSON), projectStatusOrDefault(input.Status), input.Lang, input.Content, now, currentSlug,
	); err != nil {
		response.Internal(c)
		return
	}
	response.OK(c, gin.H{"updated": true, "slug": nextSlug})
}

func (s *Server) deleteProject(c *gin.Context) {
	result, err := s.db.DB.Exec(`DELETE FROM projects WHERE slug = ?`, c.Param("slug"))
	if err != nil {
		response.Internal(c)
		return
	}
	if affected, _ := result.RowsAffected(); affected == 0 {
		response.NotFound(c, "项目不存在")
		return
	}
	response.OK(c, gin.H{"deleted": true})
}
