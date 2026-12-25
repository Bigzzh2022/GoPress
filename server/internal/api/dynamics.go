package api

import (
	"database/sql"
	"encoding/json"
	"html"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"firefly/internal/response"
)

type dynamicImage struct {
	Alt string `json:"alt"`
	Src string `json:"src"`
}

type dynamicInput struct {
	Content    *string         `json:"content"`
	HTML       string          `json:"html"`
	Images     *[]dynamicImage `json:"images"`
	SearchText string          `json:"searchText"`
	Pinned     *bool           `json:"pinned"`
	Location   *string         `json:"location"`
	Published  json.RawMessage `json:"published"`
}

var (
	tagPattern     = regexp.MustCompile(`<[^>]+>`)
	imgTagPattern  = regexp.MustCompile(`<img\b[^>]*>`)
	imgSrcPattern  = regexp.MustCompile(`\bsrc\s*=\s*["']([^"']+)["']`)
	imgAltPattern  = regexp.MustCompile(`\balt\s*=\s*["']([^"']*)["']`)
	emptyParagraph = regexp.MustCompile(`<p>\s*(?:<br\s*/?>)?\s*</p>`)
	scriptPattern  = regexp.MustCompile(`(?is)<script\b[^>]*>.*?</script>`)
)

// parseFlexibleTime 支持 RFC3339、"2006-01-02 15:04:05"、"2006-01-02" 以及毫秒时间戳。
func parseFlexibleTime(raw json.RawMessage) (time.Time, error) {
	trimmed := strings.TrimSpace(string(raw))
	if trimmed == "" || trimmed == "null" {
		return time.Time{}, nil
	}
	if strings.HasPrefix(trimmed, `"`) {
		var text string
		if err := json.Unmarshal(raw, &text); err != nil {
			return time.Time{}, err
		}
		text = strings.TrimSpace(text)
		if text == "" {
			return time.Time{}, nil
		}
		for _, layout := range []string{time.RFC3339, "2006-01-02T15:04:05", "2006-01-02 15:04:05", "2006-01-02"} {
			if parsed, err := time.ParseInLocation(layout, text, time.Local); err == nil {
				return parsed, nil
			}
		}
		return time.Time{}, &time.ParseError{Layout: "RFC3339 或 YYYY-MM-DD HH:mm:ss", Value: text}
	}
	var millis float64
	if err := json.Unmarshal(raw, &millis); err == nil && millis > 0 {
		if millis > 1e11 {
			return time.UnixMilli(int64(millis)), nil
		}
		return time.Unix(int64(millis), 0), nil
	}
	return time.Time{}, &time.ParseError{Layout: "Unix 时间戳", Value: trimmed}
}

func parseDynamicHTML(rawHTML string, extractImages bool) (string, []dynamicImage) {
	cleaned := scriptPattern.ReplaceAllString(rawHTML, "")
	images := []dynamicImage{}
	if extractImages {
		matches := imgTagPattern.FindAllString(cleaned, -1)
		for _, tag := range matches {
			srcMatch := imgSrcPattern.FindStringSubmatch(tag)
			if len(srcMatch) < 2 || strings.TrimSpace(srcMatch[1]) == "" {
				continue
			}
			alt := ""
			if altMatch := imgAltPattern.FindStringSubmatch(tag); len(altMatch) >= 2 {
				alt = html.UnescapeString(altMatch[1])
			}
			images = append(images, dynamicImage{Src: html.UnescapeString(srcMatch[1]), Alt: alt})
		}
		if len(images) > 0 {
			// 图片统一归集到底部网格展示，正文区不重复出现图片。
			cleaned = imgTagPattern.ReplaceAllString(cleaned, "")
			cleaned = emptyParagraph.ReplaceAllString(cleaned, "")
		}
	}
	return strings.TrimSpace(cleaned), images
}

func deriveSearchText(bodyHTML string, images []dynamicImage) string {
	parts := []string{strings.TrimSpace(html.UnescapeString(tagPattern.ReplaceAllString(bodyHTML, " ")))}
	for _, img := range images {
		if strings.TrimSpace(img.Alt) != "" {
			parts = append(parts, img.Alt)
		}
	}
	return strings.Join(nonNilStrings(parts), " ")
}

func nonNilDynamicImages(images []dynamicImage) []dynamicImage {
	if images == nil {
		return []dynamicImage{}
	}
	return images
}

func (s *Server) listDynamics(c *gin.Context) {
	s.listDynamicsInternal(c, false)
}

func (s *Server) adminListDynamics(c *gin.Context) {
	s.listDynamicsInternal(c, true)
}

func (s *Server) listDynamicsInternal(c *gin.Context, admin bool) {
	if !admin && !s.featureEnabled("dynamic") {
		response.NotFound(c, "动态页面已在站点设置中关闭")
		return
	}
	page, size := pagination(c)
	conds := []string{}
	args := []any{}
	if value := c.Query("pinned"); value != "" {
		conds = append(conds, "pinned = ?")
		if value == "true" || value == "1" {
			args = append(args, 1)
		} else {
			args = append(args, 0)
		}
	}
	if keyword := strings.TrimSpace(c.Query("keyword")); keyword != "" {
		conds = append(conds, "(search_text LIKE ? OR location LIKE ?)")
		like := "%" + keyword + "%"
		args = append(args, like, like)
	}
	where := ""
	if len(conds) > 0 {
		where = " WHERE " + strings.Join(conds, " AND ")
	}
	var total int64
	if err := s.db.DB.QueryRow(`SELECT COUNT(1) FROM dynamics`+where, args...).Scan(&total); err != nil {
		response.Internal(c)
		return
	}
	rows, err := s.db.DB.Query(
		`SELECT id, html, images, search_text, pinned, created_at, updated_at, location, published, content_md FROM dynamics`+
			where+` ORDER BY pinned DESC, published DESC, created_at DESC LIMIT ? OFFSET ?`,
		append(args, size, (page-1)*size)...,
	)
	if err != nil {
		s.log.Error("list dynamics", "error", err)
		response.Internal(c)
		return
	}
	defer rows.Close()
	items := make([]gin.H, 0)
	for rows.Next() {
		item, err := scanDynamic(rows)
		if err != nil {
			response.Internal(c)
			return
		}
		items = append(items, item)
	}
	response.OK(c, response.Page{Items: items, Total: total, Page: page, PageSize: size})
}

func scanDynamic(rows *sql.Rows) (gin.H, error) {
	var id, body, images, searchText, createdAt, updatedAt, location, published, contentMD string
	var pinned int
	if err := rows.Scan(&id, &body, &images, &searchText, &pinned, &createdAt, &updatedAt, &location, &published, &contentMD); err != nil {
		return nil, err
	}
	list := make([]dynamicImage, 0)
	_ = json.Unmarshal([]byte(images), &list)
	if published == "" {
		published = createdAt
	}
	parsedTime, _ := time.Parse(time.RFC3339, published)
	return gin.H{
		"id": id, "html": body, "images": nonNilDynamicImages(list), "searchText": searchText,
		"pinned": pinned == 1, "createdAt": scanTime(createdAt), "updatedAt": scanTime(updatedAt),
		"location": location, "published": published, "publishedTimestamp": parsedTime.UnixMilli(),
		"contentMd": contentMD,
	}, nil
}

func prepareDynamicInput(s *Server, input dynamicInput, fallback *dynamicRecord) (dynamicRecord, string) {
	rec := dynamicRecord{images: []dynamicImage{}}
	if fallback != nil {
		rec = *fallback
	}
	if input.Content != nil {
		markdown := strings.TrimSpace(*input.Content)
		if markdown == "" && strings.TrimSpace(input.HTML) == "" {
			return rec, "动态内容不能为空"
		}
		if markdown != "" {
			rendered, err := s.content.Render(markdown)
			if err != nil {
				return rec, "Markdown 渲染失败"
			}
			rec.html, rec.images = parseDynamicHTML(rendered, true)
			rec.contentMD = *input.Content
		} else {
			rec.html, rec.images = parseDynamicHTML(input.HTML, true)
			rec.contentMD = ""
		}
	} else if strings.TrimSpace(input.HTML) != "" {
		rec.html, rec.images = parseDynamicHTML(input.HTML, false)
		rec.contentMD = ""
	} else if fallback == nil {
		return rec, "动态内容不能为空"
	}
	if input.Images != nil {
		extra := *input.Images
		seen := map[string]bool{}
		merged := make([]dynamicImage, 0, len(rec.images)+len(extra))
		for _, img := range append(append([]dynamicImage{}, rec.images...), extra...) {
			src := strings.TrimSpace(img.Src)
			if src == "" || seen[src] {
				continue
			}
			if !validImageURL(src, false) {
				continue
			}
			seen[src] = true
			merged = append(merged, dynamicImage{Src: src, Alt: strings.TrimSpace(img.Alt)})
		}
		rec.images = merged
	}
	if input.Pinned != nil {
		rec.pinned = *input.Pinned
	}
	if input.Location != nil {
		location := strings.TrimSpace(*input.Location)
		if len([]rune(location)) > 100 {
			return rec, "动态位置不能超过 100 字"
		}
		rec.location = location
	}
	if input.Published != nil {
		parsed, err := parseFlexibleTime(input.Published)
		if err != nil {
			return rec, "发布时间格式无效，请使用 ISO 时间或 YYYY-MM-DD HH:mm:ss"
		}
		if !parsed.IsZero() {
			rec.published = parsed.UTC().Format(time.RFC3339)
		}
	}
	rec.searchText = strings.TrimSpace(input.SearchText)
	if rec.searchText == "" {
		rec.searchText = deriveSearchText(rec.html, rec.images)
	}
	return rec, ""
}

type dynamicRecord struct {
	id         string
	html       string
	contentMD  string
	images     []dynamicImage
	searchText string
	pinned     bool
	location   string
	published  string
}

func (s *Server) findDynamicRecord(id string) (*dynamicRecord, error) {
	rows, err := s.db.DB.Query(
		`SELECT id, html, images, search_text, pinned, created_at, updated_at, location, published, content_md FROM dynamics WHERE id = ?`, id)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	if !rows.Next() {
		return nil, sql.ErrNoRows
	}
	item, err := scanDynamic(rows)
	if err != nil {
		return nil, err
	}
	pinned, _ := item["pinned"].(bool)
	images := []dynamicImage{}
	if raw, ok := item["images"].([]dynamicImage); ok {
		images = raw
	}
	return &dynamicRecord{
		id: item["id"].(string), html: item["html"].(string), contentMD: item["contentMd"].(string),
		images: images, searchText: item["searchText"].(string), pinned: pinned,
		location: item["location"].(string), published: item["published"].(string),
	}, nil
}

func (s *Server) createDynamic(c *gin.Context) {
	var input dynamicInput
	if err := c.ShouldBindJSON(&input); err != nil {
		response.BadRequest(c, "请求参数校验失败")
		return
	}
	rec, message := prepareDynamicInput(s, input, nil)
	if message != "" {
		response.BadRequest(c, message)
		return
	}
	id := "dyn-" + randomToken(6)
	now := time.Now().UTC()
	if rec.published == "" {
		rec.published = now.Format(time.RFC3339)
	}
	images, _ := json.Marshal(nonNilDynamicImages(rec.images))
	if _, err := s.db.DB.Exec(
		`INSERT INTO dynamics (id, html, images, search_text, pinned, created_at, updated_at, location, published, content_md)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id, rec.html, string(images), rec.searchText, boolInt(rec.pinned), now.Format(time.RFC3339), now.Format(time.RFC3339),
		rec.location, rec.published, rec.contentMD,
	); err != nil {
		s.log.Error("create dynamic", "error", err)
		response.Internal(c)
		return
	}
	response.Created(c, gin.H{"id": id})
}

func (s *Server) updateDynamic(c *gin.Context) {
	id := c.Param("id")
	existing, err := s.findDynamicRecord(id)
	if err == sql.ErrNoRows {
		response.NotFound(c, "动态不存在")
		return
	}
	if err != nil {
		response.Internal(c)
		return
	}
	var input dynamicInput
	if err := c.ShouldBindJSON(&input); err != nil {
		response.BadRequest(c, "请求参数校验失败")
		return
	}
	rec, message := prepareDynamicInput(s, input, existing)
	if message != "" {
		response.BadRequest(c, message)
		return
	}
	images, _ := json.Marshal(nonNilDynamicImages(rec.images))
	if _, err := s.db.DB.Exec(
		`UPDATE dynamics SET html = ?, images = ?, search_text = ?, pinned = ?, updated_at = ?, location = ?, published = ?, content_md = ? WHERE id = ?`,
		rec.html, string(images), rec.searchText, boolInt(rec.pinned),
		time.Now().UTC().Format(time.RFC3339), rec.location, rec.published, rec.contentMD, id,
	); err != nil {
		response.Internal(c)
		return
	}
	response.OK(c, gin.H{"updated": true, "id": id})
}

func (s *Server) deleteDynamic(c *gin.Context) {
	result, err := s.db.DB.Exec(`DELETE FROM dynamics WHERE id = ?`, c.Param("id"))
	if err != nil {
		response.Internal(c)
		return
	}
	affected, _ := result.RowsAffected()
	if affected == 0 {
		response.NotFound(c, "动态不存在")
		return
	}
	response.OK(c, gin.H{"deleted": true})
}

// fireflyDynamicJSON 输出 Firefly 动态 apiUrl 约定的纯 JSON 数组格式。
func (s *Server) fireflyDynamicJSON(c *gin.Context) {
	if !s.featureEnabled("dynamic") {
		c.JSON(http.StatusNotFound, gin.H{"message": "动态功能已关闭"})
		return
	}
	rows, err := s.db.DB.Query(
		`SELECT id, html, images, search_text, pinned, created_at, updated_at, location, published, content_md FROM dynamics ORDER BY pinned DESC, published DESC LIMIT 500`)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"message": "读取动态失败"})
		return
	}
	defer rows.Close()
	result := make([]gin.H, 0)
	for rows.Next() {
		item, scanErr := scanDynamic(rows)
		if scanErr != nil {
			continue
		}
		ts, _ := time.Parse(time.RFC3339, item["published"].(string))
		result = append(result, gin.H{
			"id": item["id"], "published": ts.UnixMilli(), "html": item["html"],
			"images": item["images"], "searchText": item["searchText"],
			"pinned": item["pinned"], "location": item["location"],
		})
	}
	c.JSON(http.StatusOK, result)
}

func boolInt(value bool) int {
	if value {
		return 1
	}
	return 0
}
