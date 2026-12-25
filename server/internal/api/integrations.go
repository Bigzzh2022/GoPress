package api

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"

	"firefly/internal/response"
)

type integrationCacheEntry struct {
	payload   gin.H
	expiresAt time.Time
}

type integrationCache struct {
	mu      sync.Mutex
	entries map[string]integrationCacheEntry
	client  *http.Client
}

func newIntegrationCache() *integrationCache {
	return &integrationCache{
		entries: map[string]integrationCacheEntry{},
		client:  &http.Client{Timeout: 12 * time.Second},
	}
}

func (c *integrationCache) get(key string) (gin.H, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	entry, ok := c.entries[key]
	if !ok {
		return nil, false
	}
	return entry.payload, time.Now().Before(entry.expiresAt)
}

func (c *integrationCache) getStale(key string) (gin.H, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	entry, ok := c.entries[key]
	return entry.payload, ok
}

func (c *integrationCache) put(key string, payload gin.H, ttl time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.entries[key] = integrationCacheEntry{payload: payload, expiresAt: time.Now().Add(ttl)}
}

// fetchJSON 发起带 UA 的外部请求并解析 JSON，限制响应体最大 12MB。
func (c *integrationCache) fetchJSON(ctx context.Context, method, endpoint string, body []byte, headers map[string]string, target any) error {
	var reader io.Reader
	if body != nil {
		reader = bytes.NewReader(body)
	}
	req, err := http.NewRequestWithContext(ctx, method, endpoint, reader)
	if err != nil {
		return err
	}
	req.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 GoPress-Firefly/1.0")
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	for key, value := range headers {
		if strings.TrimSpace(value) != "" {
			req.Header.Set(key, value)
		}
	}
	resp, err := c.client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 12<<20))
	if err != nil {
		return err
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		snippet := strings.TrimSpace(string(raw))
		if len(snippet) > 200 {
			snippet = snippet[:200]
		}
		return fmt.Errorf("上游返回 HTTP %d（%s）", resp.StatusCode, snippet)
	}
	if target == nil {
		return nil
	}
	if err := json.Unmarshal(raw, target); err != nil {
		return fmt.Errorf("上游响应不是有效 JSON: %w", err)
	}
	return nil
}

func normalizeBaseURL(raw, fallback string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		trimmed = fallback
	}
	return strings.TrimRight(trimmed, "/")
}

func ensureTrailingSlash(raw, fallback string) string {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		trimmed = fallback
	}
	if !strings.HasSuffix(trimmed, "/") {
		trimmed += "/"
	}
	return trimmed
}

func yearFromDate(date string) string {
	if len(date) >= 4 && date[:4] != "0000" {
		return date[:4]
	}
	return ""
}

func cacheTTLForMode(mode string) time.Duration {
	if mode == "dynamic" {
		return 60 * time.Second
	}
	return 24 * time.Hour
}

// serveIntegration 统一处理缓存、stale 回退与未配置提示。
func (s *Server) serveIntegration(c *gin.Context, key string, ttl time.Duration, fetch func(context.Context) (gin.H, error)) {
	if cached, fresh := s.integrations.get(key); fresh {
		out := cloneMap(cached)
		out["cached"] = true
		response.OK(c, out)
		return
	}
	ctx, cancel := context.WithTimeout(c.Request.Context(), 22*time.Second)
	defer cancel()
	payload, err := fetch(ctx)
	if err != nil {
		if stale, ok := s.integrations.getStale(key); ok {
			out := cloneMap(stale)
			out["cached"] = true
			out["stale"] = true
			out["warning"] = "实时获取失败，已展示上次缓存的数据：" + err.Error()
			response.OK(c, out)
			return
		}
		response.Error(c, http.StatusBadGateway, 10008, "从上游获取数据失败："+err.Error())
		return
	}
	s.integrations.put(key, payload, ttl)
	response.OK(c, payload)
}

func cloneMap(in gin.H) gin.H {
	out := make(gin.H, len(in))
	for k, v := range in {
		out[k] = v
	}
	return out
}

// ---------------- Bangumi ----------------

type bgmCollection struct {
	SubjectID   int     `json:"subject_id"`
	SubjectType int     `json:"subject_type"`
	Type        int     `json:"type"`
	Rate        float64 `json:"rate"`
	Comment     string  `json:"comment"`
	EpStatus    int     `json:"ep_status"`
	Tags        []struct {
		Name string `json:"name"`
	} `json:"tags"`
	Subject struct {
		ID            int               `json:"id"`
		Name          string            `json:"name"`
		NameCN        string            `json:"name_cn"`
		Type          int               `json:"type"`
		Score         float64           `json:"score"`
		NSFW          bool              `json:"nsfw"`
		Date          string            `json:"date"`
		Eps           int               `json:"eps"`
		TotalEpisodes int               `json:"total_episodes"`
		Images        map[string]string `json:"images"`
		Tags          []struct {
			Name string `json:"name"`
		} `json:"tags"`
	} `json:"subject"`
}

func bgmTypeKey(t int) string {
	switch t {
	case 1:
		return "book"
	case 2:
		return "anime"
	case 3:
		return "music"
	case 4:
		return "game"
	case 6:
		return "real"
	default:
		return "other"
	}
}

func bgmStatusKey(t int) (string, string) {
	switch t {
	case 1:
		return "wish", "想看"
	case 2:
		return "collect", "看过"
	case 3:
		return "doing", "在看"
	case 4:
		return "on_hold", "搁置"
	case 5:
		return "dropped", "抛弃"
	default:
		return "other", "其他"
	}
}

func (s *Server) integrationBangumi(c *gin.Context) {
	if !s.featureEnabled("bangumi") {
		response.NotFound(c, "番组计划页面已在站点设置中关闭")
		return
	}
	cfg, err := s.effectiveConfig("bangumi")
	if err != nil {
		response.Internal(c)
		return
	}
	userID := strings.TrimSpace(stringValue(cfg, "userId"))
	if userID == "" {
		response.OK(c, gin.H{"configured": false, "items": []any{}, "message": "尚未配置 Bangumi 用户 ID，请在站点设置 → 页面配置中填写。"})
		return
	}
	base := normalizeBaseURL(stringValue(cfg, "apiUrl"), "https://api.bangumi.one")
	subjectBase := ensureTrailingSlash(stringValue(cfg, "subjectBaseUrl"), "https://bangumi.one/subject/")
	cacheKey := fmt.Sprintf("bangumi:%s:%s:%s", base, userID, stringValue(cfg, "mode"))
	ttl := cacheTTLForMode(stringValue(cfg, "mode"))

	s.serveIntegration(c, cacheKey, ttl, func(ctx context.Context) (gin.H, error) {
		collections := []bgmCollection{}
		fetchFrom := func(apiBase string) error {
			batch := []bgmCollection{}
			for offset := 0; offset < 300; offset += 100 {
				endpoint := fmt.Sprintf("%s/v0/users/%s/collections?limit=100&offset=%d", apiBase, url.PathEscape(userID), offset)
				var page struct {
					Total int             `json:"total"`
					Data  []bgmCollection `json:"data"`
				}
				if err := s.integrations.fetchJSON(ctx, http.MethodGet, endpoint, nil, map[string]string{"User-Agent": "GoPress-Firefly/1.0 (https://github.com/Bigzzh2022/GoPress)"}, &page); err != nil {
					if offset == 0 {
						return err
					}
					break
				}
				batch = append(batch, page.Data...)
				if len(page.Data) < 100 || offset+100 >= page.Total || len(batch) >= 300 {
					break
				}
			}
			collections = batch
			return nil
		}
		fetchErr := fetchFrom(base)
		if fetchErr != nil && base != "https://api.bgm.tv" {
			fetchErr = fetchFrom("https://api.bgm.tv")
		}
		if fetchErr != nil {
			return nil, fetchErr
		}
		items := make([]gin.H, 0, len(collections))
		for _, col := range collections {
			sid := col.Subject.ID
			if sid == 0 {
				sid = col.SubjectID
			}
			st := col.Subject.Type
			if st == 0 {
				st = col.SubjectType
			}
			title := strings.TrimSpace(col.Subject.NameCN)
			subtitle := strings.TrimSpace(col.Subject.Name)
			if title == "" {
				title = subtitle
			}
			if title == subtitle {
				subtitle = ""
			}
			cover := col.Subject.Images["medium"]
			if cover == "" {
				cover = col.Subject.Images["large"]
			}
			statusKey, statusLabel := bgmStatusKey(col.Type)
			tagNames := []string{}
			for _, t := range col.Subject.Tags {
				tagNames = append(tagNames, t.Name)
				if len(tagNames) >= 12 {
					break
				}
			}
			nsfw := col.Subject.NSFW || containsNSFWTag(tagNames)
			totalEps := col.Subject.TotalEpisodes
			if totalEps == 0 {
				totalEps = col.Subject.Eps
			}
			progress := ""
			if totalEps > 0 {
				progress = fmt.Sprintf("%d / %d 话", col.EpStatus, totalEps)
			}
			items = append(items, gin.H{
				"id": sid, "kind": bgmTypeKey(st), "title": title, "subtitle": subtitle, "cover": cover,
				"url": fmt.Sprintf("%s%d", subjectBase, sid), "year": yearFromDate(col.Subject.Date),
				"score": round2(col.Subject.Score), "userScore": col.Rate,
				"statusKey": statusKey, "status": statusLabel, "progress": progress,
				"tags": tagNames, "note": col.Comment, "nsfw": nsfw,
			})
		}
		return gin.H{"configured": true, "items": items, "fetchedAt": time.Now().UTC().Format(time.RFC3339)}, nil
	})
}

func containsNSFWTag(tags []string) bool {
	for _, t := range tags {
		lower := strings.ToLower(strings.TrimSpace(t))
		if lower == "r18" || strings.Contains(lower, "成人") || lower == "nsfw" {
			return true
		}
	}
	return false
}

func round2(v float64) float64 {
	return float64(int(v*100+0.5)) / 100
}

// ---------------- VNDB ----------------

type vndbLabelMeta struct {
	ID    int    `json:"id"`
	Label string `json:"label"`
	Count int    `json:"count"`
}

type vndbUlistEntry struct {
	ID       string  `json:"id"`
	Vote     *int    `json:"vote"`
	Started  *string `json:"started"`
	Finished *string `json:"finished"`
	Notes    *string `json:"notes"`
	Labels   []struct {
		ID    int    `json:"id"`
		Label string `json:"label"`
	} `json:"labels"`
	VN struct {
		Title         string  `json:"title"`
		Alttitle      string  `json:"alttitle"`
		Released      string  `json:"released"`
		Length        int     `json:"length"`
		LengthMinutes int     `json:"length_minutes"`
		Rating        float64 `json:"rating"`
		Votecount     int     `json:"votecount"`
		Image         *struct {
			URL      string `json:"url"`
			Sexual   int    `json:"sexual"`
			Violence int    `json:"violence"`
		} `json:"image"`
	} `json:"vn"`
}

func vndbLengthLabel(length, minutes int) string {
	names := map[int]string{1: "极短", 2: "较短", 3: "中等", 4: "较长", 5: "很长"}
	parts := []string{}
	if name := names[length]; name != "" {
		parts = append(parts, name)
	}
	if minutes > 0 {
		parts = append(parts, fmt.Sprintf("约 %.1f 小时", float64(minutes)/60))
	}
	return strings.Join(parts, " · ")
}

func (s *Server) integrationVNDB(c *gin.Context) {
	if !s.featureEnabled("vndb") {
		response.NotFound(c, "VNDB 页面已在站点设置中关闭")
		return
	}
	cfg, err := s.effectiveConfig("vndb")
	if err != nil {
		response.Internal(c)
		return
	}
	userID := strings.TrimSpace(stringValue(cfg, "userId"))
	if userID == "" {
		response.OK(c, gin.H{"configured": false, "items": []any{}, "statuses": []any{}, "message": "尚未配置 VNDB 用户 ID（形如 u2），请在站点设置 → 页面配置中填写。"})
		return
	}
	if !strings.HasPrefix(userID, "u") {
		allDigits := true
		for _, r := range userID {
			if r < '0' || r > '9' {
				allDigits = false
				break
			}
		}
		if allDigits {
			userID = "u" + userID
		}
	}
	apiURL := normalizeBaseURL(stringValue(cfg, "apiUrl"), "https://api.vndb.org/kana")
	vnBase := ensureTrailingSlash(stringValue(cfg, "vnBaseUrl"), "https://vndb.org/")
	token := strings.TrimSpace(stringValue(cfg, "apiToken"))
	cacheKey := fmt.Sprintf("vndb:%s:%s:%t:%s", apiURL, userID, token != "", stringValue(cfg, "mode"))
	ttl := cacheTTLForMode(stringValue(cfg, "mode"))

	s.serveIntegration(c, cacheKey, ttl, func(ctx context.Context) (gin.H, error) {
		headers := map[string]string{}
		if token != "" {
			headers["Authorization"] = "Token " + token
		}
		// 1. 拉取用户的标签元信息（含条目数），决定状态标签页顺序。
		var labelResp struct {
			Labels []vndbLabelMeta `json:"labels"`
		}
		if err := s.integrations.fetchJSON(ctx, http.MethodGet, apiURL+"/ulist_labels?user="+url.QueryEscape(userID)+"&fields=count", nil, headers, &labelResp); err != nil {
			return nil, err
		}
		labelMetas := make([]vndbLabelMeta, 0, len(labelResp.Labels))
		// 预定义状态标签固定顺序：想玩(5) 在玩(1) 玩过(2) 搁置(3) 抛弃(4)，其余自定义标签排后。
		preferredIDs := []int{5, 1, 2, 3, 4}
		byID := map[int]vndbLabelMeta{}
		for _, l := range labelResp.Labels {
			byID[l.ID] = l
		}
		for _, id := range preferredIDs {
			if l, ok := byID[id]; ok && l.Count > 0 {
				labelMetas = append(labelMetas, l)
			}
		}
		for _, l := range labelResp.Labels {
			if l.ID < 10 || l.ID == 7 {
				continue
			}
			if l.Count > 0 {
				labelMetas = append(labelMetas, l)
			}
		}
		// 若标签接口未给出非零计数（例如部分私密配置），回退使用全部非特殊标签。
		if len(labelMetas) == 0 {
			for _, l := range labelResp.Labels {
				if l.ID != 7 && l.ID != 6 {
					labelMetas = append(labelMetas, l)
				}
			}
		}

		const fields = "id, vote, started, finished, notes, labels.id, labels.label, vn.title, vn.alttitle, vn.released, vn.image.url, vn.image.sexual, vn.image.violence, vn.rating, vn.votecount, vn.length, vn.length_minutes"
		type mergedEntry struct {
			entry vndbUlistEntry
			label string
		}
		merged := map[string]mergedEntry{}
		orderKeys := []string{}
		totalFetched := 0
		for _, meta := range labelMetas {
			for offset := 0; offset < 1000; offset += 100 {
				body, _ := json.Marshal(map[string]any{
					"user":    userID,
					"fields":  fields,
					"filters": []any{"label", "=", meta.ID},
					"sort":    "vote",
					"results": 100,
				})
				var page struct {
					More    bool             `json:"more"`
					Results []vndbUlistEntry `json:"results"`
				}
				if err := s.integrations.fetchJSON(ctx, http.MethodPost, apiURL+"/ulist", body, headers, &page); err != nil {
					return nil, err
				}
				for _, item := range page.Results {
					totalFetched++
					if _, exists := merged[item.ID]; !exists {
						merged[item.ID] = mergedEntry{entry: item, label: meta.Label}
						orderKeys = append(orderKeys, item.ID)
					}
				}
				if !page.More || len(page.Results) < 100 || totalFetched >= 3000 {
					break
				}
			}
		}

		statusesSet := map[string]int{}
		items := make([]gin.H, 0, len(orderKeys))
		for _, key := range orderKeys {
			m := merged[key]
			e := m.entry
			statusesSet[m.label]++
			cover := ""
			nsfw := false
			if e.VN.Image != nil {
				cover = e.VN.Image.URL
				nsfw = e.VN.Image.Sexual > 1 || e.VN.Image.Violence > 1
			}
			userScore := 0.0
			if e.Vote != nil {
				userScore = round2(float64(*e.Vote) / 10)
			}
			started, finished, note := "", "", ""
			if e.Started != nil {
				started = *e.Started
			}
			if e.Finished != nil {
				finished = *e.Finished
			}
			if e.Notes != nil {
				note = *e.Notes
			}
			labelTags := make([]string, 0, len(e.Labels))
			for _, l := range e.Labels {
				if l.ID != 7 {
					labelTags = append(labelTags, l.Label)
				}
			}
			items = append(items, gin.H{
				"id": e.ID, "title": e.VN.Title, "subtitle": e.VN.Alttitle, "cover": cover,
				"url": vnBase + e.ID, "year": yearFromDate(e.VN.Released),
				"score": round2(e.VN.Rating / 10), "userScore": userScore, "votes": e.VN.Votecount,
				"status": m.label, "tags": labelTags, "note": note,
				"lengthLabel": vndbLengthLabel(e.VN.Length, e.VN.LengthMinutes),
				"started":     started, "finished": finished, "nsfw": nsfw,
			})
		}
		// 用标签接口中声明的顺序输出标签页（想玩/在玩/玩过/搁置/抛弃 + 自定义），未分组放最后。
		orderedStatuses := make([]gin.H, 0, len(labelMetas)+1)
		for _, l := range labelMetas {
			if count, ok := statusesSet[l.Label]; ok {
				orderedStatuses = append(orderedStatuses, gin.H{"name": l.Label, "count": count})
			}
		}
		if count, ok := statusesSet["未分组"]; ok {
			orderedStatuses = append(orderedStatuses, gin.H{"name": "未分组", "count": count})
		}
		return gin.H{"configured": true, "items": items, "statuses": orderedStatuses, "fetchedAt": time.Now().UTC().Format(time.RFC3339)}, nil
	})
}

// ---------------- MyAnimeList ----------------

type malNode struct {
	ID          int    `json:"id"`
	Title       string `json:"title"`
	MainPicture *struct {
		Medium string `json:"medium"`
		Large  string `json:"large"`
	} `json:"main_picture"`
	AlternativeTitles *struct {
		En string `json:"en"`
		Ja string `json:"ja"`
	} `json:"alternative_titles"`
	StartDate   string `json:"start_date"`
	StartSeason *struct {
		Year   int    `json:"year"`
		Season string `json:"season"`
	} `json:"start_season"`
	NumEpisodes int     `json:"num_episodes"`
	NumChapters int     `json:"num_chapters"`
	NumVolumes  int     `json:"num_volumes"`
	Mean        float64 `json:"mean"`
	MediaType   string  `json:"media_type"`
	Genres      []struct {
		Name string `json:"name"`
	} `json:"genres"`
	ListStatus *struct {
		Status             string  `json:"status"`
		Score              float64 `json:"score"`
		NumEpisodesWatched int     `json:"num_episodes_watched"`
		NumChaptersRead    int     `json:"num_chapters_read"`
		NumVolumesRead     int     `json:"num_volumes_read"`
	} `json:"list_status"`
}

func malStatusLabel(kind, status string) (string, string) {
	if kind == "manga" {
		switch status {
		case "reading":
			return "reading", "在读"
		case "completed":
			return "completed", "已看完"
		case "on_hold":
			return "on_hold", "搁置"
		case "dropped":
			return "dropped", "抛弃"
		case "plan_to_read":
			return "plan_to_read", "想读"
		default:
			return "other", "其他"
		}
	}
	switch status {
	case "watching":
		return "watching", "在看"
	case "completed":
		return "completed", "已看完"
	case "on_hold":
		return "on_hold", "搁置"
	case "dropped":
		return "dropped", "抛弃"
	case "plan_to_watch":
		return "plan_to_watch", "想看"
	default:
		return "other", "其他"
	}
}

func (s *Server) integrationMAL(c *gin.Context) {
	if !s.featureEnabled("mal") {
		response.NotFound(c, "MyAnimeList 页面已在站点设置中关闭")
		return
	}
	cfg, err := s.effectiveConfig("mal")
	if err != nil {
		response.Internal(c)
		return
	}
	username := strings.TrimSpace(stringValue(cfg, "username"))
	clientID := strings.TrimSpace(stringValue(cfg, "clientId"))
	if username == "" || clientID == "" {
		response.OK(c, gin.H{"configured": false, "items": []any{}, "message": "请在站点设置 → 页面配置中填写 MyAnimeList 用户名与 Client ID（列表需为公开）。"})
		return
	}
	apiURL := normalizeBaseURL(stringValue(cfg, "apiUrl"), "https://api.myanimelist.net/v2")
	animeBase := ensureTrailingSlash(stringValue(cfg, "animeBaseUrl"), "https://myanimelist.net/anime/")
	mangaBase := ensureTrailingSlash(stringValue(cfg, "mangaBaseUrl"), "https://myanimelist.net/manga/")
	cacheKey := fmt.Sprintf("mal:%s:%s:%s", apiURL, username, clientID)
	headers := map[string]string{"X-MAL-CLIENT-ID": clientID}
	const fields = "list_status,num_episodes,num_chapters,num_volumes,mean,genres,start_season,start_date,main_picture,alternative_titles,media_type"

	s.serveIntegration(c, cacheKey, 24*time.Hour, func(ctx context.Context) (gin.H, error) {
		items := []gin.H{}
		for _, kind := range []string{"anime", "manga"} {
			listEndpoint := "animelist"
			baseLink := animeBase
			if kind == "manga" {
				listEndpoint = "mangalist"
				baseLink = mangaBase
			}
			next := fmt.Sprintf("%s/users/%s/%s?fields=%s&limit=100&nsfw=true", apiURL, url.PathEscape(username), listEndpoint, fields)
			for page := 0; page < 10 && next != ""; page++ {
				var resp struct {
					Data []struct {
						Node malNode `json:"node"`
					} `json:"data"`
					Paging struct {
						Next string `json:"next"`
					} `json:"paging"`
				}
				if err := s.integrations.fetchJSON(ctx, http.MethodGet, next, nil, headers, &resp); err != nil {
					return nil, fmt.Errorf("%s 列表获取失败: %w", kind, err)
				}
				for _, wrap := range resp.Data {
					n := wrap.Node
					st := n.ListStatus
					statusRaw := ""
					score, epWatched, chRead, volRead := 0.0, 0, 0, 0
					if st != nil {
						statusRaw, score, epWatched, chRead, volRead = st.Status, st.Score, st.NumEpisodesWatched, st.NumChaptersRead, st.NumVolumesRead
					}
					statusKey, statusLabel := malStatusLabel(kind, statusRaw)
					cover := ""
					if n.MainPicture != nil {
						cover = n.MainPicture.Large
						if cover == "" {
							cover = n.MainPicture.Medium
						}
					}
					subtitle := ""
					if n.AlternativeTitles != nil {
						subtitle = n.AlternativeTitles.En
						if subtitle == "" {
							subtitle = n.AlternativeTitles.Ja
						}
						if subtitle == n.Title {
							subtitle = n.AlternativeTitles.Ja
							if subtitle == n.Title {
								subtitle = ""
							}
						}
					}
					year := ""
					season := ""
					if n.StartSeason != nil && n.StartSeason.Year > 0 {
						year = strconv.Itoa(n.StartSeason.Year)
						season = n.StartSeason.Season
					} else {
						year = yearFromDate(n.StartDate)
					}
					genreNames := []string{}
					nsfw := false
					for _, g := range n.Genres {
						genreNames = append(genreNames, g.Name)
						if strings.EqualFold(g.Name, "Hentai") || strings.EqualFold(g.Name, "Erotica") {
							nsfw = true
						}
					}
					progress := ""
					if kind == "anime" {
						progress = fmt.Sprintf("%d / %d 集", epWatched, n.NumEpisodes)
					} else {
						progress = fmt.Sprintf("%d / %d 话", chRead, n.NumChapters)
						if volRead > 0 || n.NumVolumes > 0 {
							progress += fmt.Sprintf("（%d / %d 卷）", volRead, n.NumVolumes)
						}
					}
					items = append(items, gin.H{
						"id": n.ID, "kind": kind, "title": n.Title, "subtitle": subtitle, "cover": cover,
						"url": fmt.Sprintf("%s%d", baseLink, n.ID), "year": year, "season": season, "mediaType": n.MediaType,
						"progress": progress, "userScore": score, "score": round2(n.Mean),
						"statusKey": statusKey, "status": statusLabel, "tags": genreNames, "nsfw": nsfw,
					})
				}
				next = strings.TrimSpace(resp.Paging.Next)
			}
		}
		return gin.H{"configured": true, "items": items, "fetchedAt": time.Now().UTC().Format(time.RFC3339)}, nil
	})
}

// ---------------- Bilibili ----------------

type biliBangumiItem struct {
	SeasonID       int64  `json:"season_id"`
	MediaID        int64  `json:"media_id"`
	Title          string `json:"title"`
	Cover          string `json:"cover"`
	SeasonType     int    `json:"season_type"`
	SeasonTypeName string `json:"season_type_name"`
	MediaType      int    `json:"media_type"`
	Score          string `json:"score"`
	IsFinish       int    `json:"is_finish"`
	TotalCount     int    `json:"total_count"`
	Progress       string `json:"progress"`
	Evaluate       string `json:"evaluate"`
	Desc           string `json:"desc"`
	PubTime        string `json:"pub_time"`
	PublishTime    string `json:"publish_time"`
}

func biliCategoryName(it biliBangumiItem) string {
	if strings.TrimSpace(it.SeasonTypeName) != "" {
		switch it.SeasonTypeName {
		case "番剧", "动画":
			return "TV"
		case "电影", "剧场版":
			return "剧场版"
		default:
			return it.SeasonTypeName
		}
	}
	switch it.SeasonType {
	case 1:
		return "TV"
	case 2:
		return "剧场版"
	case 3:
		return "纪录片"
	case 4:
		return "国创"
	case 5:
		return "电视剧"
	case 7:
		return "演唱会"
	case 6:
		return "综艺"
	default:
		return "TV"
	}
}

func (s *Server) integrationBilibili(c *gin.Context) {
	if !s.featureEnabled("bilibili") {
		response.NotFound(c, "哔哩哔哩页面已在站点设置中关闭")
		return
	}
	cfg, err := s.effectiveConfig("bilibili")
	if err != nil {
		response.Internal(c)
		return
	}
	uid := strings.TrimSpace(stringValue(cfg, "uid"))
	if uid == "" {
		response.OK(c, gin.H{"configured": false, "items": []any{}, "message": "尚未配置 Bilibili UID，请在站点设置 → 页面配置中填写。"})
		return
	}
	apiURL := normalizeBaseURL(stringValue(cfg, "apiUrl"), "https://api.bilibili.com")
	cacheKey := "bilibili:" + apiURL + ":" + uid
	headers := map[string]string{
		"Referer":    "https://space.bilibili.com/" + url.PathEscape(uid) + "/bangumi",
		"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
	}

	s.serveIntegration(c, cacheKey, 10*time.Minute, func(ctx context.Context) (gin.H, error) {
		items := make([]gin.H, 0)
		seen := map[int64]bool{}
		for _, listType := range []int{1, 2} { // 1 追番、2 追剧
			for pn := 1; pn <= 5; pn++ {
				endpoint := fmt.Sprintf("%s/x/space/bangumi/follow/list?vmid=%s&type=%d&pn=%d&ps=30", apiURL, url.QueryEscape(uid), listType, pn)
				var resp struct {
					Code    int    `json:"code"`
					Message string `json:"message"`
					Data    struct {
						Total int               `json:"total"`
						List  []biliBangumiItem `json:"list"`
					} `json:"data"`
				}
				if err := s.integrations.fetchJSON(ctx, http.MethodGet, endpoint, nil, headers, &resp); err != nil {
					if pn == 1 && listType == 1 {
						return nil, err
					}
					break
				}
				if resp.Code != 0 {
					if pn == 1 && listType == 1 {
						return nil, fmt.Errorf("Bilibili 接口返回 code=%d（%s）。B站可能对服务器 IP 有风控限制，请稍后重试或检查 UID。", resp.Code, resp.Message)
					}
					break
				}
				for _, it := range resp.Data.List {
					if it.SeasonID != 0 && seen[it.SeasonID] {
						continue
					}
					if it.SeasonID != 0 {
						seen[it.SeasonID] = true
					}
					cover := it.Cover
					if strings.HasPrefix(cover, "http://") {
						cover = "https://" + strings.TrimPrefix(cover, "http://")
					}
					score, _ := strconv.ParseFloat(strings.TrimSpace(it.Score), 64)
					date := it.PubTime
					if date == "" {
						date = it.PublishTime
					}
					summary := it.Evaluate
					if summary == "" {
						summary = it.Desc
					}
					statusText := "连载中"
					if it.IsFinish == 1 || it.TotalCount > 0 && it.Progress != "" && strings.Contains(it.Progress, "看完") {
						statusText = "已完结"
					}
					items = append(items, gin.H{
						"id": it.SeasonID, "mediaId": it.MediaID, "title": it.Title, "cover": cover,
						"type": biliCategoryName(it), "score": score, "date": date,
						"status": statusText, "progress": it.Progress, "summary": summary,
						"url": fmt.Sprintf("https://www.bilibili.com/bangumi/play/ss%d/", it.SeasonID),
					})
				}
				if len(resp.Data.List) == 0 || pn*30 >= resp.Data.Total {
					break
				}
			}
		}
		return gin.H{"configured": true, "items": items, "fetchedAt": time.Now().UTC().Format(time.RFC3339)}, nil
	})
}
