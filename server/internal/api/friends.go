package api

import (
	"encoding/json"
	"math/rand"
	"strings"

	"github.com/gin-gonic/gin"

	"firefly/internal/response"
)

type friendInput struct {
	ID          string   `json:"id"`
	Name        string   `json:"name"`
	URL         string   `json:"url"`
	Avatar      string   `json:"avatar"`
	Description string   `json:"description"`
	Tags        []string `json:"tags"`
	Weight      int      `json:"weight"`
	Enabled     *bool    `json:"enabled"`
}

func (s *Server) listFriends(c *gin.Context) {
	rows, err := s.db.DB.Query(`SELECT id, name, url, avatar, description, tags, weight, enabled FROM friends`)
	if err != nil {
		s.log.Error("list friends", "error", err)
		response.Internal(c)
		return
	}
	defer rows.Close()
	items := make([]gin.H, 0)
	for rows.Next() {
		var id, name, url, avatar, description, tags string
		var weight, enabled int
		if err := rows.Scan(&id, &name, &url, &avatar, &description, &tags, &weight, &enabled); err != nil {
			response.Internal(c)
			return
		}
		tagList := make([]string, 0)
		_ = json.Unmarshal([]byte(tags), &tagList)
		if filter := c.Query("tag"); filter != "" && !containsFold(tagList, filter) {
			continue
		}
		if enabled == 0 && c.Query("includeDisabled") != "true" {
			continue
		}
		items = append(items, gin.H{
			"id": id, "name": name, "url": url, "avatar": avatar,
			"description": description, "tags": tagList, "weight": weight, "enabled": enabled == 1,
		})
	}
	sortFriends(items, c.Query("sort"))
	response.OK(c, items)
}

func (s *Server) createFriend(c *gin.Context) {
	var input friendInput
	if err := c.ShouldBindJSON(&input); err != nil || strings.TrimSpace(input.Name) == "" || strings.TrimSpace(input.URL) == "" {
		response.BadRequest(c, "name 与 url 不能为空")
		return
	}
	if input.ID == "" {
		input.ID = "friend-" + randomToken(5)
	}
	enabled := true
	if input.Enabled != nil {
		enabled = *input.Enabled
	}
	tags, _ := json.Marshal(nonNilStrings(input.Tags))
	if _, err := s.db.DB.Exec(
		`INSERT INTO friends (id, name, url, avatar, description, tags, weight, enabled) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		input.ID, input.Name, input.URL, input.Avatar, input.Description, string(tags), input.Weight, boolInt(enabled),
	); err != nil {
		response.Conflict(c, "友链 ID 已存在")
		return
	}
	response.Created(c, gin.H{"id": input.ID})
}

func (s *Server) updateFriend(c *gin.Context) {
	var input friendInput
	if err := c.ShouldBindJSON(&input); err != nil {
		response.BadRequest(c, "请求参数校验失败")
		return
	}
	enabled := true
	if input.Enabled != nil {
		enabled = *input.Enabled
	}
	tags, _ := json.Marshal(nonNilStrings(input.Tags))
	result, err := s.db.DB.Exec(
		`UPDATE friends SET name = ?, url = ?, avatar = ?, description = ?, tags = ?, weight = ?, enabled = ? WHERE id = ?`,
		input.Name, input.URL, input.Avatar, input.Description, string(tags), input.Weight, boolInt(enabled), c.Param("id"),
	)
	if err != nil {
		response.Internal(c)
		return
	}
	if affected, _ := result.RowsAffected(); affected == 0 {
		response.NotFound(c, "友链不存在")
		return
	}
	response.OK(c, gin.H{"updated": true})
}

func (s *Server) deleteFriend(c *gin.Context) {
	result, err := s.db.DB.Exec(`DELETE FROM friends WHERE id = ?`, c.Param("id"))
	if err != nil {
		response.Internal(c)
		return
	}
	if affected, _ := result.RowsAffected(); affected == 0 {
		response.NotFound(c, "友链不存在")
		return
	}
	response.OK(c, gin.H{"deleted": true})
}

func containsFold(list []string, want string) bool {
	for _, item := range list {
		if strings.EqualFold(item, want) {
			return true
		}
	}
	return false
}

func nonNilStrings(values []string) []string {
	if values == nil {
		return []string{}
	}
	return values
}

// sortFriends 按 weight 降序，sort=random 时随机打乱。
func sortFriends(items []gin.H, mode string) {
	if mode == "random" {
		for i := len(items) - 1; i > 0; i-- {
			j := rand.Intn(i + 1)
			items[i], items[j] = items[j], items[i]
		}
		return
	}
	for i := 1; i < len(items); i++ {
		for j := i; j > 0; j-- {
			left, _ := items[j-1]["weight"].(int)
			right, _ := items[j]["weight"].(int)
			if left >= right {
				break
			}
			items[j-1], items[j] = items[j], items[j-1]
		}
	}
}
