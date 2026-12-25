package api

import (
	"database/sql"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"firefly/internal/response"
)

func (s *Server) listMedia(c *gin.Context) {
	page, size := pagination(c)
	var conds []string
	args := []any{}
	if mediaType := c.Query("type"); mediaType != "" {
		conds = append(conds, "type = ?")
		args = append(args, mediaType)
	}
	if keyword := strings.TrimSpace(c.Query("keyword")); keyword != "" {
		conds = append(conds, "filename LIKE ?")
		args = append(args, "%"+keyword+"%")
	}
	where := ""
	if len(conds) > 0 {
		where = " WHERE " + strings.Join(conds, " AND ")
	}
	var total int64
	if err := s.db.DB.QueryRow(`SELECT COUNT(1) FROM media`+where, args...).Scan(&total); err != nil {
		response.Internal(c)
		return
	}
	rows, err := s.db.DB.Query(
		`SELECT id, filename, url, type, size, mime, created_at FROM media`+where+
			` ORDER BY created_at DESC LIMIT ? OFFSET ?`,
		append(args, size, (page-1)*size)...,
	)
	if err != nil {
		response.Internal(c)
		return
	}
	defer rows.Close()
	items := make([]gin.H, 0)
	for rows.Next() {
		var id, filename, url, mediaType, mime, createdAt string
		var bytes int64
		if err := rows.Scan(&id, &filename, &url, &mediaType, &bytes, &mime, &createdAt); err != nil {
			response.Internal(c)
			return
		}
		items = append(items, gin.H{
			"id": id, "filename": filename, "url": url, "type": mediaType,
			"size": bytes, "mime": mime, "createdAt": scanTime(createdAt),
		})
	}
	response.OK(c, response.Page{Items: items, Total: total, Page: page, PageSize: size})
}

func (s *Server) uploadMedia(c *gin.Context) {
	file, err := c.FormFile("file")
	if err != nil {
		response.BadRequest(c, "缺少上传文件")
		return
	}
	// 上限与 Nginx client_max_body_size 128m 对齐，兼容本地无损音乐与图片，防止超大文件写满磁盘。
	if file.Size > 128<<20 {
		response.BadRequest(c, "文件大小不能超过 128 MB")
		return
	}
	opened, err := file.Open()
	if err != nil {
		response.Internal(c)
		return
	}
	defer opened.Close()
	head := make([]byte, 512)
	n, _ := opened.Read(head)
	mime := http.DetectContentType(head[:n])
	mediaType := ""
	switch {
	case strings.HasPrefix(mime, "image/"):
		mediaType = "image"
	case strings.HasPrefix(mime, "audio/"):
		mediaType = "audio"
	default:
		response.BadRequest(c, "仅支持图片或音频文件")
		return
	}
	if _, err := opened.Seek(0, io.SeekStart); err != nil {
		response.Internal(c)
		return
	}
	if err := os.MkdirAll(s.cfg.UploadsDir, 0o755); err != nil {
		response.Internal(c)
		return
	}
	ext := strings.ToLower(filepath.Ext(file.Filename))
	if ext == "" {
		ext = extensionForMime(mime)
	}
	stored := randomToken(12) + ext
	destination := filepath.Join(s.cfg.UploadsDir, stored)
	target, err := os.Create(destination)
	if err != nil {
		s.log.Error("create upload", "error", err)
		response.Internal(c)
		return
	}
	if _, err := io.Copy(target, opened); err != nil {
		target.Close()
		os.Remove(destination)
		response.Internal(c)
		return
	}
	target.Close()

	id := "media-" + randomToken(6)
	url := "/uploads/" + stored
	createdAt := time.Now().UTC()
	if _, err := s.db.DB.Exec(
		`INSERT INTO media (id, filename, stored_name, url, type, size, mime, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		id, file.Filename, stored, url, mediaType, file.Size, mime, createdAt.Format(time.RFC3339),
	); err != nil {
		os.Remove(destination)
		response.Internal(c)
		return
	}
	response.Created(c, gin.H{
		"id": id, "filename": file.Filename, "url": url, "type": mediaType,
		"size": file.Size, "mime": mime, "createdAt": createdAt,
	})
}

func (s *Server) deleteMedia(c *gin.Context) {
	var stored, url string
	err := s.db.DB.QueryRow(`SELECT stored_name, url FROM media WHERE id = ?`, c.Param("id")).Scan(&stored, &url)
	if err != nil {
		if err == sql.ErrNoRows {
			response.NotFound(c, "媒体不存在")
			return
		}
		response.Internal(c)
		return
	}
	references := s.content.References(url)
	if len(references) > 0 && c.Query("force") != "true" {
		c.JSON(http.StatusConflict, response.Body{
			Code: response.CodeConflict, Message: "该文件仍被文章引用，请先移除引用或使用 force=true 强制删除",
			Data: gin.H{"referenced": true, "posts": references},
		})
		return
	}
	if err := os.Remove(filepath.Join(s.cfg.UploadsDir, stored)); err != nil && !os.IsNotExist(err) {
		s.log.Warn("remove media file", "error", err)
	}
	if _, err := s.db.DB.Exec(`DELETE FROM media WHERE id = ?`, c.Param("id")); err != nil {
		response.Internal(c)
		return
	}
	response.OK(c, gin.H{"deleted": true, "referenced": len(references) > 0})
}

func extensionForMime(mime string) string {
	switch mime {
	case "image/png":
		return ".png"
	case "image/gif":
		return ".gif"
	case "image/webp":
		return ".webp"
	case "image/svg+xml":
		return ".svg"
	case "audio/mpeg":
		return ".mp3"
	case "audio/ogg":
		return ".ogg"
	case "audio/wav":
		return ".wav"
	default:
		return ".bin"
	}
}
