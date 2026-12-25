package api

import (
	"encoding/xml"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestScheduledPublishingAndSearchFeatureConsistency(t *testing.T) {
	app := newTestApp(t)
	token, csrf := app.login(t)
	headers := map[string]string{"Authorization": "Bearer " + token, "X-CSRF-Token": csrf}

	future := time.Now().Add(2 * time.Hour).UTC().Format(time.RFC3339)
	status, payload := app.request(t, http.MethodPost, "/api/v1/admin/posts", map[string]any{
		"slug": "scheduled-zebra", "title": "未来定时 ZebraKeyword", "content": "定时正文 ZebraKeyword", "published": future,
	}, headers)
	if status != http.StatusCreated || payload["data"].(map[string]any)["draft"] != false {
		t.Fatalf("create scheduled post failed: %d %v", status, payload)
	}

	_, payload = app.request(t, http.MethodGet, "/api/v1/posts?search=ZebraKeyword", nil, nil)
	if payload["data"].(map[string]any)["total"].(float64) != 0 {
		t.Fatalf("future post must not be publicly listed: %v", payload)
	}
	status, _ = app.request(t, http.MethodGet, "/api/v1/posts/scheduled-zebra", nil, nil)
	if status != http.StatusNotFound {
		t.Fatalf("future post detail must be 404, got %d", status)
	}

	// 到达发布时间后无需构建即可公开访问（模拟把时间改到过去）。
	past := time.Now().Add(-time.Minute).UTC().Format(time.RFC3339)
	status, _ = app.request(t, http.MethodPatch, "/api/v1/admin/posts/scheduled-zebra", map[string]any{"published": past}, headers)
	if status != http.StatusOK {
		t.Fatalf("release scheduled post failed: %d", status)
	}
	_, payload = app.request(t, http.MethodGet, "/api/v1/posts?search=ZebraKeyword", nil, nil)
	if payload["data"].(map[string]any)["total"].(float64) != 1 {
		t.Fatalf("due post should be publicly searchable via posts filter: %v", payload)
	}

	// 再加一篇不含关键词的普通文章：开启搜索时关键词过滤为 1 篇，关闭后忽略关键词返回全部 2 篇。
	status, _ = app.request(t, http.MethodPost, "/api/v1/admin/posts", map[string]any{
		"slug": "normal-article", "title": "普通阅读文章", "content": "供正常浏览",
	}, headers)
	if status != http.StatusCreated {
		t.Fatalf("create normal article failed: %d", status)
	}
	_, payload = app.request(t, http.MethodGet, "/api/v1/posts?search=ZebraKeyword", nil, nil)
	if payload["data"].(map[string]any)["total"].(float64) != 1 {
		t.Fatalf("keyword filter should match one post before disabling search: %v", payload)
	}

	// 全局搜索关闭后 /posts 的 search 参数不再过滤文章，普通浏览不受影响；/search 端点关闭。
	status, _ = app.request(t, http.MethodPut, "/api/v1/admin/site/settings", map[string]any{
		"features": map[string]any{"search": false},
	}, headers)
	if status != http.StatusOK {
		t.Fatalf("disable search failed: %d", status)
	}
	_, payload = app.request(t, http.MethodGet, "/api/v1/posts?search=ZebraKeyword", nil, nil)
	if payload["data"].(map[string]any)["total"].(float64) != 2 {
		t.Fatalf("search= must be ignored when search feature disabled: %v", payload)
	}
	status, _ = app.request(t, http.MethodGet, "/api/v1/search?q=ZebraKeyword", nil, nil)
	if status != http.StatusNotFound {
		t.Fatalf("search endpoint should be disabled: %d", status)
	}

	// RSS 可用且只包含已公开文章。
	feedReq := httptest.NewRequest(http.MethodGet, "/api/v1/feed.xml", nil)
	feedRec := httptest.NewRecorder()
	app.router.ServeHTTP(feedRec, feedReq)
	if feedRec.Code != http.StatusOK || !strings.Contains(feedRec.Header().Get("Content-Type"), "rss+xml") {
		t.Fatalf("feed endpoint failed: %d %s", feedRec.Code, feedRec.Header().Get("Content-Type"))
	}
	feedBytes, _ := io.ReadAll(feedRec.Result().Body)
	var doc anyXML
	if err := xml.Unmarshal(feedBytes, &doc); err != nil || doc.XMLName.Local != "rss" {
		t.Fatalf("feed should be valid RSS XML: %v", err)
	}
}

type anyXML struct {
	XMLName xml.Name
}

func TestAutoSlugCollisionSuffix(t *testing.T) {
	app := newTestApp(t)
	token, csrf := app.login(t)
	headers := map[string]string{"Authorization": "Bearer " + token, "X-CSRF-Token": csrf}

	_, first := app.request(t, http.MethodPost, "/api/v1/admin/tags", map[string]any{"name": "C++"}, headers)
	_, second := app.request(t, http.MethodPost, "/api/v1/admin/tags", map[string]any{"name": "C#"}, headers)
	if first["data"] == nil || second["data"] == nil {
		t.Fatalf("tag creation failed: %v / %v", first, second)
	}
	slug1 := first["data"].(map[string]any)["slug"].(string)
	slug2 := second["data"].(map[string]any)["slug"].(string)
	if slug1 == slug2 || !strings.HasPrefix(slug2, slug1+"-") {
		t.Fatalf("expected unique auto slugs, got %s and %s", slug1, slug2)
	}
}
