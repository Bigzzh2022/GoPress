package api

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
)

func authHeaders(app *testApp, t *testing.T) (map[string]string, map[string]string) {
	t.Helper()
	token, csrf := app.login(t)
	return map[string]string{"Authorization": "Bearer " + token}, map[string]string{"Authorization": "Bearer " + token, "X-CSRF-Token": csrf}
}

func putSettings(t *testing.T, app *testApp, headers map[string]string, patches map[string]any) {
	t.Helper()
	status, payload := app.request(t, http.MethodPut, "/api/v1/admin/site/settings", patches, headers)
	if status != http.StatusOK {
		t.Fatalf("update settings failed: %d %v", status, payload)
	}
}

func TestDynamicMarkdownLocationImagesAndGate(t *testing.T) {
	app := newTestApp(t)
	_, headers := authHeaders(app, t)

	status, payload := app.request(t, http.MethodPost, "/api/v1/admin/dynamics", map[string]any{
		"content":  "今天去爬山，拍了 **两张** 照片！\n\n![风景](/uploads/a.jpg) ![合影](https://img.example.com/b.png)",
		"location": "广西", "pinned": true, "published": "2026-07-15 16:15:29",
	}, headers)
	if status != http.StatusCreated {
		t.Fatalf("create markdown dynamic failed: %d %v", status, payload)
	}
	dynID := payload["data"].(map[string]any)["id"].(string)

	_, payload = app.request(t, http.MethodGet, "/api/v1/dynamics", nil, nil)
	items := payload["data"].(map[string]any)["items"].([]any)
	item := items[0].(map[string]any)
	if item["location"] != "广西" || item["pinned"] != true {
		t.Fatalf("dynamic location/pinned mismatch: %v", item)
	}
	if strings.Contains(item["html"].(string), "<img") || len(item["images"].([]any)) != 2 {
		t.Fatalf("images must be extracted to bottom grid: %v", item)
	}
	if !strings.Contains(item["contentMd"].(string), "两张") {
		t.Fatalf("contentMd not preserved for editing: %v", item)
	}

	// 编辑仅修改位置（部分更新保留正文与图片）。
	status, _ = app.request(t, http.MethodPatch, "/api/v1/admin/dynamics/"+dynID, map[string]any{"location": "桂林"}, headers)
	if status != http.StatusOK {
		t.Fatalf("partial update dynamic failed: %d", status)
	}
	_, payload = app.request(t, http.MethodGet, "/api/v1/dynamics", nil, nil)
	item = payload["data"].(map[string]any)["items"].([]any)[0].(map[string]any)
	if item["location"] != "桂林" || len(item["images"].([]any)) != 2 {
		t.Fatalf("partial update lost fields: %v", item)
	}

	// Firefly apiUrl 兼容格式：根路径返回纯 JSON 数组，published 为毫秒时间戳。
	req := httptest.NewRequest(http.MethodGet, "/api/dynamic.json", nil)
	rec := httptest.NewRecorder()
	app.router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("dynamic.json status: %d", rec.Code)
	}
	var arr []map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &arr); err != nil || len(arr) != 1 {
		t.Fatalf("dynamic.json must be array: %v %s", err, rec.Body.String())
	}
	if arr[0]["published"].(float64) <= 1e12 || arr[0]["location"] != "桂林" {
		t.Fatalf("dynamic.json item shape mismatch: %v", arr[0])
	}

	// 关闭前台动态开关：公开接口 404，但后台管理接口不受影响。
	putSettings(t, app, headers, map[string]any{"features": map[string]any{"dynamic": false}})
	if s, _ := app.request(t, http.MethodGet, "/api/v1/dynamics", nil, nil); s != http.StatusNotFound {
		t.Fatalf("expected public dynamics 404 when disabled, got %d", s)
	}
	if s, _ := app.request(t, http.MethodGet, "/api/v1/admin/dynamics", nil, map[string]string{"Authorization": headers["Authorization"]}); s != http.StatusOK {
		t.Fatalf("admin dynamics must remain accessible when page disabled, got %d", s)
	}
}

func TestFriendsSecurityAliasesAndSwitch(t *testing.T) {
	app := newTestApp(t)
	auth, headers := authHeaders(app, t)

	// 兼容 Firefly 文档字段别名。
	status, _ := app.request(t, http.MethodPost, "/api/v1/admin/friends", map[string]any{
		"title": "夏夜流萤", "imgurl": "https://example.com/a.png", "desc": "一个博客", "siteurl": "https://blog.example.com",
		"weight": 10, "enabled": true,
	}, headers)
	if status != http.StatusCreated {
		t.Fatalf("create friend alias failed: %d", status)
	}
	app.request(t, http.MethodPost, "/api/v1/admin/friends", map[string]any{
		"name": "已停用友链", "url": "https://disabled.example.com", "enabled": false,
	}, headers)

	// 匿名请求即使传 includeDisabled=true 也不能看到停用友链。
	_, payload := app.request(t, http.MethodGet, "/api/v1/friends?includeDisabled=true", nil, nil)
	if len(payload["data"].([]any)) != 1 {
		t.Fatalf("anonymous user must not see disabled friends: %v", payload)
	}
	// 后台列表包含停用项。
	_, payload = app.request(t, http.MethodGet, "/api/v1/admin/friends", nil, auth)
	if len(payload["data"].([]any)) != 2 {
		t.Fatalf("admin friends list must include disabled items: %v", payload)
	}

	putSettings(t, app, headers, map[string]any{"features": map[string]any{"friends": false}})
	if s, _ := app.request(t, http.MethodGet, "/api/v1/friends", nil, nil); s != http.StatusNotFound {
		t.Fatalf("disabled friends page should return 404 on public API, got %d", s)
	}
	if s, _ := app.request(t, http.MethodGet, "/api/v1/admin/friends", nil, auth); s != http.StatusOK {
		t.Fatalf("admin friends must stay available, got %d", s)
	}
}

func TestGalleryPasswordCoverPriorityAndPhotos(t *testing.T) {
	app := newTestApp(t)
	_, headers := authHeaders(app, t)

	status, payload := app.request(t, http.MethodPost, "/api/v1/admin/gallery/albums", map[string]any{
		"id": "trip-2026", "name": "上海之旅", "date": "2026-04-10", "password": "album-pass", "passwordHint": "城市名",
	}, headers)
	if status != http.StatusCreated {
		t.Fatalf("create album failed: %d %v", status, payload)
	}
	// 批量替换照片：带 urls.txt 风格的 # 注释行。
	status, payload = app.request(t, http.MethodPut, "/api/v1/admin/gallery/albums/trip-2026/photos", map[string]any{
		"urls": "# 远程图片\nhttps://img.example.com/02.jpg\nhttps://img.example.com/01.jpg\n",
	}, headers)
	if status != http.StatusOK {
		t.Fatalf("replace photos failed: %d %v", status, payload)
	}

	// 相册封面自动取文件名排序第一张，且公开相册不泄露密码原文。
	_, payload = app.request(t, http.MethodGet, "/api/v1/gallery/albums", nil, nil)
	albums := payload["data"].([]any)
	album := albums[0].(map[string]any)
	if album["cover"] != "https://img.example.com/01.jpg" || album["passwordProtected"] != true || album["passwordHint"] != "城市名" {
		t.Fatalf("album summary/cover/hint mismatch: %v", album)
	}
	raw, _ := json.Marshal(album)
	if strings.Contains(string(raw), "album-pass") {
		t.Fatalf("album summary leaked plaintext password: %s", raw)
	}

	// 手动指定 cover 优先于 cover.* 文件。
	app.request(t, http.MethodPost, "/api/v1/admin/gallery/albums/trip-2026/photos", map[string]any{
		"photos": []any{map[string]any{"src": "https://img.example.com/cover.jpg"}},
	}, headers)
	_, payload = app.request(t, http.MethodGet, "/api/v1/gallery/albums", nil, nil)
	album = payload["data"].([]any)[0].(map[string]any)
	if album["cover"] != "https://img.example.com/cover.jpg" {
		t.Fatalf("cover.* file should take precedence over numeric names: %v", album)
	}
	app.request(t, http.MethodPatch, "/api/v1/admin/gallery/albums/trip-2026", map[string]any{"cover": "https://img.example.com/manual.png"}, headers)
	_, payload = app.request(t, http.MethodGet, "/api/v1/gallery/albums", nil, nil)
	album = payload["data"].([]any)[0].(map[string]any)
	if album["cover"] != "https://img.example.com/manual.png" {
		t.Fatalf("manual cover should have highest priority: %v", album)
	}

	// 密码保护：无密码 401，错误密码 401，正确密码 200。
	if s, _ := app.request(t, http.MethodGet, "/api/v1/gallery/albums/trip-2026/photos", nil, nil); s != http.StatusUnauthorized {
		t.Fatalf("locked album photos must require password, got %d", s)
	}
	if s, _ := app.request(t, http.MethodGet, "/api/v1/gallery/albums/trip-2026/photos?password=wrong", nil, nil); s != http.StatusUnauthorized {
		t.Fatalf("wrong album password must fail, got %d", s)
	}
	_, payload = app.request(t, http.MethodGet, "/api/v1/gallery/albums/trip-2026/photos?password=album-pass", nil, nil)
	photos := payload["data"].([]any)
	if len(photos) != 3 {
		t.Fatalf("expected 3 photos after unlock, got %v", payload)
	}
	photoID := int(photos[0].(map[string]any)["id"].(float64))
	if s, _ := app.request(t, http.MethodDelete, fmt.Sprintf("/api/v1/admin/gallery/photos/%d", photoID), nil, headers); s != http.StatusOK {
		t.Fatalf("delete photo failed: %d", s)
	}
	if s, _ := app.request(t, http.MethodDelete, "/api/v1/admin/gallery/albums/trip-2026", nil, headers); s != http.StatusOK {
		t.Fatalf("delete album failed: %d", s)
	}
	var photoCount int
	_ = app.server.db.DB.QueryRow(`SELECT COUNT(1) FROM photos WHERE album_id = 'trip-2026'`).Scan(&photoCount)
	if photoCount != 0 {
		t.Fatalf("deleting album must cascade delete photos, left %d", photoCount)
	}
}

func TestProjectsCRUDOrderingAndFeatureGate(t *testing.T) {
	app := newTestApp(t)
	_, headers := authHeaders(app, t)

	status, payload := app.request(t, http.MethodPost, "/api/v1/admin/projects", map[string]any{
		"title": "萤火博客", "published": "2025-10-01", "order": 100, "status": "published",
		"description": "开源博客主题", "tags": []string{"Go", "React"},
		"links":   []any{map[string]any{"label": "GitHub", "icon": "github", "value": "https://github.com/example/repo"}},
		"content": "# 介绍\n\n项目 README 正文。",
	}, headers)
	if status != http.StatusCreated {
		t.Fatalf("create project failed: %d %v", status, payload)
	}
	slug1 := payload["data"].(map[string]any)["slug"].(string)
	if slug1 != "ying-huo-bo-ke" {
		t.Fatalf("expected pinyin slug, got %s", slug1)
	}
	app.request(t, http.MethodPost, "/api/v1/admin/projects", map[string]any{
		"title": "计划中项目", "order": 10, "status": "planning", "draft": true,
	}, headers)

	_, payload = app.request(t, http.MethodGet, "/api/v1/projects", nil, nil)
	if len(payload["data"].([]any)) != 1 {
		t.Fatalf("draft projects must be hidden publicly: %v", payload)
	}
	_, payload = app.request(t, http.MethodGet, "/api/v1/admin/projects", nil, map[string]string{"Authorization": headers["Authorization"]})
	if len(payload["data"].([]any)) != 2 {
		t.Fatalf("admin project list must include drafts: %v", payload)
	}
	_, payload = app.request(t, http.MethodGet, "/api/v1/projects/"+slug1, nil, nil)
	if !strings.Contains(payload["data"].(map[string]any)["content"].(string), "README") {
		t.Fatalf("project README missing: %v", payload)
	}

	// 拒绝危险外链。
	status, _ = app.request(t, http.MethodPost, "/api/v1/admin/projects", map[string]any{
		"title": "危险外链", "links": []any{map[string]any{"label": "X", "value": "javascript:alert(1)"}},
	}, headers)
	if status != http.StatusBadRequest {
		t.Fatalf("javascript link in project must be rejected, got %d", status)
	}

	putSettings(t, app, headers, map[string]any{"features": map[string]any{"projects": false}})
	if s, _ := app.request(t, http.MethodGet, "/api/v1/projects", nil, nil); s != http.StatusNotFound {
		t.Fatalf("disabled projects page must return 404 publicly, got %d", s)
	}
}

func TestSeriesEncryptionScopePasswordHintAndFeeds(t *testing.T) {
	app := newTestApp(t)
	auth, headers := authHeaders(app, t)

	// 通过 API 设置文章密码、提示与系列（0 是合法序号）。
	for _, spec := range []map[string]any{
		{"title": "第一章", "slug": "ch-one", "series": "Go 实战", "seriesOrder": 0},
		{"title": "第二章", "slug": "ch-two", "series": "Go 实战", "seriesOrder": 2},
		{"title": "番外", "slug": "extra", "series": "Go 实战"},
	} {
		spec["content"] = "系列正文 " + spec["slug"].(string)
		spec["status"] = "published"
		if s, p := app.request(t, http.MethodPost, "/api/v1/admin/posts", spec, headers); s != http.StatusCreated {
			t.Fatalf("create series post failed: %d %v", s, p)
		}
	}
	status, _ := app.request(t, http.MethodPost, "/api/v1/admin/posts", map[string]any{
		"title": "私密笔记", "slug": "secret-note", "content": "绝密正文内容XYZ",
		"password": "pass123", "passwordHint": "我的生日", "status": "published",
	}, headers)
	if status != http.StatusCreated {
		t.Fatalf("create encrypted post failed: %d", status)
	}

	// 未解锁：正文凭据为空，密码提示与标记存在。
	_, payload := app.request(t, http.MethodGet, "/api/v1/posts/secret-note", nil, nil)
	locked := payload["data"].(map[string]any)
	if locked["contentRaw"] != "" || locked["contentHtml"] != "" || locked["encrypted"] != true || locked["passwordHint"] != "我的生日" {
		t.Fatalf("locked payload incorrect: %v", locked)
	}

	// 修改密码提示（不改密码），确认密码仍生效且提示更新。
	status, _ = app.request(t, http.MethodPatch, "/api/v1/admin/posts/secret-note", map[string]any{"passwordHint": "出生的月份和日期"}, headers)
	if status != http.StatusOK {
		t.Fatalf("patch passwordHint failed: %d", status)
	}
	_, payload = app.request(t, http.MethodGet, "/api/v1/posts/secret-note?unlockKey=pass123", nil, nil)
	unlocked := payload["data"].(map[string]any)
	if !strings.Contains(unlocked["contentRaw"].(string), "绝密正文内容XYZ") || unlocked["passwordHint"] != "出生的月份和日期" {
		t.Fatalf("unlock or preserved password failed: %v", unlocked)
	}
	// 后台详情不泄露密码原文。
	_, payload = app.request(t, http.MethodGet, "/api/v1/admin/posts/secret-note", nil, auth)
	rawAdmin, _ := json.Marshal(payload["data"])
	if strings.Contains(string(rawAdmin), `"password":"pass123"`) {
		t.Fatalf("admin detail leaked password value: %s", rawAdmin)
	}

	// 系列顺序：0 → 2 → 未设置，且系列导航列表正确。
	_, payload = app.request(t, http.MethodGet, "/api/v1/series", nil, nil)
	groups := payload["data"].([]any)
	if len(groups) != 1 {
		t.Fatalf("expected 1 series, got %v", groups)
	}
	postsInSeries := groups[0].(map[string]any)["posts"].([]any)
	gotSlugs := []string{postsInSeries[0].(map[string]any)["slug"].(string), postsInSeries[1].(map[string]any)["slug"].(string), postsInSeries[2].(map[string]any)["slug"].(string)}
	if strings.Join(gotSlugs, ",") != "ch-one,ch-two,extra" {
		t.Fatalf("series order wrong (0 must sort first, nil last): %v", gotSlugs)
	}

	// 全文订阅模式：普通文章有全文，加密文章只有标题与描述、绝不输出正文。
	putSettings(t, app, headers, map[string]any{"feed": map[string]any{"contentMode": "full"}})
	for _, path := range []string{"/api/v1/feed.xml", "/rss.xml"} {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		rec := httptest.NewRecorder()
		app.router.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("%s status %d", path, rec.Code)
		}
		body := rec.Body.String()
		if strings.Contains(body, "绝密正文内容XYZ") {
			t.Fatalf("%s leaked encrypted post body: %s", path, body)
		}
		if !strings.Contains(body, "系列正文 ch-one") {
			t.Fatalf("%s should include full content of normal post in full mode", path)
		}
	}
	// Atom 与 llms.txt 根路径。
	for _, path := range []string{"/atom.xml", "/rss.xml", "/llms.txt"} {
		req := httptest.NewRequest(http.MethodGet, path, nil)
		rec := httptest.NewRecorder()
		app.router.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("%s returned %d", path, rec.Code)
		}
		if strings.Contains(rec.Body.String(), "绝密正文内容XYZ") {
			t.Fatalf("%s leaked encrypted body", path)
		}
	}
	// 清除密码后公开访问不再锁定。
	app.request(t, http.MethodPatch, "/api/v1/admin/posts/secret-note", map[string]any{"password": ""}, headers)
	_, payload = app.request(t, http.MethodGet, "/api/v1/posts/secret-note", nil, nil)
	if !strings.Contains(payload["data"].(map[string]any)["contentRaw"].(string), "绝密正文内容XYZ") {
		t.Fatalf("clearing password must unlock post publicly: %v", payload)
	}
}

func TestPublicSecretSanitizationAndDocNestedFragments(t *testing.T) {
	app := newTestApp(t)
	auth, headers := authHeaders(app, t)

	// 直接按 Firefly 文档嵌套片段提交，验证归一化与校验。
	status, payload := app.request(t, http.MethodPut, "/api/v1/admin/site/settings", map[string]any{
		"vndb": map[string]any{"userId": "u2", "apiToken": "top-secret-vndb-token"},
		"mal":  map[string]any{"username": "alice", "clientId": "super-private-mal-client-id"},
		"backgroundWallpaper": map[string]any{
			"mode": "overlay",
			"src":  map[string]any{"desktop": "/wall-one.jpg", "mobile": []string{"/m-one.jpg"}, "playerUrl": "/bg.mp4"},
			"common": map[string]any{
				"homeText": map[string]any{"subtitle": "单句副标题"},
				"carousel": map[string]any{"enable": true, "transitionEffect": "kenburns"},
				"waves":    map[string]any{"enable": false},
			},
			"overlay": map[string]any{"opacity": 0.7},
		},
		"navbar": map[string]any{
			"logo": map[string]any{"type": "image", "value": "/logo-new.png", "valueDark": "/logo-dark.png"},
		},
		"displaySettings": map[string]any{
			"postList": map[string]any{"meta": map[string]any{"showWords": true}, "tagsPosition": "bottom", "descriptionLines": 0},
			"panel":    map[string]any{"enable": true, "overlaySwitchable": false},
		},
	}, headers)
	if status != http.StatusOK {
		t.Fatalf("save doc nested fragments failed: %d %v", status, payload)
	}

	// 后台能取回私密令牌用于编辑，公开接口绝不包含令牌。
	_, adminPayload := app.request(t, http.MethodGet, "/api/v1/admin/site/settings", nil, auth)
	adminModules := adminPayload["data"].(map[string]any)
	if adminModules["vndb"].(map[string]any)["apiToken"] != "top-secret-vndb-token" {
		t.Fatalf("admin settings must keep vndb token for editing")
	}

	req := httptest.NewRequest(http.MethodGet, "/api/v1/public/configs", nil)
	rec := httptest.NewRecorder()
	app.router.ServeHTTP(rec, req)
	rawPublic := rec.Body.String()
	if strings.Contains(rawPublic, "top-secret-vndb-token") || strings.Contains(rawPublic, "super-private-mal-client-id") {
		t.Fatalf("public configs leaked secret tokens: %s", rawPublic)
	}
	var publicBody struct {
		Data map[string]map[string]any `json:"data"`
	}
	json.Unmarshal(rec.Body.Bytes(), &publicBody)
	vndbPub := publicBody.Data["vndb"]
	if vndbPub["apiToken"] != "" || vndbPub["hasApiToken"] != true {
		t.Fatalf("vndb public token flags wrong: %v", vndbPub)
	}

	// 壁纸归一化结果检查。
	req2 := httptest.NewRequest(http.MethodGet, "/api/v1/public/configs/backgroundWallpaper", nil)
	rec2 := httptest.NewRecorder()
	app.router.ServeHTTP(rec2, req2)
	var wp struct {
		Data map[string]any `json:"data"`
	}
	json.Unmarshal(rec2.Body.Bytes(), &wp)
	wpData := wp.Data
	if wpData["mode"] != "overlay" || wpData["transition"] != "kenburns" || wpData["carouselEnable"] != true {
		t.Fatalf("wallpaper mode/carousel mismatch: %v", wpData)
	}
	desktop := wpData["desktop"].([]any)
	if len(desktop) != 1 || desktop[0] != "/wall-one.jpg" || wpData["overlayOpacity"].(float64) != 0.7 {
		t.Fatalf("wallpaper desktop/overlay normalization wrong: %v", wpData)
	}
	if wpData["playerUrl"].([]any)[0] != "/bg.mp4" || wpData["wavesDesktop"] != false {
		t.Fatalf("playerUrl/waves normalization wrong: %v", wpData)
	}

	// 校验拒绝示例：非法 IANA 时区、非法渐变高度、Spine 启用但缺路径、书签分组 ID 重复、樱花 fadeSpeed 超限。
	badPatches := []map[string]any{
		{"site": map[string]any{"timezone": "Not/AZone"}},
		{"backgroundWallpaper": map[string]any{"gradientHeight": "15vh; color:red"}},
		{"spineModel": map[string]any{"enable": true, "model": map[string]any{"path": ""}}},
		{"booknav": map[string]any{"groups": []any{
			map[string]any{"id": "dev", "name": "A", "items": []any{}},
			map[string]any{"id": "dev", "name": "B", "items": []any{}},
		}}},
		{"sakura": map[string]any{"opacity": map[string]any{"min": 0.02, "max": 0.9}, "speed": map[string]any{
			"horizontal": map[string]any{"min": -1, "max": -1}, "vertical": map[string]any{"min": 1, "max": 2},
			"rotation": 0.03, "fadeSpeed": 0.03,
		}}},
	}
	for _, patch := range badPatches {
		if s, p := app.request(t, http.MethodPut, "/api/v1/admin/site/settings", patch, headers); s != http.StatusUnprocessableEntity {
			t.Fatalf("expected 422 for invalid patch %v, got %d %v", patch, s, p)
		}
	}
}

func TestIntegrationsProxiesWithMockServers(t *testing.T) {
	app := newTestApp(t)
	_, headers := authHeaders(app, t)

	var vndbAuthHeader atomic.Value
	vndbSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		vndbAuthHeader.Store(r.Header.Get("Authorization"))
		w.Header().Set("Content-Type", "application/json")
		if r.URL.Path == "/kana/ulist_labels" {
			fmt.Fprint(w, `{"labels":[{"id":2,"label":"Finished","count":1},{"id":5,"label":"Wishlist","count":1},{"id":13,"label":"Waiting","count":0}]}`)
			return
		}
		var body map[string]any
		json.NewDecoder(r.Body).Decode(&body)
		filters, _ := body["filters"].([]any)
		labelID := float64(0)
		if len(filters) >= 3 {
			labelID, _ = filters[2].(float64)
		}
		if labelID == 5 {
			fmt.Fprint(w, `{"more":false,"results":[{"id":"v100","vote":85,"labels":[{"id":5,"label":"Wishlist"}],"vn":{"title":"Wish Game","released":"2024-05-01","rating":72.0,"votecount":10,"image":{"url":"https://t.vndb.org/a.jpg","sexual":0,"violence":0}}}]}`)
			return
		}
		fmt.Fprint(w, `{"more":false,"results":[{"id":"v1","vote":90,"started":"2025-01-01","finished":"2025-01-10","notes":"很棒","labels":[{"id":2,"label":"Finished"}],"vn":{"title":"Test VN","alttitle":"テスト","released":"2020-06-01","rating":74.1,"votecount":2056,"length":3,"length_minutes":600,"image":{"url":"https://t.vndb.org/v.jpg","sexual":2,"violence":0}}}]}`)
	}))
	defer vndbSrv.Close()

	bgmSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		fmt.Fprint(w, `{"total":1,"data":[{"subject_id":123,"type":2,"rate":9,"ep_status":4,"subject":{"id":123,"name":"Anime JP","name_cn":"动画中文","type":2,"score":8.5,"date":"2025-04-01","total_episodes":12,"images":{"medium":"https://lain.bgm.tv/m.jpg"}}}]}`)
	}))
	defer bgmSrv.Close()

	malSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-MAL-CLIENT-ID") != "mal-client-123" {
			w.WriteHeader(403)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		if strings.HasSuffix(r.URL.Path, "/animelist") {
			fmt.Fprint(w, `{"data":[{"node":{"id":1,"title":"Frieren","main_picture":{"large":"https://cdn.myanimelist.net/images/a.jpg"},"mean":8.9,"media_type":"tv","num_episodes":28,"start_season":{"year":2023,"season":"fall"},"genres":[{"name":"Fantasy"}],"list_status":{"status":"watching","score":10,"num_episodes_watched":12}}}],"paging":{}}`)
		} else {
			fmt.Fprint(w, `{"data":[{"node":{"id":2,"title":"Berserk","main_picture":{"large":"https://cdn.myanimelist.net/images/m.jpg"},"mean":9.4,"media_type":"manga","num_chapters":380,"num_volumes":42,"genres":[{"name":"Action"}],"list_status":{"status":"reading","score":9,"num_chapters_read":100,"num_volumes_read":10}}}],"paging":{}}`)
		}
	}))
	defer malSrv.Close()

	biliSrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.URL.Query().Get("type") == "2" {
			fmt.Fprint(w, `{"code":0,"data":{"total":0,"list":[]}}`)
			return
		}
		fmt.Fprint(w, `{"code":0,"data":{"total":1,"list":[{"season_id":777,"title":"某番剧","cover":"http://i0.hdslb.com/bfs/bangumi/c.jpg","season_type":1,"season_type_name":"番剧","score":"9.8","is_finish":1,"pub_time":"2026-01-01"}]}}`)
	}))
	defer biliSrv.Close()

	putSettings(t, app, headers, map[string]any{
		"vndb":     map[string]any{"userId": "u2", "apiUrl": vndbSrv.URL + "/kana", "apiToken": "vndb-secret-token-999", "mode": "dynamic"},
		"bangumi":  map[string]any{"userId": "sai", "apiUrl": bgmSrv.URL, "subjectBaseUrl": "https://bangumi.tv/subject/", "mode": "dynamic"},
		"mal":      map[string]any{"username": "alice", "clientId": "mal-client-123", "apiUrl": malSrv.URL + "/v2"},
		"bilibili": map[string]any{"uid": "12345", "apiUrl": biliSrv.URL},
	})

	// VNDB
	_, payload := app.request(t, http.MethodGet, "/api/v1/integrations/vndb", nil, nil)
	if payload["data"] == nil {
		t.Fatalf("vndb failed: %v", payload)
	}
	vItems := payload["data"].(map[string]any)["items"].([]any)
	if len(vItems) != 2 {
		t.Fatalf("expected 2 merged vndb items, got %v", payload)
	}
	foundNSFW := false
	for _, raw := range vItems {
		m := raw.(map[string]any)
		if m["id"] == "v1" {
			if m["score"].(float64) != 7.41 || m["userScore"].(float64) != 9 || m["nsfw"] != true {
				t.Fatalf("vndb item normalization wrong: %v", m)
			}
			foundNSFW = true
		}
	}
	if !foundNSFW {
		t.Fatalf("vndb v1 item not found: %v", vItems)
	}
	if vndbAuthHeader.Load() != "Token vndb-secret-token-999" {
		t.Fatalf("server must send VNDB token to upstream, got %v", vndbAuthHeader.Load())
	}
	rawVndbResp, _ := json.Marshal(payload)
	if strings.Contains(string(rawVndbResp), "vndb-secret-token-999") {
		t.Fatalf("vndb proxy response leaked apiToken")
	}

	// Bangumi
	_, payload = app.request(t, http.MethodGet, "/api/v1/integrations/bangumi", nil, nil)
	bItems := payload["data"].(map[string]any)["items"].([]any)
	if len(bItems) != 1 {
		t.Fatalf("bangumi items: %v", payload)
	}
	bm := bItems[0].(map[string]any)
	if bm["kind"] != "anime" || bm["title"] != "动画中文" || bm["status"] != "看过" || bm["score"].(float64) != 8.5 || bm["url"] != "https://bangumi.tv/subject/123" {
		t.Fatalf("bangumi normalization wrong: %v", bm)
	}

	// MAL
	_, payload = app.request(t, http.MethodGet, "/api/v1/integrations/mal", nil, nil)
	mItems := payload["data"].(map[string]any)["items"].([]any)
	if len(mItems) != 2 || mItems[0].(map[string]any)["kind"] != "anime" || mItems[0].(map[string]any)["statusKey"] != "watching" || mItems[1].(map[string]any)["kind"] != "manga" || mItems[1].(map[string]any)["statusKey"] != "reading" {
		t.Fatalf("mal normalization wrong: %v", payload)
	}

	// Bilibili（http 封面升级为 https 防混合内容拦截）
	_, payload = app.request(t, http.MethodGet, "/api/v1/integrations/bilibili", nil, nil)
	biliItems := payload["data"].(map[string]any)["items"].([]any)
	if len(biliItems) != 1 {
		t.Fatalf("bilibili items: %v", payload)
	}
	bmItem := biliItems[0].(map[string]any)
	if bmItem["type"] != "TV" || bmItem["cover"] != "https://i0.hdslb.com/bfs/bangumi/c.jpg" || bmItem["score"].(float64) != 9.8 {
		t.Fatalf("bilibili normalization wrong: %v", bmItem)
	}

	// 未配置与关闭页面开关行为。
	putSettings(t, app, headers, map[string]any{
		"bangumi": map[string]any{"userId": ""},
	})
	_, payload = app.request(t, http.MethodGet, "/api/v1/integrations/bangumi?fresh=1", nil, nil)
	// 缓存键包含 userId，userId 为空走未配置分支。
	if payload["data"].(map[string]any)["configured"] != false {
		t.Fatalf("empty userId must return configured=false: %v", payload)
	}
}

func TestPostMetaNotCappedAt100(t *testing.T) {
	app := newTestApp(t)
	_, headers := authHeaders(app, t)
	for i := 0; i < 105; i++ {
		_, _ = app.request(t, http.MethodPost, "/api/v1/admin/posts", map[string]any{
			"title": fmt.Sprintf("批量文章 %d", i), "slug": fmt.Sprintf("bulk-%03d", i), "content": "内容",
		}, headers)
	}
	_, payload := app.request(t, http.MethodGet, "/api/v1/public/post-meta", nil, nil)
	if got := len(payload["data"].([]any)); got != 105 { // 105 + 可能存在的初始文章，至少应超过 100
		t.Fatalf("post-meta must not be capped at 100, got %d", got)
	}
}

func TestCommentArtalkTwikooFieldsAndTypeAlias(t *testing.T) {
	app := newTestApp(t)
	_, headers := authHeaders(app, t)

	// 使用 Firefly 文档的 type 字段启用 Artalk（带布尔值 visitorCount）。
	status, payload := app.request(t, http.MethodPut, "/api/v1/admin/site/settings", map[string]any{
		"comment": map[string]any{
			"type": "artalk", "enabled": true,
			"artalk": map[string]any{"server": "https://artalk.example.com", "locale": "zh-CN", "visitorCount": true},
		},
	}, headers)
	if status != http.StatusOK {
		t.Fatalf("save artalk via type alias failed: %d %v", status, payload)
	}
	_, payload = app.request(t, http.MethodGet, "/api/v1/comments/config", nil, nil)
	cfg := payload["data"].(map[string]any)
	if cfg["provider"] != "artalk" || cfg["type"] != "artalk" || cfg["enabled"] != true {
		t.Fatalf("comment provider/type sync wrong: %v", cfg)
	}

	// Twikoo 带布尔 visitorCount 与 jsUrl/cssUrl。
	status, payload = app.request(t, http.MethodPut, "/api/v1/admin/site/settings", map[string]any{
		"comment": map[string]any{
			"provider": "twikoo", "enabled": true,
			"twikoo": map[string]any{
				"envId": "https://twikoo.example.com", "lang": "zh-CN", "visitorCount": false,
				"jsUrl": "https://cdn.jsdelivr.net/npm/twikoo@1.7.9/dist/twikoo.min.js", "cssUrl": "",
			},
		},
	}, headers)
	if status != http.StatusOK {
		t.Fatalf("save twikoo extended fields failed: %d %v", status, payload)
	}
	// Waline emoji 数组与 login 模式。
	status, payload = app.request(t, http.MethodPut, "/api/v1/admin/site/settings", map[string]any{
		"comment": map[string]any{
			"provider": "waline", "enabled": true,
			"waline": map[string]any{
				"serverURL": "https://waline.example.com", "login": "force", "visitorCount": true,
				"emoji": []string{"https://unpkg.com/@waline/emojis@1.4.0/weibo"},
			},
		},
	}, headers)
	if status != http.StatusOK {
		t.Fatalf("save waline extended fields failed: %d %v", status, payload)
	}
	// 非法 jsUrl（javascript: scheme）必须被拒绝。
	status, _ = app.request(t, http.MethodPut, "/api/v1/admin/site/settings", map[string]any{
		"comment": map[string]any{"twikoo": map[string]any{"jsUrl": "javascript:alert(1)"}},
	}, headers)
	if status != http.StatusUnprocessableEntity {
		t.Fatalf("javascript: twikoo jsUrl must be rejected with 422, got %d", status)
	}
}

func TestLive2DEmptyModelRoundtripAndValidation(t *testing.T) {
	app := newTestApp(t)
	token, csrf := app.login(t)
	headers := map[string]string{"Authorization": "Bearer " + token, "X-CSRF-Token": csrf}

	// 空数组模型与 null 模型都表示未配置，保存不应报错（防止前端默认空数组往返触发 422）。
	status, payload := app.request(t, http.MethodPut, "/api/v1/admin/site/settings", map[string]any{
		"live2dWidget": map[string]any{"enable": false, "model": []any{}},
	}, headers)
	if status != http.StatusOK {
		t.Fatalf("empty Live2D model array should save cleanly: %d %v", status, payload)
	}
	live2d := payload["data"].(map[string]any)["live2dWidget"].(map[string]any)
	if live2d["enable"].(bool) {
		t.Fatalf("live2dWidget enable should stay false")
	}

	// null 同样允许。
	status, _ = app.request(t, http.MethodPut, "/api/v1/admin/site/settings", map[string]any{
		"live2dWidget": map[string]any{"model": nil},
	}, headers)
	if status != http.StatusOK {
		t.Fatalf("null Live2D model should save cleanly: %d", status)
	}

	// 超过 10 个模型与非白名单路径协议仍必须拒绝。
	eleven := make([]any, 11)
	for i := range eleven {
		eleven[i] = map[string]any{"path": "/model.json"}
	}
	status, _ = app.request(t, http.MethodPut, "/api/v1/admin/site/settings", map[string]any{
		"live2dWidget": map[string]any{"model": eleven},
	}, headers)
	if status != http.StatusUnprocessableEntity {
		t.Fatalf("11 Live2D models must be rejected with 422, got %d", status)
	}
	status, _ = app.request(t, http.MethodPut, "/api/v1/admin/site/settings", map[string]any{
		"live2dWidget": map[string]any{"model": []any{map[string]any{"path": "javascript:alert(1)"}}},
	}, headers)
	if status != http.StatusUnprocessableEntity {
		t.Fatalf("javascript: Live2D model path must be rejected with 422, got %d", status)
	}
}
