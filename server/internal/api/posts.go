package api

import (
	"crypto/subtle"
	"database/sql"
	"errors"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"firefly/internal/content"
	"firefly/internal/response"
	"firefly/internal/search"
)

func summaryDTO(post content.Post) gin.H {
	return gin.H{
		"id": post.Slug, "slug": post.Slug, "title": post.Title,
		"description": post.Description, "published": post.Published, "updated": post.Updated,
		"image": post.Image, "category": post.Category, "tags": nonNilStrings(post.Tags),
		"pinned": post.Pinned, "draft": post.Draft, "lang": post.Lang,
		"wordCount": post.WordCount, "readMinutes": post.ReadMinutes,
		"passwordProtected": post.Password != "", "series": post.Series, "seriesOrder": post.SeriesOrder,
		"author": post.Author,
	}
}

func detailDTO(post content.Post) gin.H {
	payload := summaryDTO(post)
	payload["contentHtml"] = post.HTML
	payload["contentRaw"] = post.Raw
	payload["frontmatter"] = post.Frontmatter
	payload["encrypted"] = post.Password != ""
	payload["comment"] = post.Comment
	payload["passwordHint"] = post.PasswordHint
	payload["licenseName"] = post.LicenseName
	payload["licenseUrl"] = post.LicenseUrl
	payload["sourceLink"] = post.SourceLink
	return payload
}

func (s *Server) listPosts(c *gin.Context) {
	page, size := pagination(c)
	searchTerm := ""
	if s.featureEnabled("search") {
		searchTerm = c.Query("search")
	}
	filter := content.Filter{
		Page: page, PageSize: size,
		Category: c.Query("category"), Tag: c.Query("tag"), Lang: c.Query("lang"),
		Search: searchTerm, Series: c.Query("series"), Sort: c.Query("sort"),
	}
	if value := c.Query("pinned"); value != "" {
		pinned := value == "true" || value == "1"
		filter.Pinned = &pinned
	}
	posts, total := s.content.List(filter)
	items := make([]gin.H, 0, len(posts))
	for _, post := range posts {
		items = append(items, summaryDTO(post))
	}
	response.OK(c, response.Page{Items: items, Total: int64(total), Page: page, PageSize: size})
}

func (s *Server) getPost(c *gin.Context) {
	post, err := s.content.Get(c.Param("slug"))
	if err != nil {
		response.NotFound(c, "文章不存在或尚未发布")
		return
	}
	payload := detailDTO(post)
	locked := false
	if post.Password != "" {
		unlockKey := c.Query("unlockKey")
		if unlockKey == "" {
			// 加密范围：正文、打赏/分享、许可证、目录与评论区在解锁前一律不下发可用内容。
			payload["contentHtml"] = ""
			payload["contentRaw"] = ""
			payload["encrypted"] = true
			locked = true
		} else if subtle.ConstantTimeCompare([]byte(post.Password), []byte(unlockKey)) == 1 {
			payload["encrypted"] = false
		} else {
			response.BadRequest(c, "文章密码不正确")
			return
		}
	}
	payload["locked"] = locked
	prev, next := s.content.PrevNext(post.Slug)
	payload["prev"], payload["next"] = prev, next
	if locked {
		// 锁定状态下不预取推荐列表接口的数据，保持推荐块隐藏语义一致。
		payload["relatedPosts"] = []gin.H{}
	} else {
		related := s.content.Related(post.Slug, 4)
		relatedDTO := make([]gin.H, 0, len(related))
		for _, item := range related {
			relatedDTO = append(relatedDTO, summaryDTO(item))
		}
		payload["relatedPosts"] = relatedDTO
	}
	seriesPosts := []gin.H{}
	if post.Series != "" {
		for _, item := range s.content.SeriesByName(post.Series) {
			seriesPosts = append(seriesPosts, summaryDTO(item))
		}
	}
	payload["seriesPosts"] = seriesPosts
	response.OK(c, payload)
}

type createPostRequest struct {
	Slug         string              `json:"slug"`
	Title        string              `json:"title"`
	Content      string              `json:"content"`
	Frontmatter  content.Frontmatter `json:"frontmatter"`
	Category     *string             `json:"category"`
	Tags         *[]string           `json:"tags"`
	Description  *string             `json:"description"`
	Image        *string             `json:"image"`
	Draft        *bool               `json:"draft"`
	Published    *time.Time          `json:"published"`
	CategoryID   *int64              `json:"category_id"`
	TagIDs       []int64             `json:"tag_ids"`
	Password     *string             `json:"password"`
	PasswordHint *string             `json:"passwordHint"`
	Series       *string             `json:"series"`
	SeriesOrder  *int                `json:"seriesOrder"`
	Author       *string             `json:"author"`
	LicenseName  *string             `json:"licenseName"`
	LicenseUrl   *string             `json:"licenseUrl"`
	SourceLink   *string             `json:"sourceLink"`
}

type patchPostRequest struct {
	content.PatchInput
	CategoryID *int64  `json:"category_id"`
	TagIDs     []int64 `json:"tag_ids"`
}

func (s *Server) createPost(c *gin.Context) {
	var input createPostRequest
	if err := c.ShouldBindJSON(&input); err != nil {
		response.BadRequest(c, "请求参数校验失败")
		return
	}
	categoryName := input.Frontmatter.Category
	if input.Category != nil {
		categoryName = *input.Category
	}
	if input.CategoryID != nil {
		item, err := s.termByID(categoryKind, *input.CategoryID)
		if errors.Is(err, sql.ErrNoRows) {
			s.failContent(c, &content.TaxonomyError{Message: "所选分类不存在或已被删除，请刷新后重选"})
			return
		}
		if err != nil {
			response.Internal(c)
			return
		}
		categoryName = item.Name
	}
	category, err := s.canonicalCategory(categoryName, "")
	if err != nil {
		s.failContent(c, err)
		return
	}
	tagNames := input.Frontmatter.Tags
	if input.Tags != nil {
		tagNames = *input.Tags
	}
	if input.TagIDs != nil {
		tagNames, err = s.resolveTagIDs(input.TagIDs)
		if err != nil {
			s.failContent(c, err)
			return
		}
	}
	tags, err := s.canonicalTags(tagNames, nil)
	if err != nil {
		s.failContent(c, err)
		return
	}
	meta := input.Frontmatter
	if input.Description != nil {
		meta.Description = *input.Description
	}
	if input.Image != nil {
		meta.Image = *input.Image
	}
	if input.Draft != nil {
		meta.Draft = *input.Draft
	}
	if input.Published != nil {
		meta.Published = *input.Published
	}
	meta.Category = category
	meta.Tags = tags
	if input.Password != nil {
		meta.Password = strings.TrimSpace(*input.Password)
	}
	if input.PasswordHint != nil {
		meta.PasswordHint = strings.TrimSpace(*input.PasswordHint)
	}
	if input.Series != nil {
		meta.Series = strings.TrimSpace(*input.Series)
	}
	if input.SeriesOrder != nil {
		meta.SeriesOrder = input.SeriesOrder
	}
	if input.Author != nil {
		meta.Author = strings.TrimSpace(*input.Author)
	}
	if input.LicenseName != nil {
		meta.LicenseName = strings.TrimSpace(*input.LicenseName)
	}
	if input.LicenseUrl != nil {
		meta.LicenseUrl = strings.TrimSpace(*input.LicenseUrl)
	}
	if input.SourceLink != nil {
		meta.SourceLink = strings.TrimSpace(*input.SourceLink)
	}
	post, err := s.content.Create(content.Input{Slug: input.Slug, Title: input.Title, Content: input.Content, Frontmatter: meta})
	if err != nil {
		s.failContent(c, err)
		return
	}
	s.indexPost(post)
	response.Created(c, detailDTO(post))
}

func (s *Server) adminListPosts(c *gin.Context) {
	page, size := pagination(c)
	status := c.Query("status")
	if status == "trash" {
		s.trashPosts(c)
		return
	}
	filter := content.Filter{
		Page: page, PageSize: size,
		Category: c.Query("category"), Tag: c.Query("tag"),
		Search: c.Query("keyword"), Status: status,
		IncludeDraft: true,
	}
	posts, total := s.content.List(filter)
	items := make([]gin.H, 0, len(posts))
	for _, post := range posts {
		items = append(items, summaryDTO(post))
	}
	response.OK(c, response.Page{Items: items, Total: int64(total), Page: page, PageSize: size})
}

func (s *Server) adminGetPost(c *gin.Context) {
	post, err := s.content.GetAny(c.Param("id"))
	if err != nil {
		response.NotFound(c, "文章不存在")
		return
	}
	response.OK(c, detailDTO(post))
}

func (s *Server) previewMarkdown(c *gin.Context) {
	var input struct {
		Content string `json:"content"`
	}
	if err := c.ShouldBindJSON(&input); err != nil {
		response.BadRequest(c, "content 不能为空")
		return
	}
	html, err := s.content.Render(input.Content)
	if err != nil {
		response.BadRequest(c, "Markdown 渲染失败")
		return
	}
	response.OK(c, gin.H{"html": html})
}

func (s *Server) updatePost(c *gin.Context) {
	var input patchPostRequest
	if err := c.ShouldBindJSON(&input); err != nil {
		response.BadRequest(c, "请求参数校验失败")
		return
	}
	slug := c.Param("id")
	current, err := s.content.GetAny(slug)
	if err != nil {
		s.failContent(c, err)
		return
	}
	patch := input.PatchInput
	if input.CategoryID != nil {
		item, lookupErr := s.termByID(categoryKind, *input.CategoryID)
		if errors.Is(lookupErr, sql.ErrNoRows) {
			s.failContent(c, &content.TaxonomyError{Message: "所选分类不存在或已被删除，请刷新后重选"})
			return
		}
		if lookupErr != nil {
			response.Internal(c)
			return
		}
		category := item.Name
		patch.Category = &category
	}
	if patch.Category != nil {
		category, taxErr := s.canonicalCategory(*patch.Category, current.Category)
		if taxErr != nil {
			s.failContent(c, taxErr)
			return
		}
		patch.Category = &category
	}
	if input.TagIDs != nil {
		names, resolveErr := s.resolveTagIDs(input.TagIDs)
		if resolveErr != nil {
			s.failContent(c, resolveErr)
			return
		}
		patch.Tags = &names
	}
	if patch.Tags != nil {
		tags, taxErr := s.canonicalTags(*patch.Tags, current.Tags)
		if taxErr != nil {
			s.failContent(c, taxErr)
			return
		}
		patch.Tags = &tags
	}
	post, err := s.content.Update(slug, patch)
	if err != nil {
		s.failContent(c, err)
		return
	}
	if slug != post.Slug {
		_ = s.index.Delete(slug)
	}
	s.indexPost(post)
	response.OK(c, detailDTO(post))
}

func (s *Server) deletePost(c *gin.Context) {
	slug := c.Param("id")
	if err := s.content.Delete(slug); err != nil {
		s.failContent(c, err)
		return
	}
	_ = s.index.Delete(slug)
	response.OK(c, gin.H{"deleted": true, "slug": slug})
}

func (s *Server) trashPosts(c *gin.Context) {
	items, err := s.content.Trash()
	if err != nil {
		s.log.Error("list trash", "error", err)
		response.Internal(c)
		return
	}
	payload := make([]gin.H, 0, len(items))
	for _, post := range items {
		payload = append(payload, summaryDTO(post))
	}
	response.OK(c, gin.H{"items": payload, "total": len(payload)})
}

func (s *Server) restorePost(c *gin.Context) {
	post, err := s.content.Restore(c.Param("id"))
	if err != nil {
		s.failContent(c, err)
		return
	}
	s.indexPost(post)
	response.OK(c, detailDTO(post))
}

func (s *Server) indexPost(post content.Post) {
	if post.Draft || post.Password != "" {
		_ = s.index.Delete(post.Slug)
		return
	}
	if err := s.index.Update(search.Document{
		Slug: post.Slug, Title: post.Title, Description: post.Description,
		Content: post.Raw, Category: post.Category, Tags: strings.Join(post.Tags, " "),
	}); err != nil {
		s.log.Warn("index post", "slug", post.Slug, "error", err)
	}
}

func (s *Server) rebuildSearchIndex() error {
	docs := s.content.SearchDocs()
	payload := make([]search.Document, 0, len(docs))
	for _, doc := range docs {
		payload = append(payload, search.Document{
			Slug: doc.Slug, Title: doc.Title, Description: doc.Description,
			Content: doc.Content, Category: doc.Category, Tags: strings.Join(doc.Tags, " "),
		})
	}
	return s.index.Rebuild(payload)
}

func (s *Server) failContent(c *gin.Context, err error) {
	var taxonomyErr *content.TaxonomyError
	var metaErr *content.MetaError
	switch {
	case errors.As(err, &taxonomyErr):
		response.BadRequest(c, taxonomyErr.Message)
	case errors.As(err, &metaErr):
		response.BadRequest(c, metaErr.Message)
	case errors.Is(err, content.ErrNotFound):
		response.NotFound(c, "文章不存在")
	case errors.Is(err, content.ErrConflict):
		response.Conflict(c, "slug 已存在，或目标文件已存在")
	case errors.Is(err, content.ErrInvalidSlug):
		response.BadRequest(c, "slug 仅支持小写字母、数字和连字符（1–120 个字符，以字母或数字开头）")
	case errors.Is(err, content.ErrInvalid):
		response.BadRequest(c, "标题不能为空且不超过 120 字，正文不能为空")
	default:
		s.log.Error("post operation", "error", err)
		response.Internal(c)
	}
}

// seriesList 返回全部系列及其排序后的公开文章（含封面与最新发布时间用于列表卡片）。
func (s *Server) seriesList(c *gin.Context) {
	if !s.featureEnabled("series") {
		response.NotFound(c, "系列页面已在站点设置中关闭")
		return
	}
	groups := s.content.PublicSeries()
	result := make([]gin.H, 0, len(groups))
	for _, group := range groups {
		items := make([]gin.H, 0, len(group.Posts))
		var cover string
		for _, post := range group.Posts {
			if cover == "" && post.Image != "" {
				cover = post.Image
			}
			items = append(items, summaryDTO(post))
		}
		var latest time.Time
		for _, post := range group.Posts {
			if post.Published.After(latest) {
				latest = post.Published
			}
		}
		result = append(result, gin.H{
			"name": group.Name, "count": group.Count, "cover": cover, "latest": latest, "posts": items,
		})
	}
	response.OK(c, result)
}
