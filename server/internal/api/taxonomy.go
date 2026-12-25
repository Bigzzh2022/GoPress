package api

import (
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/gin-gonic/gin"

	"firefly/internal/content"
	"firefly/internal/response"
)

type termKind string

const (
	categoryKind termKind = "category"
	tagKind      termKind = "tag"
)

func (k termKind) table() string {
	if k == categoryKind {
		return "categories"
	}
	return "tags"
}

func (k termKind) label() string {
	if k == categoryKind {
		return "分类"
	}
	return "标签"
}

type taxonomyTerm struct {
	ID             int64     `json:"id"`
	Name           string    `json:"name"`
	Slug           string    `json:"slug"`
	Description    string    `json:"description"`
	PostCount      int       `json:"post_count"`
	ReferenceCount int       `json:"reference_count"`
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
}

type taxonomyInput struct {
	Name        *string `json:"name"`
	Slug        *string `json:"slug"`
	Description *string `json:"description"`
}

type usageStat struct {
	published int
	reference int
}

// seedTaxonomy 把现有 Markdown（含草稿与回收站）中出现的标签/分类导入注册表。
// 只新增缺失项，不删除已有注册项，也不改写任何文章。
func (s *Server) seedTaxonomy() error {
	for _, kind := range []termKind{categoryKind, tagKind} {
		rows, err := s.db.DB.Query(`SELECT name_key, slug FROM ` + kind.table())
		if err != nil {
			return err
		}
		usedNames := map[string]bool{}
		usedSlugs := map[string]bool{}
		for rows.Next() {
			var key, slug string
			if err := rows.Scan(&key, &slug); err != nil {
				rows.Close()
				return err
			}
			usedNames[key] = true
			usedSlugs[slug] = true
		}
		rows.Close()

		nameSet := map[string]string{}
		collect := func(posts []content.Post) {
			for _, post := range posts {
				if kind == categoryKind {
					name := strings.TrimSpace(post.Category)
					if name != "" {
						key := strings.ToLower(name)
						if _, exists := nameSet[key]; !exists {
							nameSet[key] = name
						}
					}
				} else {
					for _, raw := range post.Tags {
						name := strings.TrimSpace(raw)
						if name != "" {
							key := strings.ToLower(name)
							if _, exists := nameSet[key]; !exists {
								nameSet[key] = name
							}
						}
					}
				}
			}
		}
		active, _ := s.content.List(content.Filter{Page: 1, PageSize: 100000, IncludeDraft: true})
		collect(active)
		if trash, err := s.content.Trash(); err == nil {
			collect(trash)
		}

		tx, err := s.db.DB.Begin()
		if err != nil {
			return err
		}
		now := time.Now().UTC().Format(time.RFC3339)
		for key, name := range nameSet {
			if usedNames[key] {
				continue
			}
			slug := uniqueTermSlug(name, "", usedSlugs)
			usedSlugs[slug] = true
			usedNames[key] = true
			if _, err := tx.Exec(`INSERT INTO `+kind.table()+` (name, name_key, slug, description, created_at, updated_at) VALUES (?, ?, ?, '', ?, ?)`,
				name, key, slug, now, now); err != nil {
				tx.Rollback()
				return err
			}
		}
		if err := tx.Commit(); err != nil {
			return err
		}
	}
	return nil
}

func uniqueTermSlug(name, requested string, used map[string]bool) string {
	base := strings.ToLower(strings.TrimSpace(requested))
	if base == "" {
		base = content.Slugify(name)
	}
	if base == "" {
		sum := sha256.Sum256([]byte(name))
		base = "term-" + hex.EncodeToString(sum[:])[:8]
	}
	slug := base
	for i := 2; used[slug]; i++ {
		suffix := "-" + strconv.Itoa(i)
		prefix := base
		if len(prefix)+len(suffix) > 120 {
			prefix = strings.TrimRight(prefix[:120-len(suffix)], "-")
		}
		slug = prefix + suffix
	}
	return slug
}

func (s *Server) autoTermSlug(kind termKind, name string, excludeID int64) string {
	used := map[string]bool{}
	rows, err := s.db.DB.Query(`SELECT slug FROM `+kind.table()+` WHERE id != ?`, excludeID)
	if err == nil {
		for rows.Next() {
			var slug string
			if rows.Scan(&slug) == nil {
				used[slug] = true
			}
		}
		rows.Close()
	}
	return uniqueTermSlug(name, "", used)
}

func validateTermName(raw string) (string, error) {
	name := strings.TrimSpace(raw)
	if name == "" {
		return "", errors.New("名称不能为空")
	}
	if utf8.RuneCountInString(name) > 50 {
		return "", errors.New("名称不能超过 50 个字符")
	}
	for _, r := range name {
		if unicode.IsControl(r) {
			return "", errors.New("名称不能包含换行或控制字符")
		}
	}
	return name, nil
}

func validateTermSlug(raw string) (string, error) {
	slug := strings.ToLower(strings.TrimSpace(raw))
	if err := content.ValidateSlug(slug); err != nil {
		return "", errors.New("slug 仅支持小写字母、数字和连字符（1–120 个字符，以字母或数字开头）")
	}
	return slug, nil
}

func (s *Server) termByID(kind termKind, id int64) (taxonomyTerm, error) {
	var item taxonomyTerm
	var createdAt, updatedAt string
	err := s.db.DB.QueryRow(`SELECT id, name, slug, description, created_at, updated_at FROM `+kind.table()+` WHERE id = ?`, id).
		Scan(&item.ID, &item.Name, &item.Slug, &item.Description, &createdAt, &updatedAt)
	if err != nil {
		return item, err
	}
	item.CreatedAt = scanTime(createdAt)
	item.UpdatedAt = scanTime(updatedAt)
	return item, nil
}

func (s *Server) termByNameKey(kind termKind, key string) (taxonomyTerm, error) {
	var item taxonomyTerm
	var createdAt, updatedAt string
	err := s.db.DB.QueryRow(`SELECT id, name, slug, description, created_at, updated_at FROM `+kind.table()+` WHERE name_key = ?`, key).
		Scan(&item.ID, &item.Name, &item.Slug, &item.Description, &createdAt, &updatedAt)
	if err != nil {
		return item, err
	}
	item.CreatedAt = scanTime(createdAt)
	item.UpdatedAt = scanTime(updatedAt)
	return item, nil
}

func (s *Server) computeUsage(kind termKind) map[string]usageStat {
	stats := map[string]usageStat{}
	now := time.Now()
	accumulate := func(post content.Post, countPublished bool) {
		seen := map[string]bool{}
		if kind == categoryKind {
			if key := strings.ToLower(strings.TrimSpace(post.Category)); key != "" {
				seen[key] = true
			}
		} else {
			for _, tag := range post.Tags {
				if key := strings.ToLower(strings.TrimSpace(tag)); key != "" {
					seen[key] = true
				}
			}
		}
		for key := range seen {
			entry := stats[key]
			entry.reference++
			if countPublished && !post.Draft && !post.Published.After(now) {
				entry.published++
			}
			stats[key] = entry
		}
	}
	active, _ := s.content.List(content.Filter{Page: 1, PageSize: 100000, IncludeDraft: true})
	for _, post := range active {
		accumulate(post, true)
	}
	if trash, err := s.content.Trash(); err == nil {
		for _, post := range trash {
			accumulate(post, false)
		}
	}
	return stats
}

func (s *Server) listTaxonomy(kind termKind, includeUsage bool) ([]taxonomyTerm, error) {
	rows, err := s.db.DB.Query(`SELECT id, name, slug, description, created_at, updated_at FROM ` + kind.table() + ` ORDER BY name_key ASC, id ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := make([]taxonomyTerm, 0)
	for rows.Next() {
		var item taxonomyTerm
		var createdAt, updatedAt string
		if err := rows.Scan(&item.ID, &item.Name, &item.Slug, &item.Description, &createdAt, &updatedAt); err != nil {
			return nil, err
		}
		item.CreatedAt = scanTime(createdAt)
		item.UpdatedAt = scanTime(updatedAt)
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if includeUsage {
		stats := s.computeUsage(kind)
		for i := range items {
			entry := stats[strings.ToLower(items[i].Name)]
			items[i].PostCount = entry.published
			items[i].ReferenceCount = entry.reference
		}
	}
	return items, nil
}

// publicTerms 保持公开 {name,count,url} 契约，合并独立注册表与手动放入目录的 Markdown。
func (s *Server) publicTerms(kind termKind) ([]content.Term, error) {
	items, err := s.listTaxonomy(kind, false)
	if err != nil {
		return nil, err
	}
	prefix := "/categories/"
	var aggregated []content.Term
	if kind == tagKind {
		prefix = "/tags/"
		aggregated = s.content.Tags()
	} else {
		aggregated = s.content.Categories()
	}
	counts := map[string]int{}
	names := map[string]string{}
	for _, term := range aggregated {
		key := strings.ToLower(term.Name)
		counts[key] = term.Count
		names[key] = term.Name
	}
	slugs := map[string]string{}
	result := make([]content.Term, 0, len(items))
	for _, item := range items {
		key := strings.ToLower(item.Name)
		count := counts[key]
		slugs[key] = item.Slug
		delete(counts, key) // 剩余未导入的由下方兜底
		if count > 0 {
			result = append(result, content.Term{Name: item.Name, Count: count, URL: prefix + item.Slug + "/"})
		}
	}
	for key, count := range counts {
		if count > 0 {
			name := names[key]
			slug := slugs[key]
			if slug == "" {
				slug = content.Slugify(name)
			}
			result = append(result, content.Term{Name: name, Count: count, URL: prefix + slug + "/"})
		}
	}
	if kind == tagKind {
		sortTermsByName(result)
	} else {
		// 分类保持按文章数降序的展示习惯。
		for i := 1; i < len(result); i++ {
			for j := i; j > 0 && (result[j].Count > result[j-1].Count || (result[j].Count == result[j-1].Count && result[j].Name < result[j-1].Name)); j-- {
				result[j], result[j-1] = result[j-1], result[j]
			}
		}
	}
	return result, nil
}

func sortTermsByName(terms []content.Term) {
	for i := 1; i < len(terms); i++ {
		for j := i; j > 0 && terms[j].Name < terms[j-1].Name; j-- {
			terms[j], terms[j-1] = terms[j-1], terms[j]
		}
	}
}

func (s *Server) adminListTerms(kind termKind) gin.HandlerFunc {
	return func(c *gin.Context) {
		items, err := s.listTaxonomy(kind, true)
		if err != nil {
			s.log.Error("list taxonomy", "kind", kind, "error", err)
			response.Internal(c)
			return
		}
		keyword := strings.ToLower(strings.TrimSpace(c.Query("keyword")))
		if keyword != "" {
			filtered := make([]taxonomyTerm, 0, len(items))
			for _, item := range items {
				if strings.Contains(strings.ToLower(item.Name), keyword) ||
					strings.Contains(strings.ToLower(item.Slug), keyword) ||
					strings.Contains(strings.ToLower(item.Description), keyword) {
					filtered = append(filtered, item)
				}
			}
			items = filtered
		}
		response.OK(c, items)
	}
}

func (s *Server) adminGetTerm(kind termKind) gin.HandlerFunc {
	return func(c *gin.Context) {
		id, ok := parseTermID(c)
		if !ok {
			return
		}
		item, err := s.termByID(kind, id)
		if errors.Is(err, sql.ErrNoRows) {
			response.NotFound(c, kind.label()+"不存在")
			return
		}
		if err != nil {
			response.Internal(c)
			return
		}
		stats := s.computeUsage(kind)[strings.ToLower(item.Name)]
		item.PostCount, item.ReferenceCount = stats.published, stats.reference
		response.OK(c, item)
	}
}

func parseTermID(c *gin.Context) (int64, bool) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || id <= 0 {
		response.BadRequest(c, "无效的 ID")
		return 0, false
	}
	return id, true
}

func (s *Server) adminCreateTerm(kind termKind) gin.HandlerFunc {
	return func(c *gin.Context) {
		var input taxonomyInput
		if err := c.ShouldBindJSON(&input); err != nil || input.Name == nil {
			response.BadRequest(c, "请提供名称")
			return
		}
		name, err := validateTermName(*input.Name)
		if err != nil {
			response.BadRequest(c, err.Error())
			return
		}
		if existing, lookupErr := s.termByNameKey(kind, strings.ToLower(name)); lookupErr == nil && existing.ID > 0 {
			response.Conflict(c, kind.label()+"「"+existing.Name+"」已存在")
			return
		} else if lookupErr != nil && !errors.Is(lookupErr, sql.ErrNoRows) {
			response.Internal(c)
			return
		}
		slug := s.autoTermSlug(kind, name, 0)
		if input.Slug != nil && strings.TrimSpace(*input.Slug) != "" {
			slug, err = validateTermSlug(*input.Slug)
			if err != nil {
				response.BadRequest(c, err.Error())
				return
			}
		}
		if s.slugInUse(kind, slug, 0) {
			response.Conflict(c, "slug 已被其他"+kind.label()+"占用")
			return
		}
		description := ""
		if input.Description != nil {
			description = strings.TrimSpace(*input.Description)
		}
		if utf8.RuneCountInString(description) > 300 {
			response.BadRequest(c, "描述不能超过 300 个字符")
			return
		}
		now := time.Now().UTC()
		result, err := s.db.DB.Exec(`INSERT INTO `+kind.table()+` (name, name_key, slug, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
			name, strings.ToLower(name), slug, description, now.Format(time.RFC3339), now.Format(time.RFC3339))
		if err != nil {
			response.Conflict(c, kind.label()+"名称或 slug 已存在")
			return
		}
		id, _ := result.LastInsertId()
		item, err := s.termByID(kind, id)
		if err != nil {
			response.Internal(c)
			return
		}
		response.Created(c, item)
	}
}

func (s *Server) slugInUse(kind termKind, slug string, excludeID int64) bool {
	var count int
	_ = s.db.DB.QueryRow(`SELECT COUNT(1) FROM `+kind.table()+` WHERE slug = ? AND id != ?`, slug, excludeID).Scan(&count)
	return count > 0
}

func (s *Server) adminUpdateTerm(kind termKind) gin.HandlerFunc {
	return func(c *gin.Context) {
		id, ok := parseTermID(c)
		if !ok {
			return
		}
		current, err := s.termByID(kind, id)
		if errors.Is(err, sql.ErrNoRows) {
			response.NotFound(c, kind.label()+"不存在")
			return
		}
		if err != nil {
			response.Internal(c)
			return
		}
		var input taxonomyInput
		if err := c.ShouldBindJSON(&input); err != nil {
			response.BadRequest(c, "请求参数校验失败")
			return
		}
		next := current
		if input.Name != nil {
			next.Name, err = validateTermName(*input.Name)
			if err != nil {
				response.BadRequest(c, err.Error())
				return
			}
		}
		if input.Slug != nil {
			if strings.TrimSpace(*input.Slug) == "" {
				next.Slug = s.autoTermSlug(kind, next.Name, id)
			} else {
				next.Slug, err = validateTermSlug(*input.Slug)
				if err != nil {
					response.BadRequest(c, err.Error())
					return
				}
			}
		}
		if input.Description != nil {
			next.Description = strings.TrimSpace(*input.Description)
		}
		if utf8.RuneCountInString(next.Description) > 300 {
			response.BadRequest(c, "描述不能超过 300 个字符")
			return
		}
		if existing, lookupErr := s.termByNameKey(kind, strings.ToLower(next.Name)); lookupErr == nil && existing.ID != id {
			response.Conflict(c, kind.label()+"「"+existing.Name+"」已存在；如需合并请使用删除时的「替换为已有项」")
			return
		} else if lookupErr != nil && !errors.Is(lookupErr, sql.ErrNoRows) {
			response.Internal(c)
			return
		}
		if s.slugInUse(kind, next.Slug, id) {
			response.Conflict(c, "slug 已被其他"+kind.label()+"占用")
			return
		}

		var rollback func() error
		if next.Name != current.Name {
			_, rollback, err = s.rewriteTermReferences(kind, current.Name, func() (string, bool) { return next.Name, true })
			if err != nil {
				s.log.Error("rename taxonomy references", "error", err)
				response.Internal(c)
				return
			}
		}
		tx, err := s.db.DB.Begin()
		if err != nil {
			if rollback != nil {
				_ = rollback()
			}
			response.Internal(c)
			return
		}
		_, err = tx.Exec(`UPDATE `+kind.table()+` SET name = ?, name_key = ?, slug = ?, description = ?, updated_at = ? WHERE id = ?`,
			next.Name, strings.ToLower(next.Name), next.Slug, next.Description, time.Now().UTC().Format(time.RFC3339), id)
		if err == nil {
			err = tx.Commit()
		} else {
			_ = tx.Rollback()
		}
		if err != nil {
			if rollback != nil {
				_ = rollback()
			}
			s.log.Error("update taxonomy row", "error", err)
			response.Internal(c)
			return
		}
		s.rebuildSearchIndex()
		updated, err := s.termByID(kind, id)
		if err != nil {
			response.Internal(c)
			return
		}
		stats := s.computeUsage(kind)[strings.ToLower(updated.Name)]
		updated.PostCount, updated.ReferenceCount = stats.published, stats.reference
		response.OK(c, updated)
	}
}

// rewriteTermReferences 对匹配旧名称的文章执行映射，target 第二个返回值 false 表示移除该标签/置空分类。
func (s *Server) rewriteTermReferences(kind termKind, oldName string, target func() (string, bool)) (int, func() error, error) {
	replacement, keep := target()
	oldKey := strings.ToLower(oldName)
	return s.content.RewriteTaxonomy(func(category string, tags []string) (string, []string) {
		if kind == categoryKind {
			if strings.ToLower(strings.TrimSpace(category)) == oldKey {
				if keep {
					return replacement, tags
				}
				return "", tags
			}
			return category, tags
		}
		next := make([]string, 0, len(tags))
		for _, tag := range tags {
			if strings.ToLower(strings.TrimSpace(tag)) == oldKey {
				if keep {
					next = append(next, replacement)
				}
				continue
			}
			next = append(next, tag)
		}
		return category, next
	})
}

func (s *Server) adminDeleteTerm(kind termKind) gin.HandlerFunc {
	return func(c *gin.Context) {
		id, ok := parseTermID(c)
		if !ok {
			return
		}
		current, err := s.termByID(kind, id)
		if errors.Is(err, sql.ErrNoRows) {
			response.NotFound(c, kind.label()+"不存在")
			return
		}
		if err != nil {
			response.Internal(c)
			return
		}
		force := c.Query("force") == "true" || c.Query("force") == "1"
		var replacement *taxonomyTerm
		if raw := strings.TrimSpace(c.Query("replacement")); raw != "" {
			replacementID, parseErr := strconv.ParseInt(raw, 10, 64)
			if parseErr != nil || replacementID <= 0 {
				response.BadRequest(c, "replacement 必须是有效的目标 ID")
				return
			}
			if replacementID == id {
				response.BadRequest(c, "不能将"+kind.label()+"替换为其自身")
				return
			}
			target, findErr := s.termByID(kind, replacementID)
			if errors.Is(findErr, sql.ErrNoRows) {
				response.BadRequest(c, "替换目标不存在")
				return
			}
			if findErr != nil {
				response.Internal(c)
				return
			}
			replacement = &target
		}
		stats := s.computeUsage(kind)[strings.ToLower(current.Name)]
		if stats.reference > 0 && !force && replacement == nil {
			c.JSON(http.StatusConflict, response.Body{
				Code:    response.CodeConflict,
				Message: kind.label() + "「" + current.Name + "」仍被文章引用，请选择替换目标或确认解除关联",
				Data: gin.H{
					"referenced":      true,
					"reference_count": stats.reference,
					"post_count":      stats.published,
				},
			})
			return
		}

		_, rollback, err := s.rewriteTermReferences(kind, current.Name, func() (string, bool) {
			if replacement != nil {
				return replacement.Name, true
			}
			return "", false
		})
		if err != nil {
			s.log.Error("rewrite taxonomy before delete", "error", err)
			response.Internal(c)
			return
		}
		if _, err := s.db.DB.Exec(`DELETE FROM `+kind.table()+` WHERE id = ?`, id); err != nil {
			_ = rollback()
			s.log.Error("delete taxonomy row", "error", err)
			response.Internal(c)
			return
		}
		s.rebuildSearchIndex()
		response.OK(c, gin.H{"deleted": true, "id": id, "updatedPosts": stats.reference, "replacement": termNameOrEmpty(replacement)})
	}
}

func termNameOrEmpty(term *taxonomyTerm) string {
	if term == nil {
		return ""
	}
	return term.Name
}

// canonicalCategory 校验并规范文章分类；allowedLegacy 允许文章未修改的历史值继续保留。
func (s *Server) canonicalCategory(raw string, allowedLegacy string) (string, error) {
	name := strings.TrimSpace(raw)
	if name == "" {
		return "", nil
	}
	if _, err := validateTermName(name); err != nil {
		return "", &content.TaxonomyError{Message: "分类名称无效：" + err.Error()}
	}
	if item, err := s.termByNameKey(categoryKind, strings.ToLower(name)); err == nil {
		return item.Name, nil
	}
	if allowedLegacy != "" && strings.EqualFold(name, strings.TrimSpace(allowedLegacy)) {
		return strings.TrimSpace(allowedLegacy), nil
	}
	return "", &content.TaxonomyError{Message: fmt.Sprintf("分类「%s」不存在，请先在「分类管理」中创建", name)}
}

// canonicalTags 校验并规范文章标签；ID 选择由调用方先转换为名称，这里统一查重与注册表校验。
func (s *Server) canonicalTags(tags []string, allowedLegacy []string) ([]string, error) {
	result := make([]string, 0, len(tags))
	for _, raw := range tags {
		name := strings.TrimSpace(raw)
		if name == "" {
			continue
		}
		if len(result) >= 20 {
			return nil, &content.TaxonomyError{Message: "单篇文章最多选择 20 个标签"}
		}
		if _, err := validateTermName(name); err != nil {
			return nil, &content.TaxonomyError{Message: "标签名称无效：" + err.Error()}
		}
		canonical := ""
		if item, err := s.termByNameKey(tagKind, strings.ToLower(name)); err == nil {
			canonical = item.Name
		} else {
			for _, legacy := range allowedLegacy {
				if strings.EqualFold(strings.TrimSpace(legacy), name) {
					canonical = strings.TrimSpace(legacy)
					break
				}
			}
		}
		if canonical == "" {
			return nil, &content.TaxonomyError{Message: fmt.Sprintf("标签「%s」不存在，请先在「标签管理」中创建", name)}
		}
		duplicate := false
		for _, existing := range result {
			if strings.EqualFold(existing, canonical) {
				duplicate = true
				break
			}
		}
		if !duplicate {
			result = append(result, canonical)
		}
	}
	return result, nil
}

func (s *Server) resolveTagIDs(ids []int64) ([]string, error) {
	if len(ids) > 20 {
		return nil, &content.TaxonomyError{Message: "单篇文章最多选择 20 个标签"}
	}
	names := make([]string, 0, len(ids))
	for _, id := range ids {
		if id <= 0 {
			return nil, &content.TaxonomyError{Message: "包含无效的标签 ID"}
		}
		item, err := s.termByID(tagKind, id)
		if errors.Is(err, sql.ErrNoRows) {
			return nil, &content.TaxonomyError{Message: fmt.Sprintf("所选标签（ID %d）不存在或已被删除，请刷新后重选", id)}
		}
		if err != nil {
			return nil, err
		}
		names = append(names, item.Name)
	}
	return s.canonicalTags(names, nil)
}
