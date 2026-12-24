package api

import (
	"crypto/rand"
	"crypto/subtle"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"strings"
	"time"

	"golang.org/x/crypto/argon2"

	"github.com/gin-gonic/gin"

	"firefly/internal/middleware"
	"firefly/internal/response"
)

var errUnauthorized = errors.New("unauthorized")

func randomToken(bytes int) string {
	buf := make([]byte, bytes)
	if _, err := rand.Read(buf); err != nil {
		return ""
	}
	return hex.EncodeToString(buf)
}

// hashPassword 使用 Argon2id 生成带盐的可校验哈希。
func hashPassword(password string) ([]byte, error) {
	salt := make([]byte, 16)
	if _, err := rand.Read(salt); err != nil {
		return nil, err
	}
	key := argon2.IDKey([]byte(password), salt, 1, 64*1024, 4, 32)
	encoded := base64.RawStdEncoding.EncodeToString(salt) + "$" + base64.RawStdEncoding.EncodeToString(key)
	return []byte(encoded), nil
}

func verifyPassword(encoded []byte, password string) bool {
	parts := strings.SplitN(string(encoded), "$", 2)
	if len(parts) != 2 {
		return false
	}
	salt, err := base64.RawStdEncoding.DecodeString(parts[0])
	if err != nil {
		return false
	}
	want, err := base64.RawStdEncoding.DecodeString(parts[1])
	if err != nil {
		return false
	}
	got := argon2.IDKey([]byte(password), salt, 1, 64*1024, 4, 32)
	return subtle.ConstantTimeCompare(got, want) == 1
}

type loginInput struct {
	Username string `json:"username" binding:"required"`
	Password string `json:"password" binding:"required"`
}

func (s *Server) login(c *gin.Context) {
	var input loginInput
	if err := c.ShouldBindJSON(&input); err != nil {
		response.BadRequest(c, "用户名与密码不能为空")
		return
	}
	if input.Username != s.cfg.AdminUser || !verifyPassword(s.passwordHash, input.Password) {
		response.Error(c, 401, response.CodeUnauthorized, "用户名或密码错误")
		return
	}
	token := randomToken(32)
	csrf := randomToken(24)
	expires := time.Now().Add(s.cfg.SessionTTL)
	_, _ = s.db.DB.Exec(`DELETE FROM sessions WHERE expires_at < ?`, time.Now().UTC().Format(time.RFC3339))
	if _, err := s.db.DB.Exec(
		`INSERT INTO sessions (token, csrf_token, username, expires_at, created_at) VALUES (?, ?, ?, ?, ?)`,
		token, csrf, input.Username, expires.UTC().Format(time.RFC3339), time.Now().UTC().Format(time.RFC3339),
	); err != nil {
		s.log.Error("create session", "error", err)
		response.Internal(c)
		return
	}
	response.OK(c, gin.H{"token": token, "csrfToken": csrf, "expiresAt": expires.UTC()})
}

func (s *Server) logout(c *gin.Context) {
	token := c.GetString("token")
	if _, err := s.db.DB.Exec(`DELETE FROM sessions WHERE token = ?`, token); err != nil {
		s.log.Error("delete session", "error", err)
		response.Internal(c)
		return
	}
	response.OK(c, gin.H{"loggedOut": true})
}

func (s *Server) session(c *gin.Context) {
	session, ok := c.Get("session")
	if !ok {
		response.Unauthorized(c, "未认证或令牌已过期")
		return
	}
	value := session.(middleware.Session)
	response.OK(c, gin.H{
		"authenticated": true,
		"username":      value.Username,
		"csrfToken":     value.CSRFToken,
	})
}

func (s *Server) lookupSession(token string) (middleware.Session, error) {
	var username, csrf, expiresAt string
	err := s.db.DB.QueryRow(
		`SELECT username, csrf_token, expires_at FROM sessions WHERE token = ?`, token,
	).Scan(&username, &csrf, &expiresAt)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return middleware.Session{}, errUnauthorized
		}
		return middleware.Session{}, err
	}
	expires, err := time.Parse(time.RFC3339, expiresAt)
	if err != nil || time.Now().After(expires) {
		_, _ = s.db.DB.Exec(`DELETE FROM sessions WHERE token = ?`, token)
		return middleware.Session{}, errUnauthorized
	}
	return middleware.Session{Username: username, CSRFToken: csrf}, nil
}
