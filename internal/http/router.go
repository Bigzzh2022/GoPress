package httpapi

import (
	"context"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"gopress/internal/config"
	"gopress/internal/http/middleware"
	"gopress/internal/http/response"
	"gopress/internal/modules/auth"
	"gopress/internal/modules/comments"
	"gopress/internal/modules/dashboard"
	"gopress/internal/modules/media"
	"gopress/internal/modules/posts"
	"gopress/internal/modules/profile"
	"gopress/internal/modules/settings"
	"gopress/internal/modules/taxonomy"
	"gopress/internal/modules/updates"
	"gopress/internal/platform/cache"
	"gopress/internal/platform/markdown"
)

const (
	maxRequestBodyBytes = 2 << 20 // 2 MiB, matching the reverse proxy limit
	publicRateLimit     = 120     // requests per minute per client IP
	commentRateLimit    = 10      // comments per minute per client IP
	loginRateLimit      = 10      // failed attempts per minute per client IP
	refreshRateLimit    = 30      // refresh calls per minute per client IP
)

func NewRouter(cfg config.Config, db *gorm.DB, publicCache *cache.Cache) *gin.Engine {
	router := gin.New()
	// Only trust forwarding headers from explicit proxies; otherwise ClientIP
	// would collapse to the proxy address and turn per-IP limits global.
	var trustedProxies []string
	if len(cfg.TrustedProxies) > 0 {
		trustedProxies = cfg.TrustedProxies
	}
	if err := router.SetTrustedProxies(trustedProxies); err != nil {
		panic("invalid TRUSTED_PROXIES: " + err.Error())
	}
	router.Use(
		middleware.RequestLogger(),
		gin.Recovery(),
		middleware.SecurityHeaders(),
		middleware.CORS(cfg.CORSOrigins),
	)

	renderer := markdown.NewRenderer()
	tokens := auth.NewTokenManager(cfg.JWTSecret, cfg.AccessTokenTTL)
	loginLimiter := middleware.NewRateLimiter(publicCache.Client, "login", loginRateLimit, time.Minute)
	refreshLimiter := middleware.NewRateLimiter(publicCache.Client, "refresh", refreshRateLimit, time.Minute)
	publicLimiter := middleware.NewRateLimiter(publicCache.Client, "public", publicRateLimit, time.Minute)
	commentLimiter := middleware.NewRateLimiter(publicCache.Client, "comment", commentRateLimit, time.Minute)
	authHandler := auth.NewHandler(
		db, tokens, publicCache.Client, cfg.RefreshTokenTTL, cfg.CookieSecure,
		loginLimiter, refreshLimiter,
	)
	postService := posts.NewService(db, renderer, publicCache)
	postHandler := posts.NewHandler(postService, publicCache, renderer)
	taxonomyService := taxonomy.NewService(db, publicCache)
	taxonomyHandler := taxonomy.NewHandler(taxonomyService, publicCache)
	profileHandler := profile.NewHandler(db, publicCache)
	settingsHandler := settings.NewHandler(db, publicCache)
	dashboardHandler := dashboard.NewHandler(db)
	commentHandler := comments.NewHandler(comments.NewService(db))
	mediaHandler := media.NewHandler(db, cfg.UploadDir, cfg.MaxUploadBytes)
	updateHandler := updates.NewHandler(updates.NewService(updates.Config{
		Repository: cfg.GitHubRepo,
		Branch:     cfg.GitHubBranch,
		Token:      cfg.GitHubToken,
	}))

	api := router.Group("/api/v1")
	api.Use(middleware.BodyLimit(maxRequestBodyBytes))

	api.GET("/health", func(c *gin.Context) {
		ctx, cancel := context.WithTimeout(c.Request.Context(), 2*time.Second)
		defer cancel()
		status := "ok"
		code := http.StatusOK
		if sqlDB, err := db.DB(); err != nil {
			status, code = "degraded", http.StatusServiceUnavailable
		} else if err := sqlDB.PingContext(ctx); err != nil {
			status, code = "degraded", http.StatusServiceUnavailable
		}
		if status == "ok" && publicCache != nil && publicCache.Client != nil {
			if err := publicCache.Client.Ping(ctx).Err(); err != nil {
				status, code = "degraded", http.StatusServiceUnavailable
			}
		}
		c.JSON(code, gin.H{"data": gin.H{"status": status}})
	})

	public := api.Group("")
	public.Use(middleware.Limit(publicLimiter))
	public.GET("/posts", postHandler.PublicList)
	public.GET("/posts/:slug", postHandler.PublicDetail)
	public.GET("/posts/:slug/related", postHandler.Related)
	public.GET("/archives", postHandler.PublicArchives)
	public.GET("/feed.xml", postHandler.PublicFeed)
	public.GET("/posts/:slug/comments", commentHandler.PublicList)
	public.POST("/posts/:slug/comments", middleware.Limit(commentLimiter), commentHandler.Create)
	public.GET("/categories", taxonomyHandler.PublicCategories)
	public.GET("/tags", taxonomyHandler.PublicTags)
	public.GET("/profile", profileHandler.Public)
	public.GET("/settings", settingsHandler.Public)

	api.POST("/auth/login", authHandler.Login)
	trustedOrigin := middleware.RequireTrustedOrigin(cfg.CORSOrigins)
	api.POST("/auth/refresh", trustedOrigin, authHandler.Refresh)
	api.POST("/auth/logout", trustedOrigin, authHandler.Logout)
	api.GET("/auth/me", authHandler.Authenticate(), authHandler.Me)

	admin := api.Group("/admin", authHandler.Authenticate(), auth.RequireAdmin(db))
	admin.GET("/dashboard", dashboardHandler.Get)
	admin.GET("/posts", postHandler.AdminList)
	admin.POST("/posts", postHandler.Create)
	admin.GET("/posts/:id", postHandler.AdminDetail)
	admin.PUT("/posts/:id", postHandler.Update)
	admin.DELETE("/posts/:id", postHandler.Delete)
	admin.POST("/posts/:id/restore", postHandler.Restore)
	admin.DELETE("/posts/:id/purge", postHandler.Purge)
	admin.POST("/posts/batch", postHandler.Batch)
	admin.PATCH("/posts/:id/status", postHandler.SetStatus)
	admin.POST("/markdown/preview", postHandler.Preview)
	admin.GET("/categories", taxonomyHandler.AdminCategories)
	admin.POST("/categories", taxonomyHandler.CreateCategory)
	admin.PUT("/categories/:id", taxonomyHandler.UpdateCategory)
	admin.DELETE("/categories/:id", taxonomyHandler.DeleteCategory)
	admin.GET("/tags", taxonomyHandler.AdminTags)
	admin.POST("/tags", taxonomyHandler.CreateTag)
	admin.PUT("/tags/:id", taxonomyHandler.UpdateTag)
	admin.DELETE("/tags/:id", taxonomyHandler.DeleteTag)
	admin.GET("/profile", profileHandler.Admin)
	admin.PUT("/profile", profileHandler.Update)
	admin.PUT("/profile/password", profileHandler.ChangePassword)
	admin.GET("/settings", settingsHandler.Admin)
	admin.PUT("/settings", settingsHandler.Update)
	admin.GET("/comments", commentHandler.AdminList)
	admin.PATCH("/comments/:id/status", commentHandler.UpdateStatus)
	admin.DELETE("/comments/:id", commentHandler.Delete)
	admin.GET("/media", mediaHandler.List)
	admin.DELETE("/media/:id", mediaHandler.Delete)
	admin.GET("/system/update", updateHandler.Check)

	// Uploads bypass the JSON body limit but keep the same authentication.
	uploadAdmin := router.Group("/api/v1/admin",
		authHandler.Authenticate(), auth.RequireAdmin(db), middleware.BodyLimit(cfg.MaxUploadBytes))
	uploadAdmin.POST("/media", mediaHandler.Upload)

	router.GET("/uploads/:name", mediaHandler.Serve)

	router.NoRoute(func(c *gin.Context) {
		response.Error(c, http.StatusNotFound, response.CodeNotFound, "route not found")
	})
	return router
}
