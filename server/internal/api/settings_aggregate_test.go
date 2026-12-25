package api

import (
	"encoding/json"
	"net/http"
	"testing"
)

func TestAggregateSiteSettingsAtomicValidationAndFeatureGate(t *testing.T) {
	app := newTestApp(t)
	token, csrf := app.login(t)
	auth := map[string]string{"Authorization": "Bearer " + token}
	headers := map[string]string{"Authorization": "Bearer " + token, "X-CSRF-Token": csrf}

	status, payload := app.request(t, http.MethodGet, "/api/v1/admin/site/settings", nil, auth)
	if status != http.StatusOK {
		t.Fatalf("get aggregate settings failed: %d", status)
	}
	modules := payload["data"].(map[string]any)
	for _, key := range siteSettingsModuleKeys {
		if _, ok := modules[key].(map[string]any); !ok {
			t.Fatalf("missing settings module %s", key)
		}
	}

	// 修改多个模块并一次保存。
	site := modules["site"].(map[string]any)
	site["title"] = "集中管理博客"
	site["footerText"] = "自定义页脚"
	site["aboutContent"] = "## 自定义关于"
	wallpaper := modules["backgroundWallpaper"].(map[string]any)
	wallpaper["desktop"] = []any{} // 明确清空壁纸后不应回退到默认壁纸列表
	display := modules["displaySettings"].(map[string]any)
	display["hue"] = float64(235)
	display["postsPerPage"] = float64(6)
	postList := display["postList"].(map[string]any)
	postList["showCover"] = false
	postList["mode"] = "grid"
	features := modules["features"].(map[string]any)
	features["search"] = false
	features["about"] = false
	comment := modules["comment"].(map[string]any)
	comment["enabled"] = true
	comment["provider"] = "waline"
	comment["waline"] = map[string]any{"serverURL": "https://waline.example.com"}

	status, payload = app.request(t, http.MethodPut, "/api/v1/admin/site/settings", modules, headers)
	if status != http.StatusOK {
		t.Fatalf("save aggregate settings failed: %d %v", status, payload)
	}
	_, payload = app.request(t, http.MethodGet, "/api/v1/public/configs", nil, nil)
	public := payload["data"].(map[string]any)
	if public["site"].(map[string]any)["title"] != "集中管理博客" ||
		public["backgroundWallpaper"].(map[string]any)["desktop"].([]any) == nil {
		t.Fatalf("public configs did not reflect saved values: %v", public)
	}
	if len(public["backgroundWallpaper"].(map[string]any)["desktop"].([]any)) != 0 {
		t.Fatalf("explicit empty wallpaper list must stay empty")
	}
	if public["displaySettings"].(map[string]any)["postList"].(map[string]any)["showCover"] != false {
		t.Fatalf("nested postList setting lost")
	}

	status, _ = app.request(t, http.MethodGet, "/api/v1/search?q=Go", nil, nil)
	if status != http.StatusNotFound {
		t.Fatalf("disabled search must return 404, got %d", status)
	}
	// 文章 frontmatter 查询页仍可用 /posts，仅关闭搜索功能页与搜索 API。
	status, _ = app.request(t, http.MethodGet, "/api/v1/posts", nil, nil)
	if status != http.StatusOK {
		t.Fatalf("posts endpoint must remain available: %d", status)
	}

	// 同一请求内部分配置非法时整批回滚，不出现半保存状态。
	status, _ = app.request(t, http.MethodPut, "/api/v1/admin/site/settings", map[string]any{
		"site":            map[string]any{"title": "不应保存的标题"},
		"displaySettings": map[string]any{"hue": 999},
	}, headers)
	if status != http.StatusUnprocessableEntity {
		t.Fatalf("expected 422 for invalid hue, got %d", status)
	}
	_, payload = app.request(t, http.MethodGet, "/api/v1/public/configs/site", nil, nil)
	if payload["data"].(map[string]any)["title"] != "集中管理博客" {
		t.Fatalf("failed transaction partially persisted site title")
	}

	// XSS 链接拒绝写入。
	status, payload = app.request(t, http.MethodPut, "/api/v1/admin/site/settings", map[string]any{
		"navbar": map[string]any{"links": []any{map[string]any{"name": "危险", "url": "javascript:alert(1)", "icon": "link", "external": false}}},
	}, headers)
	if status != http.StatusUnprocessableEntity {
		t.Fatalf("javascript URL should be rejected, got %d %v", status, payload)
	}

	// 启用评论时校验提供方必填字段，关闭时允许保留未完成配置。
	status, _ = app.request(t, http.MethodPut, "/api/v1/admin/site/settings", map[string]any{
		"comment": map[string]any{"enabled": true, "provider": "giscus"},
	}, headers)
	if status != http.StatusUnprocessableEntity {
		t.Fatalf("incomplete enabled giscus config should be rejected, got %d", status)
	}
	status, _ = app.request(t, http.MethodPut, "/api/v1/admin/site/settings", map[string]any{
		"comment": map[string]any{"enabled": false, "provider": "giscus"},
	}, headers)
	if status != http.StatusOK {
		t.Fatalf("disabled comment config with placeholders should save: %d", status)
	}

	// 直接写入的历史 overlay（含未知旧字段）兼容保留。
	legacyOverlay, _ := json.Marshal(map[string]any{"subtitle": "历史副标题", "legacyUnknown": "keep"})
	_, err := app.server.db.DB.Exec(`INSERT INTO configs (key, overlay, updated_at) VALUES ('site', ?, datetime('now')) ON CONFLICT(key) DO UPDATE SET overlay=excluded.overlay`, string(legacyOverlay))
	if err != nil {
		t.Fatal(err)
	}
	_, payload = app.request(t, http.MethodGet, "/api/v1/admin/configs/site", nil, auth)
	effective := payload["data"].(map[string]any)["effective"].(map[string]any)
	if effective["subtitle"] != "历史副标题" || effective["legacyUnknown"] != "keep" || effective["footerText"] == nil {
		t.Fatalf("legacy overlay compatibility failed: %v", effective)
	}
}
