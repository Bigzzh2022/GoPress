package api

import (
	"database/sql"
	"fmt"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"

	"firefly/internal/response"
)

func (s *Server) siteStatus(c *gin.Context) {
	var finishedAt, status string
	var success int
	err := s.db.DB.QueryRow(
		`SELECT finished_at, status, success FROM builds WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1`,
	).Scan(&finishedAt, &status, &success)
	var lastBuildAt any
	if err == nil {
		lastBuildAt = scanTime(finishedAt)
	}
	published, _, _, _ := s.content.Stats()
	response.OK(c, gin.H{
		"building":         s.builds.IsBuilding(),
		"lastBuildAt":      lastBuildAt,
		"lastBuildSuccess": err == nil && success == 1,
		"postCount":        published,
		"draftCount":       s.content.DraftCount(),
	})
}

func (s *Server) startBuild(c *gin.Context) {
	id, ok := s.builds.Start()
	if !ok {
		response.Error(c, http.StatusServiceUnavailable, response.CodeBuilding, "已有构建任务正在进行")
		return
	}
	response.Accepted(c, gin.H{"buildId": id, "status": "started"})
}

func (s *Server) buildLogs(c *gin.Context) {
	id := c.Param("buildId")
	history, channel, ok := s.builds.Subscribe(id)
	if !ok {
		response.NotFound(c, "构建任务不存在或已完成")
		return
	}
	c.Header("Content-Type", "text/event-stream")
	c.Header("Cache-Control", "no-cache")
	c.Header("Connection", "keep-alive")
	c.Header("X-Accel-Buffering", "no")
	c.Status(http.StatusOK)
	for _, line := range history {
		fmt.Fprintf(c.Writer, "data: %s\n\n", line)
	}
	c.Writer.Flush()

	for {
		select {
		case line, open := <-channel:
			if !open {
				fmt.Fprint(c.Writer, "event: done\ndata: {\"status\":\"finished\"}\n\n")
				c.Writer.Flush()
				return
			}
			fmt.Fprintf(c.Writer, "data: %s\n\n", line)
			c.Writer.Flush()
		case <-c.Request.Context().Done():
			return
		case <-time.After(30 * time.Second):
			// 心跳避免反向代理断开长连接。
			fmt.Fprint(c.Writer, ": ping\n\n")
			c.Writer.Flush()
		}
	}
}

func (s *Server) dashboard(c *gin.Context) {
	published, _, _, _ := s.content.Stats()
	var dynamicCount, friendCount, albumCount, mediaCount int64
	counts := []struct {
		target *int64
		query  string
	}{
		{&dynamicCount, `SELECT COUNT(1) FROM dynamics`},
		{&friendCount, `SELECT COUNT(1) FROM friends`},
		{&albumCount, `SELECT COUNT(1) FROM albums`},
		{&mediaCount, `SELECT COUNT(1) FROM media`},
	}
	for _, item := range counts {
		if err := s.db.DB.QueryRow(item.query).Scan(item.target); err != nil {
			response.Internal(c)
			return
		}
	}
	var lastBuildAt any
	var success int
	var finished sql.NullString
	if err := s.db.DB.QueryRow(
		`SELECT finished_at, success FROM builds WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1`,
	).Scan(&finished, &success); err == nil && finished.Valid {
		lastBuildAt = scanTime(finished.String)
	}
	response.OK(c, gin.H{
		"postCount": published, "draftCount": s.content.DraftCount(),
		"dynamicCount": dynamicCount, "friendCount": friendCount,
		"albumCount": albumCount, "mediaCount": mediaCount,
		"lastBuildAt": lastBuildAt, "buildSuccess": success == 1,
	})
}
