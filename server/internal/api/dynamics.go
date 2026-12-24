package api

import (
	"database/sql"
	"encoding/json"
	"html"
	"regexp"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"firefly/internal/response"
)

type dynamicImage struct {
	Alt string `json:"alt"`
	Src string `json:"src"`
}

type dynamicInput struct {
	HTML       string         `json:"html"`
	Images     []dynamicImage `json:"images"`
	SearchText string         `json:"searchText"`
	Pinned     bool           `json:"pinned"`
}

var tagPattern = regexp.MustCompile(`<[^>]+>`)

func (s *Server) listDynamics(c *gin.Context) {
	page, size := pagination(c)
	where := ""
	args := []any{}
	if value := c.Query("pinned"); value != "" {
		where = " WHERE pinned = ?"
		if value == "true" || value == "1" {
			args = append(args, 1)
		} else {
			args = append(args, 0)
		}
	}
	var total int64
	if err := s.db.DB.QueryRow(`SELECT COUNT(1) FROM dynamics`+where, args...).Scan(&total); err != nil {
		response.Internal(c)
		return
	}
	rows, err := s.db.DB.Query(
		`SELECT id, html, images, search_text, pinned, created_at FROM dynamics`+where+
			` ORDER BY pinned DESC, created_at DESC LIMIT ? OFFSET ?`,
		append(args, size, (page-1)*size)...,
	)
	if err != nil {
		s.log.Error("list dynamics", "error", err)
		response.Internal(c)
		return
	}
	defer rows.Close()
	items := make([]gin.H, 0)
	for rows.Next() {
		item, err := scanDynamic(rows)
		if err != nil {
			response.Internal(c)
			return
		}
		items = append(items, item)
	}
	response.OK(c, response.Page{Items: items, Total: total, Page: page, PageSize: size})
}

func scanDynamic(rows *sql.Rows) (gin.H, error) {
	var id, body, images, searchText, createdAt string
	var pinned int
	if err := rows.Scan(&id, &body, &images, &searchText, &pinned, &createdAt); err != nil {
		return nil, err
	}
	list := make([]dynamicImage, 0)
	_ = json.Unmarshal([]byte(images), &list)
	return gin.H{
		"id": id, "html": body, "images": list, "searchText": searchText,
		"pinned": pinned == 1, "createdAt": scanTime(createdAt),
	}, nil
}

func (s *Server) createDynamic(c *gin.Context) {
	var input dynamicInput
	if err := c.ShouldBindJSON(&input); err != nil || strings.TrimSpace(input.HTML) == "" {
		response.BadRequest(c, "html 不能为空")
		return
	}
	id := "dyn-" + randomToken(6)
	now := time.Now().UTC()
	if input.Images == nil {
		input.Images = []dynamicImage{}
	}
	images, _ := json.Marshal(input.Images)
	searchText := input.SearchText
	if searchText == "" {
		searchText = strings.TrimSpace(html.UnescapeString(tagPattern.ReplaceAllString(input.HTML, " ")))
	}
	if _, err := s.db.DB.Exec(
		`INSERT INTO dynamics (id, html, images, search_text, pinned, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
		id, input.HTML, string(images), searchText, boolInt(input.Pinned), now.Format(time.RFC3339), now.Format(time.RFC3339),
	); err != nil {
		s.log.Error("create dynamic", "error", err)
		response.Internal(c)
		return
	}
	response.Created(c, gin.H{"id": id})
}

func (s *Server) updateDynamic(c *gin.Context) {
	id := c.Param("id")
	var input dynamicInput
	if err := c.ShouldBindJSON(&input); err != nil {
		response.BadRequest(c, "请求参数校验失败")
		return
	}
	images, _ := json.Marshal(input.Images)
	result, err := s.db.DB.Exec(
		`UPDATE dynamics SET html = ?, images = ?, search_text = ?, pinned = ?, updated_at = ? WHERE id = ?`,
		input.HTML, string(images), input.SearchText, boolInt(input.Pinned),
		time.Now().UTC().Format(time.RFC3339), id,
	)
	if err != nil {
		response.Internal(c)
		return
	}
	affected, _ := result.RowsAffected()
	if affected == 0 {
		response.NotFound(c, "动态不存在")
		return
	}
	response.OK(c, gin.H{"updated": true, "id": id})
}

func (s *Server) deleteDynamic(c *gin.Context) {
	result, err := s.db.DB.Exec(`DELETE FROM dynamics WHERE id = ?`, c.Param("id"))
	if err != nil {
		response.Internal(c)
		return
	}
	affected, _ := result.RowsAffected()
	if affected == 0 {
		response.NotFound(c, "动态不存在")
		return
	}
	response.OK(c, gin.H{"deleted": true})
}

func boolInt(value bool) int {
	if value {
		return 1
	}
	return 0
}
