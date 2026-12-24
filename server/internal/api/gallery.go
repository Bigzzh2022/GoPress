package api

import (
	"encoding/json"
	"strings"

	"github.com/gin-gonic/gin"

	"firefly/internal/response"
)

type albumInput struct {
	ID          string   `json:"id"`
	Name        string   `json:"name"`
	Description string   `json:"description"`
	Date        string   `json:"date"`
	Location    string   `json:"location"`
	Tags        []string `json:"tags"`
	Cover       string   `json:"cover"`
}

func (s *Server) listAlbums(c *gin.Context) {
	rows, err := s.db.DB.Query(`
		SELECT id, name, description, date, location, tags, cover,
		       (SELECT COUNT(1) FROM photos WHERE photos.album_id = albums.id)
		FROM albums ORDER BY date DESC, id ASC`)
	if err != nil {
		s.log.Error("list albums", "error", err)
		response.Internal(c)
		return
	}
	defer rows.Close()
	items := make([]gin.H, 0)
	for rows.Next() {
		var id, name, description, date, location, tags, cover string
		var count int
		if err := rows.Scan(&id, &name, &description, &date, &location, &tags, &cover, &count); err != nil {
			response.Internal(c)
			return
		}
		tagList := make([]string, 0)
		_ = json.Unmarshal([]byte(tags), &tagList)
		items = append(items, gin.H{
			"id": id, "name": name, "description": description, "date": date,
			"location": location, "tags": tagList, "cover": cover, "photoCount": count,
		})
	}
	response.OK(c, items)
}

func (s *Server) listPhotos(c *gin.Context) {
	rows, err := s.db.DB.Query(
		`SELECT src, alt, width, height FROM photos WHERE album_id = ? ORDER BY id ASC`, c.Param("id"))
	if err != nil {
		response.Internal(c)
		return
	}
	defer rows.Close()
	items := make([]gin.H, 0)
	for rows.Next() {
		var src, alt string
		var width, height int
		if err := rows.Scan(&src, &alt, &width, &height); err != nil {
			response.Internal(c)
			return
		}
		items = append(items, gin.H{"src": src, "alt": alt, "width": width, "height": height})
	}
	response.OK(c, items)
}

func (s *Server) createAlbum(c *gin.Context) {
	var input albumInput
	if err := c.ShouldBindJSON(&input); err != nil || strings.TrimSpace(input.Name) == "" {
		response.BadRequest(c, "name 不能为空")
		return
	}
	if input.ID == "" {
		input.ID = strings.ToLower(strings.ReplaceAll(input.Name, " ", "-"))
	}
	tags, _ := json.Marshal(nonNilStrings(input.Tags))
	if _, err := s.db.DB.Exec(
		`INSERT INTO albums (id, name, description, date, location, tags, cover) VALUES (?, ?, ?, ?, ?, ?, ?)`,
		input.ID, input.Name, input.Description, input.Date, input.Location, string(tags), input.Cover,
	); err != nil {
		response.Conflict(c, "相册 ID 已存在")
		return
	}
	response.Created(c, gin.H{"id": input.ID})
}

func (s *Server) updateAlbum(c *gin.Context) {
	var input albumInput
	if err := c.ShouldBindJSON(&input); err != nil {
		response.BadRequest(c, "请求参数校验失败")
		return
	}
	tags, _ := json.Marshal(nonNilStrings(input.Tags))
	result, err := s.db.DB.Exec(
		`UPDATE albums SET name = ?, description = ?, date = ?, location = ?, tags = ?, cover = ? WHERE id = ?`,
		input.Name, input.Description, input.Date, input.Location, string(tags), input.Cover, c.Param("id"),
	)
	if err != nil {
		response.Internal(c)
		return
	}
	if affected, _ := result.RowsAffected(); affected == 0 {
		response.NotFound(c, "相册不存在")
		return
	}
	response.OK(c, gin.H{"updated": true})
}

func (s *Server) deleteAlbum(c *gin.Context) {
	result, err := s.db.DB.Exec(`DELETE FROM albums WHERE id = ?`, c.Param("id"))
	if err != nil {
		response.Internal(c)
		return
	}
	if affected, _ := result.RowsAffected(); affected == 0 {
		response.NotFound(c, "相册不存在")
		return
	}
	response.OK(c, gin.H{"deleted": true})
}
