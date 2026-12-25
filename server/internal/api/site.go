package api

import (
	"database/sql"

	"github.com/gin-gonic/gin"

	"firefly/internal/response"
)

func (s *Server) dashboard(c *gin.Context) {
	published, _, _, _ := s.content.Stats()
	totalPosts := s.content.TotalCount()
	trash, _ := s.content.Trash()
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
	var lastSyncAt any
	var success int
	var finished sql.NullString
	if err := s.db.DB.QueryRow(
		`SELECT finished_at, CASE WHEN status = 'success' THEN 1 ELSE 0 END FROM sync_runs WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1`,
	).Scan(&finished, &success); err == nil && finished.Valid {
		lastSyncAt = scanTime(finished.String)
	}
	response.OK(c, gin.H{
		"postCount": totalPosts, "publishedCount": published, "draftCount": s.content.DraftCount(), "trashCount": len(trash),
		"dynamicCount": dynamicCount, "friendCount": friendCount,
		"albumCount": albumCount, "mediaCount": mediaCount,
		"lastSyncAt": lastSyncAt, "syncSuccess": success == 1,
	})
}
