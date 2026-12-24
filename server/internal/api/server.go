package api

import (
	"database/sql"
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
	builds       *buildManager
}

func New(cfg *config.Config, db *store.Store, posts *content.Manager, index *search.Index, logger *slog.Logger) (*Server, error) {
	hash, err := hashPassword(cfg.AdminPassword)
	if err != nil {
		return nil, err
	}
	server := &Server{
		cfg: cfg, db: db, content: posts, index: index, log: logger, passwordHash: hash,
	}
	server.builds = newBuildManager(db, posts, index, logger)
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
	api.GET("/search", s.searchPosts)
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
	admin.GET("/posts/trash", s.trashPosts)
	admin.POST("/posts/:id/restore", s.restorePost)
	admin.POST("/markdown/preview", s.previewMarkdown)
	admin.POST("/dynamics", s.createDynamic)
	admin.PATCH("/dynamics/:id", s.updateDynamic)
	admin.DELETE("/dynamics/:id", s.deleteDynamic)
	admin.POST("/friends", s.createFriend)
	admin.PATCH("/friends/:id", s.updateFriend)
	admin.DELETE("/friends/:id", s.deleteFriend)
	admin.POST("/gallery/albums", s.createAlbum)
	admin.PATCH("/gallery/albums/:id", s.updateAlbum)
	admin.DELETE("/gallery/albums/:id", s.deleteAlbum)
	admin.PUT("/music/config", s.updateMusicConfig)
	admin.PUT("/comments/config", s.updateCommentsConfig)
	admin.GET("/configs", s.listConfigs)
	admin.GET("/configs/:key", s.getConfig)
	admin.PUT("/configs/:key", s.updateConfig)
	admin.DELETE("/configs/:key/overlay", s.resetConfig)
	admin.GET("/media", s.listMedia)
	admin.POST("/media/upload", s.uploadMedia)
	admin.DELETE("/media/:id", s.deleteMedia)
	admin.GET("/site/status", s.siteStatus)
	admin.POST("/site/build", s.startBuild)
	admin.GET("/site/build/:buildId/logs", s.buildLogs)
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
	posts, _ := s.content.List(content.Filter{Page: 1, PageSize: 100})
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
	hits, err := s.index.Query(keyword, limit)
	if err != nil {
		s.log.Error("search", "error", err)
		response.Internal(c)
		return
	}
	response.OK(c, response.Page{Items: hits, Total: int64(len(hits)), Page: 1, PageSize: limit})
}

func (s *Server) guestbook(c *gin.Context) {
	path := filepath.Join(filepath.Dir(s.cfg.ContentDir), "guestbook.md")
	body, err := os.ReadFile(path)
	html := "<p>欢迎留言。</p>"
	if err == nil && len(body) > 0 {
		if rendered, renderErr := s.content.Render(string(body)); renderErr == nil {
			html = rendered
		}
	}
	config, _ := s.effectiveConfig("comment")
	response.OK(c, gin.H{"html": html, "comment": config})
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

func (s *Server) optionalAuth(c *gin.Context) bool {
	token := ""
	header := c.GetHeader("Authorization")
	if strings.HasPrefix(strings.ToLower(header), "bearer ") {
		token = strings.TrimSpace(header[7:])
	}
	if token == "" {
		return false
	}
	_, err := s.lookupSession(token)
	return err == nil
}

func scanTime(value string) time.Time {
	parsed, _ := time.Parse(time.RFC3339, value)
	return parsed
}

func nullableTime(value sql.NullString) *time.Time {
	if !value.Valid {
		return nil
	}
	parsed := scanTime(value.String)
	return &parsed
}
