package api

import (
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"firefly/internal/config"
	"firefly/internal/content"
	"firefly/internal/middleware"
	"firefly/internal/response"
	"firefly/internal/search"
	"firefly/internal/store"
)

type Server struct {
	cfg          *config.Config
	db           *store.Store
	content      *content.Manager
	index        *search.Index
	log          *slog.Logger
	passwordHash []byte
	upstreams    *upstreamChecker
	updates      *updateManager
	integrations *integrationCache
}

func New(cfg *config.Config, db *store.Store, posts *content.Manager, index *search.Index, logger *slog.Logger) (*Server, error) {
	hash, err := hashPassword(cfg.AdminPassword)
	if err != nil {
		return nil, err
	}
	server := &Server{
		cfg: cfg, db: db, content: posts, index: index, log: logger, passwordHash: hash,
	}
	if err := server.seedTaxonomy(); err != nil {
		return nil, err
	}
	server.upstreams = newUpstreamChecker(cfg)
	server.updates = newUpdateManager(server)
	server.integrations = newIntegrationCache()
	return server, nil
}

func (s *Server) Router() *gin.Engine {
	router := gin.New()
	router.Use(gin.Recovery(), middleware.RequestID(), middleware.Logger(s.log), middleware.CORS(s.cfg.AllowedOrigins))
	router.MaxMultipartMemory = 32 << 20

	api := router.Group("/api/v1")
	api.GET("/health", s.health)

	api.POST("/auth/login", middleware.LoginRateLimit(), s.login)
	authorized := api.Group("", middleware.Auth(s.lookupSession))
	authorized.POST("/auth/logout", middleware.CSRF(), s.logout)
	authorized.GET("/auth/session", s.session)

	api.GET("/posts", s.listPosts)
	api.GET("/posts/:slug", s.getPost)
	api.GET("/tags", s.tags)
	api.GET("/categories", s.categories)
	api.GET("/dynamics", s.listDynamics)
	api.GET("/friends", s.listFriends)
	api.GET("/gallery/albums", s.listAlbums)
	api.GET("/gallery/albums/:id/photos", s.listPhotos)
	api.GET("/music/config", s.musicConfig)
	api.GET("/music/playlist", s.musicPlaylist)
	api.GET("/comments/config", s.commentsConfig)
	api.GET("/guestbook", s.guestbook)
	api.GET("/series", s.seriesList)
	api.GET("/projects", s.listProjects)
	api.GET("/projects/:slug", s.getPublicProject)
	api.GET("/integrations/bangumi", s.integrationBangumi)
	api.GET("/integrations/vndb", s.integrationVNDB)
	api.GET("/integrations/mal", s.integrationMAL)
	api.GET("/integrations/bilibili", s.integrationBilibili)
	api.GET("/dynamics.json", s.fireflyDynamicJSON)
	api.GET("/atom.xml", s.atomFeed)
	api.GET("/llms.txt", s.llmsTxt)
	api.GET("/og/:slug", s.ogImageSVG)
	api.GET("/search", s.searchPosts)
	api.GET("/feed.xml", s.feed)

	// Firefly 文档约定的固定根路径（RSS / Atom / llms.txt / 动态 JSON）。
	router.GET("/rss.xml", s.feed)
	router.GET("/atom.xml", s.atomFeed)
	router.GET("/llms.txt", s.llmsTxt)
	router.GET("/api/dynamic.json", s.fireflyDynamicJSON)
	api.POST("/stats/view", s.recordView)
	api.GET("/public/post-meta", s.postMeta)
	api.GET("/public/site-stats", s.siteStats)
	api.GET("/public/configs", s.publicConfigs)
	api.GET("/public/configs/:key", s.publicConfig)

	admin := api.Group("/admin", middleware.Auth(s.lookupSession), middleware.CSRF())
	admin.POST("/posts", s.createPost)
	admin.GET("/posts", s.adminListPosts)
	admin.GET("/posts/:id", s.adminGetPost)
	admin.PATCH("/posts/:id", s.updatePost)
	admin.DELETE("/posts/:id", s.deletePost)
	admin.GET("/categories", s.adminListTerms(categoryKind))
	admin.POST("/categories", s.adminCreateTerm(categoryKind))
	admin.GET("/categories/:id", s.adminGetTerm(categoryKind))
	admin.PUT("/categories/:id", s.adminUpdateTerm(categoryKind))
	admin.PATCH("/categories/:id", s.adminUpdateTerm(categoryKind))
	admin.DELETE("/categories/:id", s.adminDeleteTerm(categoryKind))
	admin.GET("/tags", s.adminListTerms(tagKind))
	admin.POST("/tags", s.adminCreateTerm(tagKind))
	admin.GET("/tags/:id", s.adminGetTerm(tagKind))
	admin.PUT("/tags/:id", s.adminUpdateTerm(tagKind))
	admin.PATCH("/tags/:id", s.adminUpdateTerm(tagKind))
	admin.DELETE("/tags/:id", s.adminDeleteTerm(tagKind))
	admin.GET("/posts/trash", s.trashPosts)
	admin.POST("/posts/:id/restore", s.restorePost)
	admin.POST("/markdown/preview", s.previewMarkdown)
	admin.GET("/dynamics", s.adminListDynamics)
	admin.POST("/dynamics", s.createDynamic)
	admin.PATCH("/dynamics/:id", s.updateDynamic)
	admin.DELETE("/dynamics/:id", s.deleteDynamic)
	admin.GET("/friends", s.adminListFriends)
	admin.POST("/friends", s.createFriend)
	admin.PATCH("/friends/:id", s.updateFriend)
	admin.DELETE("/friends/:id", s.deleteFriend)
	admin.GET("/gallery/albums", s.adminListAlbums)
	admin.GET("/gallery/albums/:id/photos", s.adminGetPhotos)
	admin.POST("/gallery/albums", s.createAlbum)
	admin.PATCH("/gallery/albums/:id", s.updateAlbum)
	admin.DELETE("/gallery/albums/:id", s.deleteAlbum)
	admin.POST("/gallery/albums/:id/photos", s.addPhotos)
	admin.PUT("/gallery/albums/:id/photos", s.replacePhotos)
	admin.DELETE("/gallery/photos/:photoId", s.deletePhoto)
	admin.GET("/projects", s.adminListProjects)
	admin.GET("/projects/:slug", s.adminGetProject)
	admin.POST("/projects", s.createProject)
	admin.PUT("/projects/:slug", s.updateProject)
	admin.PATCH("/projects/:slug", s.updateProject)
	admin.DELETE("/projects/:slug", s.deleteProject)
	admin.PUT("/music/config", s.updateMusicConfig)
	admin.PUT("/comments/config", s.updateCommentsConfig)
	admin.GET("/configs", s.listConfigs)
	admin.GET("/configs/:key", s.getConfig)
	admin.PUT("/configs/:key", s.updateConfig)
	admin.DELETE("/configs/:key/overlay", s.resetConfig)
	admin.GET("/site/settings", s.getSiteSettings)
	admin.PUT("/site/settings", s.updateSiteSettings)
	admin.GET("/media", s.listMedia)
	admin.POST("/media/upload", s.uploadMedia)
	admin.DELETE("/media/:id", s.deleteMedia)
	admin.GET("/updates", s.updateOverview)
	admin.GET("/updates/check", s.checkUpdates)
	admin.POST("/updates/sync", s.startSync)
	admin.GET("/updates/tasks/:id", s.getUpdateTask)
	admin.GET("/dashboard", s.dashboard)
	return router
}

func (s *Server) health(c *gin.Context) {
	if err := s.db.DB.Ping(); err != nil {
		response.Error(c, http.StatusServiceUnavailable, response.CodeInternal, "数据库不可用")
		return
	}
	response.OK(c, gin.H{"status": "ok"})
}

func (s *Server) recordView(c *gin.Context) {
	var input struct {
		Path string `json:"path"`
	}
	if err := c.ShouldBindJSON(&input); err != nil || strings.TrimSpace(input.Path) == "" {
		response.BadRequest(c, "path 不能为空")
		return
	}
	if _, err := s.db.DB.Exec(`INSERT INTO visits (path, ip, created_at) VALUES (?, ?, ?)`,
		input.Path, c.ClientIP(), time.Now().UTC().Format(time.RFC3339)); err != nil {
		s.log.Error("record view", "error", err)
		response.Internal(c)
		return
	}
	response.OK(c, gin.H{"recorded": true})
}

func (s *Server) postMeta(c *gin.Context) {
	posts := s.content.AllPublic()
	items := make([]gin.H, 0, len(posts))
	for _, post := range posts {
		items = append(items, gin.H{
			"id": post.Slug, "slug": post.Slug, "title": post.Title,
			"description": post.Description, "published": post.Published,
			"image": post.Image, "category": post.Category, "tags": post.Tags,
			"pinned": post.Pinned, "lang": post.Lang,
		})
	}
	response.OK(c, items)
}

func (s *Server) siteStats(c *gin.Context) {
	posts, categories, tags, words := s.content.Stats()
	var visits int64
	_ = s.db.DB.QueryRow(`SELECT COUNT(1) FROM visits`).Scan(&visits)
	response.OK(c, gin.H{
		"postCount": posts, "categoryCount": categories, "tagCount": tags,
		"totalWords": words, "visitCount": visits,
		"lastUpdated": s.content.LastUpdated(),
	})
}

func (s *Server) searchPosts(c *gin.Context) {
	if !s.featureEnabled("search") {
		response.NotFound(c, "搜索功能已在站点设置中关闭")
		return
	}
	keyword := strings.TrimSpace(c.Query("q"))
	if keyword == "" {
		response.OK(c, response.Page{Items: []search.Hit{}, Total: 0, Page: 1, PageSize: 20})
		return
	}
	limit := 20
	if value := c.Query("limit"); value != "" {
		if parsed, err := strconv.Atoi(value); err == nil && parsed > 0 && parsed <= 50 {
			limit = parsed
		}
	}
	hits, err := s.index.Query(keyword, minInt(limit*3, 150))
	if err != nil {
		s.log.Error("search", "error", err)
		response.Internal(c)
		return
	}
	// 二次过滤草稿与未到发布时间的定时文章，防止索引层泄露未公开内容。
	visible := make([]search.Hit, 0, minInt(limit, len(hits)))
	for _, hit := range hits {
		if _, err := s.content.Get(hit.Slug); err != nil {
			continue
		}
		visible = append(visible, hit)
		if len(visible) >= limit {
			break
		}
	}
	response.OK(c, response.Page{Items: visible, Total: int64(len(visible)), Page: 1, PageSize: limit})
}

func minInt(left, right int) int {
	if left < right {
		return left
	}
	return right
}

func (s *Server) guestbook(c *gin.Context) {
	if !s.featureEnabled("guestbook") {
		response.NotFound(c, "留言板页面已在站点设置中关闭")
		return
	}
	site, _ := s.effectiveConfig("site")
	customMD := strings.TrimSpace(stringValue(site, "guestbookContent"))
	path := filepath.Join(filepath.Dir(s.cfg.ContentDir), "guestbook.md")
	body, err := os.ReadFile(path)
	rawMD := customMD
	renderedHTML := "<p>欢迎留言。</p>"
	if rawMD != "" {
		if rendered, renderErr := s.content.Render(rawMD); renderErr == nil {
			renderedHTML = rendered
		}
	} else if err == nil && len(body) > 0 {
		rawMD = string(body)
		if rendered, renderErr := s.content.Render(rawMD); renderErr == nil {
			renderedHTML = rendered
		}
	}
	config, _ := s.effectiveConfig("comment")
	response.OK(c, gin.H{"html": renderedHTML, "contentMd": rawMD, "comment": config})
}

// pagination 同时兼容 pageSize 与 page_size 两种写法。
func pagination(c *gin.Context) (int, int) {
	page, size := 1, 20
	if value, err := strconv.Atoi(c.Query("page")); err == nil && value > 0 {
		page = value
	}
	raw := c.Query("pageSize")
	if raw == "" {
		raw = c.Query("page_size")
	}
	if value, err := strconv.Atoi(raw); err == nil && value > 0 {
		size = value
	}
	if size > 100 {
		size = 100
	}
	return page, size
}

func scanTime(value string) time.Time {
	parsed, _ := time.Parse(time.RFC3339, value)
	return parsed
}
