package api

import (
	"errors"
	"strings"

	"github.com/gin-gonic/gin"

	"firefly/internal/content"
	"firefly/internal/response"
	"firefly/internal/search"
)

func summaryDTO(post content.Post) gin.H {
	return gin.H{
		"id": post.Slug, "slug": post.Slug, "title": post.Title,
		"description": post.Description, "published": post.Published, "updated": post.Updated,
		"image": post.Image, "category": post.Category, "tags": post.Tags,
		"pinned": post.Pinned, "draft": post.Draft, "lang": post.Lang,
		"wordCount": post.WordCount, "readMinutes": post.ReadMinutes,
	}
}

func detailDTO(post content.Post) gin.H {
	return gin.H{
		"id": post.Slug, "slug": post.Slug, "title": post.Title,
		"description": post.Description, "contentHtml": post.HTML, "contentRaw": post.Raw,
		"frontmatter": post.Frontmatter, "published": post.Published, "updated": post.Updated,
		"image": post.Image, "category": post.Category, "tags": post.Tags,
		"pinned": post.Pinned, "draft": post.Draft, "lang": post.Lang,
		"wordCount": post.WordCount, "readMinutes": post.ReadMinutes, "encrypted": false,
	}
}

func (s *Server) listPosts(c *gin.Context) {
	page, size := pagination(c)
	filter := content.Filter{
		Page: page, PageSize: size,
		Category: c.Query("category"), Tag: c.Query("tag"), Lang: c.Query("lang"),
		Search: c.Query("search"), Sort: c.Query("sort"),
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
	if post.Password != "" {
		unlockKey := c.Query("unlockKey")
		if unlockKey == "" {
			payload["contentHtml"] = "<p>本文已加密，请输入密码后查看。</p>"
			payload["contentRaw"] = ""
			payload["encrypted"] = true
		} else {
			payload["encrypted"] = false
		}
	}
	prev, next := s.content.PrevNext(post.Slug)
	related := s.content.Related(post.Slug, 4)
	relatedDTO := make([]gin.H, 0, len(related))
	for _, item := range related {
		relatedDTO = append(relatedDTO, summaryDTO(item))
	}
	payload["prev"], payload["next"], payload["relatedPosts"] = prev, next, relatedDTO
	response.OK(c, payload)
}

func (s *Server) createPost(c *gin.Context) {
	var input content.Input
	if err := c.ShouldBindJSON(&input); err != nil {
		response.BadRequest(c, "请求参数校验失败")
		return
	}
	post, err := s.content.Create(input)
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
	var input content.PatchInput
	if err := c.ShouldBindJSON(&input); err != nil {
		response.BadRequest(c, "请求参数校验失败")
		return
	}
	slug := c.Param("id")
	post, err := s.content.Update(slug, input)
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
	if post.Draft {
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

func (s *Server) failContent(c *gin.Context, err error) {
	switch {
	case errors.Is(err, content.ErrNotFound):
		response.NotFound(c, "文章不存在")
	case errors.Is(err, content.ErrConflict):
		response.Conflict(c, "slug 已存在")
	case errors.Is(err, content.ErrInvalid):
		response.BadRequest(c, "标题与正文不能为空")
	default:
		s.log.Error("post operation", "error", err)
		response.Internal(c)
	}
}
