package api

import (
	"bytes"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"

	"firefly/internal/config"
	"firefly/internal/content"
	"firefly/internal/search"
	"firefly/internal/store"
)

type testApp struct {
	server *Server
	router *gin.Engine
}

func newTestApp(t *testing.T) *testApp {
	t.Helper()
	gin.SetMode(gin.TestMode)
	root := t.TempDir()
	cfg := &config.Config{
		Addr: ":0", DataDir: filepath.Join(root, "data"),
		ContentDir: filepath.Join(root, "content", "posts"), UploadsDir: filepath.Join(root, "uploads"),
		AdminUser: "admin", AdminPassword: "secret", SessionTTL: time.Hour,
		AllowedOrigins: []string{"http://localhost:3000"},
	}
	db, err := store.Open(filepath.Join(cfg.DataDir, "test.db"))
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	t.Cleanup(func() { db.Close() })
	if err := db.Migrate(); err != nil {
		t.Fatalf("migrate: %v", err)
	}
	posts, err := content.NewManager(cfg.ContentDir, filepath.Join(root, "content", "trash"))
	if err != nil {
		t.Fatalf("content manager: %v", err)
	}
	index, err := search.Open(filepath.Join(cfg.DataDir, "search"))
	if err != nil {
		t.Fatalf("search index: %v", err)
	}
	t.Cleanup(func() { index.Close() })
	logger := slog.New(slog.NewTextHandler(io.Discard, nil))
	server, err := New(cfg, db, posts, index, logger)
	if err != nil {
		t.Fatalf("server: %v", err)
	}
	return &testApp{server: server, router: server.Router()}
}

func (a *testApp) request(t *testing.T, method, path string, body any, headers map[string]string) (int, map[string]any) {
	t.Helper()
	var reader io.Reader
	if body != nil {
		encoded, err := json.Marshal(body)
		if err != nil {
			t.Fatalf("marshal body: %v", err)
		}
		reader = bytes.NewReader(encoded)
	}
	request := httptest.NewRequest(method, path, reader)
	request.Header.Set("Content-Type", "application/json")
	for key, value := range headers {
		request.Header.Set(key, value)
	}
	recorder := httptest.NewRecorder()
	a.router.ServeHTTP(recorder, request)
	payload := map[string]any{}
	_ = json.Unmarshal(recorder.Body.Bytes(), &payload)
	return recorder.Code, payload
}

func (a *testApp) login(t *testing.T) (token, csrf string) {
	t.Helper()
	status, payload := a.request(t, http.MethodPost, "/api/v1/auth/login",
		map[string]string{"username": "admin", "password": "secret"}, nil)
	if status != http.StatusOK {
		t.Fatalf("login failed: %d %v", status, payload)
	}
	data := payload["data"].(map[string]any)
	return data["token"].(string), data["csrfToken"].(string)
}

func TestHealth(t *testing.T) {
	app := newTestApp(t)
	status, payload := app.request(t, http.MethodGet, "/api/v1/health", nil, nil)
	if status != http.StatusOK || payload["code"].(float64) != 0 {
		t.Fatalf("health failed: %d %v", status, payload)
	}
}

func TestLoginRejectsWrongPassword(t *testing.T) {
	app := newTestApp(t)
	status, payload := app.request(t, http.MethodPost, "/api/v1/auth/login",
		map[string]string{"username": "admin", "password": "wrong"}, nil)
	if status != http.StatusUnauthorized || payload["code"].(float64) != 10002 {
		t.Fatalf("expected 401/10002, got %d %v", status, payload)
	}
}

func TestAdminPostLifecycleRequiresCSRF(t *testing.T) {
	app := newTestApp(t)
	token, csrf := app.login(t)
	auth := map[string]string{"Authorization": "Bearer " + token}

	status, payload := app.request(t, http.MethodPost, "/api/v1/admin/posts",
		map[string]any{"title": "新文章", "content": "正文"}, auth)
	if status != http.StatusForbidden || payload["code"].(float64) != 10003 {
		t.Fatalf("expected CSRF rejection, got %d %v", status, payload)
	}

	withCSRF := map[string]string{"Authorization": "Bearer " + token, "X-CSRF-Token": csrf}
	status, payload = app.request(t, http.MethodPost, "/api/v1/admin/posts",
		map[string]any{"title": "新文章", "content": "## 小节\n\n正文内容"}, withCSRF)
	if status != http.StatusCreated || payload["code"].(float64) != 0 {
		t.Fatalf("create failed: %d %v", status, payload)
	}
	slug := payload["data"].(map[string]any)["slug"].(string)

	status, payload = app.request(t, http.MethodGet, "/api/v1/posts", nil, nil)
	if status != http.StatusOK {
		t.Fatalf("list failed: %d", status)
	}
	items := payload["data"].(map[string]any)["items"].([]any)
	if len(items) != 1 {
		t.Fatalf("expected one post, got %d", len(items))
	}

	status, _ = app.request(t, http.MethodGet, "/api/v1/posts/"+slug, nil, nil)
	if status != http.StatusOK {
		t.Fatalf("detail failed: %d", status)
	}

	status, _ = app.request(t, http.MethodDelete, "/api/v1/admin/posts/"+slug, nil, withCSRF)
	if status != http.StatusOK {
		t.Fatalf("delete failed: %d", status)
	}
	status, payload = app.request(t, http.MethodGet, "/api/v1/admin/posts/trash", nil, auth)
	if status != http.StatusOK || payload["data"].(map[string]any)["total"].(float64) != 1 {
		t.Fatalf("trash list unexpected: %d %v", status, payload)
	}
	status, _ = app.request(t, http.MethodPost, "/api/v1/admin/posts/"+slug+"/restore", nil, withCSRF)
	if status != http.StatusOK {
		t.Fatalf("restore failed: %d", status)
	}
}

func TestConfigValidationAndOverlay(t *testing.T) {
	app := newTestApp(t)
	token, csrf := app.login(t)
	headers := map[string]string{"Authorization": "Bearer " + token, "X-CSRF-Token": csrf}

	status, payload := app.request(t, http.MethodPut, "/api/v1/admin/configs/site",
		map[string]any{"unknown": "值"}, headers)
	if status != 422 || payload["code"].(float64) != 10006 {
		t.Fatalf("expected schema error, got %d %v", status, payload)
	}

	status, payload = app.request(t, http.MethodPut, "/api/v1/admin/configs/site",
		map[string]any{"title": "我的站点"}, headers)
	if status != http.StatusOK {
		t.Fatalf("update config failed: %d %v", status, payload)
	}
	status, payload = app.request(t, http.MethodGet, "/api/v1/admin/configs/site", nil, headers)
	if status != http.StatusOK {
		t.Fatalf("get config failed: %d", status)
	}
	effective := payload["data"].(map[string]any)["effective"].(map[string]any)
	if effective["title"] != "我的站点" || effective["lang"] != "zh-CN" {
		t.Fatalf("unexpected effective config: %v", effective)
	}

	status, _ = app.request(t, http.MethodDelete, "/api/v1/admin/configs/site/overlay", nil, headers)
	if status != http.StatusOK {
		t.Fatalf("reset config failed: %d", status)
	}
}

func TestDynamicsCRUD(t *testing.T) {
	app := newTestApp(t)
	token, csrf := app.login(t)
	headers := map[string]string{"Authorization": "Bearer " + token, "X-CSRF-Token": csrf}

	status, payload := app.request(t, http.MethodPost, "/api/v1/admin/dynamics",
		map[string]any{"html": "<p>今天心情不错</p>", "pinned": true}, headers)
	if status != http.StatusCreated {
		t.Fatalf("create dynamic failed: %d %v", status, payload)
	}
	status, payload = app.request(t, http.MethodGet, "/api/v1/dynamics", nil, nil)
	if status != http.StatusOK {
		t.Fatalf("list dynamics failed: %d", status)
	}
	data := payload["data"].(map[string]any)
	if data["total"].(float64) != 1 {
		t.Fatalf("expected one dynamic, got %v", data["total"])
	}
	item := data["items"].([]any)[0].(map[string]any)
	if item["searchText"] != "今天心情不错" {
		t.Fatalf("searchText not derived: %v", item["searchText"])
	}
}

func TestSiteStatsAndSearch(t *testing.T) {
	app := newTestApp(t)
	app.server.content.Create(content.Input{Title: "Go 并发编程", Content: "goroutine 与 channel 的配合"})

	status, payload := app.request(t, http.MethodGet, "/api/v1/public/site-stats", nil, nil)
	if status != http.StatusOK || payload["data"].(map[string]any)["postCount"].(float64) != 1 {
		t.Fatalf("site stats unexpected: %d %v", status, payload)
	}
	app.server.indexPost(mustGet(t, app, "go-bing-fa-bian-cheng"))
	status, payload = app.request(t, http.MethodGet, "/api/v1/search?q=goroutine", nil, nil)
	if status != http.StatusOK {
		t.Fatalf("search failed: %d", status)
	}
	if payload["data"].(map[string]any)["total"].(float64) < 1 {
		t.Fatalf("expected search hit, got %v", payload["data"])
	}
}


func TestSiteBuildStreamsLogsAndRecordsStatus(t *testing.T) {
	app := newTestApp(t)
	token, csrf := app.login(t)
	auth := map[string]string{"Authorization": "Bearer " + token, "X-CSRF-Token": csrf}

	status, payload := app.request(t, http.MethodPost, "/api/v1/admin/site/build", nil, auth)
	if status != http.StatusAccepted {
		t.Fatalf("start build: %d %v", status, payload)
	}
	buildID, _ := payload["data"].(map[string]any)["buildId"].(string)
	if buildID == "" {
		t.Fatalf("missing build id: %v", payload)
	}

	logRequest := httptest.NewRequest(http.MethodGet, "/api/v1/admin/site/build/"+buildID+"/logs", nil)
	logRequest.Header.Set("Authorization", "Bearer "+token)
	recorder := httptest.NewRecorder()
	app.router.ServeHTTP(recorder, logRequest)
	if recorder.Header().Get("Content-Type") != "text/event-stream" {
		t.Fatalf("unexpected content type: %s", recorder.Header().Get("Content-Type"))
	}
	body := recorder.Body.String()
	for _, want := range []string{"data: ", "构建完成", "event: done"} {
		if !strings.Contains(body, want) {
			t.Fatalf("missing %q in log stream: %s", want, body)
		}
	}

	// 构建结束前再次启动应返回 503 / 10005。
	app.server.builds.mu.Lock()
	app.server.builds.active = "build-running"
	app.server.builds.mu.Unlock()
	status, payload = app.request(t, http.MethodPost, "/api/v1/admin/site/build", nil, auth)
	if status != http.StatusServiceUnavailable || payload["code"].(float64) != 10009 {
		t.Fatalf("expected building conflict, got %d %v", status, payload)
	}
	app.server.builds.mu.Lock()
	app.server.builds.active = ""
	app.server.builds.mu.Unlock()

	_, payload = app.request(t, http.MethodGet, "/api/v1/admin/site/status", nil, auth)
	statusData := payload["data"].(map[string]any)
	if statusData["building"] != false {
		t.Fatalf("expected idle status, got %v", statusData)
	}
	if statusData["lastBuildSuccess"] != true || statusData["lastBuildAt"] == nil {
		t.Fatalf("expected recorded successful build, got %v", statusData)
	}
	if _, ok := statusData["postCount"].(float64); !ok {
		t.Fatalf("expected numeric post count, got %v", statusData)
	}
}

func mustGet(t *testing.T, app *testApp, slug string) content.Post {
	t.Helper()
	post, err := app.server.content.Get(slug)
	if err != nil {
		t.Fatalf("get post %s: %v", slug, err)
	}
	return post
}
