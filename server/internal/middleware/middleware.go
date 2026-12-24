package middleware

import (
	"log/slog"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"golang.org/x/time/rate"

	"firefly/internal/response"
)

// RequestID 为每个请求生成可串联日志的 ID。
func RequestID() gin.HandlerFunc {
	return func(c *gin.Context) {
		id := c.GetHeader("X-Request-Id")
		if id == "" {
			id = time.Now().Format("20060102150405") + "-" + randomHex(6)
		}
		c.Set("request_id", id)
		c.Header("X-Request-Id", id)
		c.Next()
	}
}

// Logger 以 slog JSON 输出请求路径、状态码与耗时。
func Logger(logger *slog.Logger) gin.HandlerFunc {
	return func(c *gin.Context) {
		start := time.Now()
		c.Next()
		logger.Info("request",
			"request_id", c.GetString("request_id"),
			"method", c.Request.Method,
			"path", c.Request.URL.Path,
			"status", c.Writer.Status(),
			"duration_ms", time.Since(start).Milliseconds(),
			"ip", c.ClientIP(),
		)
	}
}

// CORS 仅允许配置中的前端来源携带凭据访问。
func CORS(allowed []string) gin.HandlerFunc {
	allowAll := false
	set := make(map[string]struct{}, len(allowed))
	for _, origin := range allowed {
		if origin == "*" {
			allowAll = true
			continue
		}
		set[strings.ToLower(strings.TrimSuffix(origin, "/"))] = struct{}{}
	}
	return func(c *gin.Context) {
		origin := c.GetHeader("Origin")
		if origin != "" {
			_, ok := set[strings.ToLower(origin)]
			if allowAll || ok {
				c.Header("Access-Control-Allow-Origin", origin)
				c.Header("Vary", "Origin")
				c.Header("Access-Control-Allow-Credentials", "true")
				c.Header("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS")
				c.Header("Access-Control-Allow-Headers", "Authorization,Content-Type,X-CSRF-Token,X-Request-Id")
				c.Header("Access-Control-Max-Age", "600")
			}
		}
		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}
		c.Next()
	}
}

// LoginRateLimit 按 IP 限制登录尝试，超出返回 429（错误码 10007）。
func LoginRateLimit() gin.HandlerFunc {
	var mu sync.Mutex
	limiters := map[string]*rate.Limiter{}
	return func(c *gin.Context) {
		ip := c.ClientIP()
		mu.Lock()
		limiter, ok := limiters[ip]
		if !ok {
			limiter = rate.NewLimiter(rate.Every(12*time.Second), 5)
			limiters[ip] = limiter
		}
		mu.Unlock()
		if !limiter.Allow() {
			response.Error(c, http.StatusTooManyRequests, response.CodeRateLimited, "登录尝试过于频繁，请稍后再试")
			return
		}
		c.Next()
	}
}

type Session struct {
	Username  string
	CSRFToken string
}

type SessionLookup func(token string) (Session, error)

// Auth 校验 Bearer Token；SSE 场景允许通过 query 参数传递（EventSource 无法设置请求头）。
func Auth(lookup SessionLookup) gin.HandlerFunc {
	return func(c *gin.Context) {
		token := bearerToken(c.GetHeader("Authorization"))
		if token == "" && strings.HasSuffix(c.Request.URL.Path, "/logs") {
			token = c.Query("token")
		}
		if token == "" {
			response.Unauthorized(c, "未认证或令牌已过期")
			return
		}
		session, err := lookup(token)
		if err != nil {
			response.Unauthorized(c, "未认证或令牌已过期")
			return
		}
		c.Set("session", session)
		c.Set("token", token)
		c.Next()
	}
}

// CSRF 校验双提交 Token，写操作必须携带 X-CSRF-Token。
func CSRF() gin.HandlerFunc {
	return func(c *gin.Context) {
		switch c.Request.Method {
		case http.MethodGet, http.MethodHead, http.MethodOptions:
			c.Next()
			return
		}
		value, ok := c.Get("session")
		if !ok {
			response.Unauthorized(c, "未认证或令牌已过期")
			return
		}
		session, _ := value.(Session)
		if session.CSRFToken == "" || c.GetHeader("X-CSRF-Token") != session.CSRFToken {
			response.Error(c, http.StatusForbidden, response.CodeCSRF, "CSRF Token 缺失或无效")
			return
		}
		c.Next()
	}
}

func bearerToken(header string) string {
	const prefix = "Bearer "
	if len(header) > len(prefix) && strings.EqualFold(header[:len(prefix)], prefix) {
		return strings.TrimSpace(header[len(prefix):])
	}
	return ""
}
