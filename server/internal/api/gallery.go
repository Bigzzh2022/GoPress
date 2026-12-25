package api

import (
	"crypto/subtle"
	"database/sql"
	"encoding/json"
	"errors"
	"net/url"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/gin-gonic/gin"

	"firefly/internal/response"
)

type albumInput struct {
	ID           string   `json:"id"`
	Name         string   `json:"name"`
	Description  string   `json:"description"`
	Date         string   `json:"date"`
	Location     string   `json:"location"`
	Tags         []string `json:"tags"`
	Cover        string   `json:"cover"`
	Password     *string  `json:"password"`
	PasswordHint *string  `json:"passwordHint"`
}

type photoInput struct {
	Src    string `json:"src"`
	Alt    string `json:"alt"`
	Width  int    `json:"width"`
	Height int    `json:"height"`
}

type photosPayload struct {
	Photos *[]photoInput `json:"photos"`
	Urls   string        `json:"urls"`
}

func validAlbumFields(name, date, cover, location string) string {
	if strings.TrimSpace(name) == "" || len([]rune(name)) > 120 {
		return "相册名称不能为空且不超过 120 字"
	}
	if len([]rune(location)) > 200 {
		return "相册地点不能超过 200 字"
	}
	if date != "" {
		if _, err := time.Parse("2006-01-02", date); err != nil {
			return "相册日期格式应为 YYYY-MM-DD"
		}
	}
	if !validImageURL(cover, true) {
		return "封面图地址格式不正确"
	}
	return ""
}

func validAlbumID(id string) bool {
	trimmed := strings.TrimSpace(id)
	return trimmed != "" && len([]rune(trimmed)) <= 100 && !strings.ContainsAny(trimmed, `/\?#`) && !strings.Contains(trimmed, "..")
}

func basenameLower(raw string) string {
	if parsed, err := url.Parse(raw); err == nil && parsed.Path != "" {
		raw = parsed.Path
	}
	return strings.ToLower(filepath.Base(raw))
}

// pickAlbumCover 封面优先级：手动 cover > 文件名 cover.* > 按文件名排序的第一张。
func pickAlbumCover(manual string, photos []string) string {
	if strings.TrimSpace(manual) != "" {
		return manual
	}
	if len(photos) == 0 {
		return ""
	}
	sorted := append([]string(nil), photos...)
	sort.Strings(sorted)
	for _, src := range sorted {
		if strings.HasPrefix(basenameLower(src), "cover.") {
			return src
		}
	}
	return sorted[0]
}

func (s *Server) albumPhotosSrc(albumID string) ([]string, error) {
	rows, err := s.db.DB.Query(`SELECT src FROM photos WHERE album_id = ? ORDER BY id ASC`, albumID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	sources := []string{}
	for rows.Next() {
		var src string
		if err := rows.Scan(&src); err != nil {
			return nil, err
		}
		sources = append(sources, src)
	}
	return sources, nil
}

func (s *Server) listAlbums(c *gin.Context) {
	s.listAlbumsInternal(c, false)
}

func (s *Server) adminListAlbums(c *gin.Context) {
	s.listAlbumsInternal(c, true)
}

func (s *Server) listAlbumsInternal(c *gin.Context, admin bool) {
	if !admin && !s.featureEnabled("gallery") {
		response.NotFound(c, "相册页面已在站点设置中关闭")
		return
	}
	rows, err := s.db.DB.Query(`
		SELECT id, name, description, date, location, tags, cover, password, password_hint,
		       (SELECT COUNT(1) FROM photos WHERE photos.album_id = albums.id)
		FROM albums ORDER BY date DESC, id ASC`)
	if err != nil {
		s.log.Error("list albums", "error", err)
		response.Internal(c)
		return
	}
	defer rows.Close()
	type rawAlbum struct {
		id, name, description, date, location, tags, cover, password, hint string
		count                                                              int
	}
	rawList := []rawAlbum{}
	for rows.Next() {
		var a rawAlbum
		if err := rows.Scan(&a.id, &a.name, &a.description, &a.date, &a.location, &a.tags, &a.cover, &a.password, &a.hint, &a.count); err != nil {
			response.Internal(c)
			return
		}
		rawList = append(rawList, a)
	}
	rows.Close()

	items := make([]gin.H, 0, len(rawList))
	for _, a := range rawList {
		tagList := make([]string, 0)
		_ = json.Unmarshal([]byte(a.tags), &tagList)
		photos, _ := s.albumPhotosSrc(a.id)
		items = append(items, gin.H{
			"id": a.id, "name": a.name, "description": a.description, "date": a.date,
			"location": a.location, "tags": tagList, "cover": pickAlbumCover(a.cover, photos), "photoCount": a.count,
			"passwordProtected": a.password != "", "passwordHint": a.hint,
		})
	}
	response.OK(c, items)
}

func (s *Server) findAlbumPassword(albumID string) (string, string, error) {
	var password, hint string
	err := s.db.DB.QueryRow(`SELECT password, password_hint FROM albums WHERE id = ?`, albumID).Scan(&password, &hint)
	return password, hint, err
}

func (s *Server) listPhotos(c *gin.Context) {
	if !s.featureEnabled("gallery") {
		response.NotFound(c, "相册页面已在站点设置中关闭")
		return
	}
	albumID := c.Param("id")
	password, hint, err := s.findAlbumPassword(albumID)
	if errors.Is(err, sql.ErrNoRows) {
		response.NotFound(c, "相册不存在")
		return
	}
	if err != nil {
		response.Internal(c)
		return
	}
	provided := c.Query("password")
	if provided == "" {
		provided = c.GetHeader("X-Album-Password")
	}
	if password != "" && subtle.ConstantTimeCompare([]byte(password), []byte(provided)) != 1 {
		// 加密相册在密码通过前不返回任何照片地址。
		c.JSON(401, gin.H{"code": 10001, "message": map[bool]string{true: "相册密码不正确", false: "该相册已加密，请输入密码"}[provided != ""], "data": gin.H{"passwordProtected": true, "passwordHint": hint}})
		return
	}
	photos, err := s.queryPhotos(albumID)
	if err != nil {
		response.Internal(c)
		return
	}
	response.OK(c, photos)
}

func (s *Server) adminGetPhotos(c *gin.Context) {
	albumID := c.Param("id")
	if _, _, err := s.findAlbumPassword(albumID); errors.Is(err, sql.ErrNoRows) {
		response.NotFound(c, "相册不存在")
		return
	}
	photos, err := s.queryPhotos(albumID)
	if err != nil {
		response.Internal(c)
		return
	}
	response.OK(c, photos)
}

func (s *Server) queryPhotos(albumID string) ([]gin.H, error) {
	rows, err := s.db.DB.Query(
		`SELECT id, src, alt, width, height FROM photos WHERE album_id = ? ORDER BY id ASC`, albumID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	items := make([]gin.H, 0)
	for rows.Next() {
		var id, width, height int
		var src, alt string
		if err := rows.Scan(&id, &src, &alt, &width, &height); err != nil {
			return nil, err
		}
		items = append(items, gin.H{"id": id, "src": src, "alt": alt, "width": width, "height": height})
	}
	return items, nil
}

func (s *Server) createAlbum(c *gin.Context) {
	var input albumInput
	if err := c.ShouldBindJSON(&input); err != nil {
		response.BadRequest(c, "请求参数校验失败")
		return
	}
	input.Name = strings.TrimSpace(input.Name)
	input.Date = strings.TrimSpace(input.Date)
	input.Cover = strings.TrimSpace(input.Cover)
	if message := validAlbumFields(input.Name, input.Date, input.Cover, input.Location); message != "" {
		response.BadRequest(c, message)
		return
	}
	if input.ID == "" {
		input.ID = strings.ToLower(strings.ReplaceAll(input.Name, " ", "-"))
	}
	if !validAlbumID(input.ID) {
		response.BadRequest(c, "相册 ID 不能包含 / \\ ? # 等路径保留字符，且不超过 100 字")
		return
	}
	tags, _ := json.Marshal(nonNilStrings(input.Tags))
	password, hint := "", ""
	if input.Password != nil {
		password = strings.TrimSpace(*input.Password)
	}
	if input.PasswordHint != nil {
		hint = strings.TrimSpace(*input.PasswordHint)
	}
	if len([]rune(password)) > 200 || len([]rune(hint)) > 200 {
		response.BadRequest(c, "相册密码或提示不能超过 200 字")
		return
	}
	if _, err := s.db.DB.Exec(
		`INSERT INTO albums (id, name, description, date, location, tags, cover, password, password_hint) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		input.ID, input.Name, input.Description, input.Date, input.Location, string(tags), input.Cover, password, hint,
	); err != nil {
		response.Conflict(c, "相册 ID 已存在")
		return
	}
	response.Created(c, gin.H{"id": input.ID})
}

func (s *Server) updateAlbum(c *gin.Context) {
	id := c.Param("id")
	var existingName, existingDesc, existingDate, existingLoc, existingTags, existingCover, existingPass, existingHint string
	err := s.db.DB.QueryRow(
		`SELECT name, description, date, location, tags, cover, password, password_hint FROM albums WHERE id = ?`, id).
		Scan(&existingName, &existingDesc, &existingDate, &existingLoc, &existingTags, &existingCover, &existingPass, &existingHint)
	if errors.Is(err, sql.ErrNoRows) {
		response.NotFound(c, "相册不存在")
		return
	}
	if err != nil {
		response.Internal(c)
		return
	}
	rawBytes, readErr := c.GetRawData()
	if readErr != nil {
		response.BadRequest(c, "请求参数校验失败")
		return
	}
	var input albumInput
	rawMap := map[string]any{}
	if json.Unmarshal(rawBytes, &input) != nil || json.Unmarshal(rawBytes, &rawMap) != nil {
		response.BadRequest(c, "请求参数校验失败")
		return
	}
	// 支持部分字段更新：未传字段保留原值。
	if _, ok := rawMap["name"]; !ok {
		input.Name = existingName
	}
	if _, ok := rawMap["description"]; !ok {
		input.Description = existingDesc
	}
	if _, ok := rawMap["date"]; !ok {
		input.Date = existingDate
	}
	if _, ok := rawMap["location"]; !ok {
		input.Location = existingLoc
	}
	if _, ok := rawMap["cover"]; !ok {
		input.Cover = existingCover
	}
	tagStrings := existingTags
	if input.Tags != nil {
		encoded, _ := json.Marshal(nonNilStrings(input.Tags))
		tagStrings = string(encoded)
	}
	input.Name = strings.TrimSpace(input.Name)
	input.Date = strings.TrimSpace(input.Date)
	input.Cover = strings.TrimSpace(input.Cover)
	if message := validAlbumFields(input.Name, input.Date, input.Cover, input.Location); message != "" {
		response.BadRequest(c, message)
		return
	}
	password, hint := existingPass, existingHint
	if input.Password != nil {
		password = strings.TrimSpace(*input.Password)
	}
	if input.PasswordHint != nil {
		hint = strings.TrimSpace(*input.PasswordHint)
	}
	if len([]rune(password)) > 200 || len([]rune(hint)) > 200 {
		response.BadRequest(c, "相册密码或提示不能超过 200 字")
		return
	}
	if _, err := s.db.DB.Exec(
		`UPDATE albums SET name = ?, description = ?, date = ?, location = ?, tags = ?, cover = ?, password = ?, password_hint = ? WHERE id = ?`,
		input.Name, input.Description, input.Date, input.Location, tagStrings, input.Cover, password, hint, id,
	); err != nil {
		response.Internal(c)
		return
	}
	response.OK(c, gin.H{"updated": true})
}

func (s *Server) deleteAlbum(c *gin.Context) {
	id := c.Param("id")
	tx, err := s.db.DB.Begin()
	if err != nil {
		response.Internal(c)
		return
	}
	if _, err := tx.Exec(`DELETE FROM photos WHERE album_id = ?`, id); err != nil {
		tx.Rollback()
		response.Internal(c)
		return
	}
	result, err := tx.Exec(`DELETE FROM albums WHERE id = ?`, id)
	if err != nil {
		tx.Rollback()
		response.Internal(c)
		return
	}
	if affected, _ := result.RowsAffected(); affected == 0 {
		tx.Rollback()
		response.NotFound(c, "相册不存在")
		return
	}
	if err := tx.Commit(); err != nil {
		response.Internal(c)
		return
	}
	response.OK(c, gin.H{"deleted": true})
}

func (s *Server) decodePhotosInput(c *gin.Context) ([]photoInput, string) {
	var body photosPayload
	if err := c.ShouldBindJSON(&body); err != nil {
		return nil, "请求参数必须是 JSON 对象"
	}
	result := []photoInput{}
	if body.Photos != nil {
		result = append(result, *body.Photos...)
	}
	if strings.TrimSpace(body.Urls) != "" {
		for _, line := range strings.Split(strings.ReplaceAll(body.Urls, "\r\n", "\n"), "\n") {
			line = strings.TrimSpace(line)
			if line == "" || strings.HasPrefix(line, "#") {
				continue
			}
			result = append(result, photoInput{Src: line})
		}
	}
	// 去重并保持顺序；urls.txt 语义：# 开头为注释。
	cleaned := make([]photoInput, 0, len(result))
	seen := map[string]bool{}
	for _, item := range result {
		src := strings.TrimSpace(item.Src)
		if src == "" || strings.HasPrefix(src, "#") {
			continue
		}
		if !validImageURL(src, false) {
			return nil, "存在无效的照片地址：" + src
		}
		if seen[src] {
			continue
		}
		seen[src] = true
		cleaned = append(cleaned, photoInput{Src: src, Alt: item.Alt, Width: item.Width, Height: item.Height})
	}
	return cleaned, ""
}

func (s *Server) addPhotos(c *gin.Context) {
	albumID := c.Param("id")
	if _, _, err := s.findAlbumPassword(albumID); errors.Is(err, sql.ErrNoRows) {
		response.NotFound(c, "相册不存在")
		return
	}
	photos, message := s.decodePhotosInput(c)
	if message != "" {
		response.BadRequest(c, message)
		return
	}
	tx, err := s.db.DB.Begin()
	if err != nil {
		response.Internal(c)
		return
	}
	for _, p := range photos {
		if _, err := tx.Exec(`INSERT INTO photos (album_id, src, alt, width, height) VALUES (?, ?, ?, ?, ?)`, albumID, p.Src, p.Alt, p.Width, p.Height); err != nil {
			tx.Rollback()
			response.Internal(c)
			return
		}
	}
	if err := tx.Commit(); err != nil {
		response.Internal(c)
		return
	}
	items, _ := s.queryPhotos(albumID)
	response.OK(c, gin.H{"added": len(photos), "photos": items})
}

func (s *Server) replacePhotos(c *gin.Context) {
	albumID := c.Param("id")
	if _, _, err := s.findAlbumPassword(albumID); errors.Is(err, sql.ErrNoRows) {
		response.NotFound(c, "相册不存在")
		return
	}
	photos, message := s.decodePhotosInput(c)
	if message != "" {
		response.BadRequest(c, message)
		return
	}
	tx, err := s.db.DB.Begin()
	if err != nil {
		response.Internal(c)
		return
	}
	if _, err := tx.Exec(`DELETE FROM photos WHERE album_id = ?`, albumID); err != nil {
		tx.Rollback()
		response.Internal(c)
		return
	}
	for _, p := range photos {
		if _, err := tx.Exec(`INSERT INTO photos (album_id, src, alt, width, height) VALUES (?, ?, ?, ?, ?)`, albumID, p.Src, p.Alt, p.Width, p.Height); err != nil {
			tx.Rollback()
			response.Internal(c)
			return
		}
	}
	if err := tx.Commit(); err != nil {
		response.Internal(c)
		return
	}
	items, _ := s.queryPhotos(albumID)
	response.OK(c, gin.H{"updated": true, "count": len(photos), "photos": items})
}

func (s *Server) deletePhoto(c *gin.Context) {
	photoID := c.Param("photoId")
	result, err := s.db.DB.Exec(`DELETE FROM photos WHERE id = ?`, photoID)
	if err != nil {
		response.Internal(c)
		return
	}
	if affected, _ := result.RowsAffected(); affected == 0 {
		response.NotFound(c, "照片不存在")
		return
	}
	response.OK(c, gin.H{"deleted": true})
}
