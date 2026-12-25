package api

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"sync/atomic"
	"testing"
	"time"

	"firefly/internal/buildinfo"
	"firefly/internal/config"
)

func withBuildInfo(t *testing.T, commit string) {
	t.Helper()
	oldV, oldC, oldT := buildinfo.Version, buildinfo.Commit, buildinfo.BuildTime
	buildinfo.Version, buildinfo.Commit, buildinfo.BuildTime = "v1.2.3", commit, "2026-12-01T00:00:00Z"
	t.Cleanup(func() { buildinfo.Version, buildinfo.Commit, buildinfo.BuildTime = oldV, oldC, oldT })
}

func TestUpstreamCheckCachingAndRateLimit(t *testing.T) {
	withBuildInfo(t, "1111111111111111111111111111111111111111")
	var rateLimited atomic.Bool
	var requests atomic.Int32
	github := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		requests.Add(1)
		if rateLimited.Load() {
			w.Header().Set("Retry-After", "60")
			http.Error(w, `{"message":"API rate limit exceeded"}`, http.StatusForbidden)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/repos/acme/blog/commits":
			_, _ = w.Write([]byte(`[{"sha":"3333333333333333333333333333333333333333","html_url":"https://github.com/acme/blog/commit/333","commit":{"message":"feat: new editor\n\nbody","author":{"name":"Ada","date":"2026-12-20T08:00:00Z"}}}]`))
		case "/repos/acme/blog/compare/1111111111111111111111111111111111111111...main":
			_, _ = w.Write([]byte(`{"status":"ahead","ahead_by":2,"html_url":"https://github.com/acme/blog/compare/a...b","commits":[
				{"sha":"2222222222222222222222222222222222222222","html_url":"u1","commit":{"message":"fix: one","author":{"name":"Ada","date":"2026-12-19T08:00:00Z"}}},
				{"sha":"3333333333333333333333333333333333333333","html_url":"u2","commit":{"message":"feat: new editor","author":{"name":"Bob","date":"2026-12-20T08:00:00Z"}}}
			]}`))
		default:
			http.NotFound(w, r)
		}
	}))
	defer github.Close()

	app := newTestApp(t, func(cfg *config.Config) {
		cfg.UpstreamRepository, cfg.UpstreamBranch, cfg.UpstreamAPIBase = "acme/blog", "main", github.URL
	})
	// 未认证不能触发外部检查。
	status, _ := app.request(t, http.MethodGet, "/api/v1/admin/updates/check?force=true", nil, nil)
	if status != http.StatusUnauthorized {
		t.Fatalf("check must require admin auth, got %d", status)
	}
	token, _ := app.login(t)
	auth := map[string]string{"Authorization": "Bearer " + token}

	status, payload := app.request(t, http.MethodGet, "/api/v1/admin/updates/check?force=true", nil, auth)
	if status != http.StatusOK {
		t.Fatalf("check failed: %d %v", status, payload)
	}
	data := payload["data"].(map[string]any)
	if data["comparable"] != true || data["update_available"] != true || data["behind"].(float64) != 2 || len(data["commits"].([]any)) != 2 {
		t.Fatalf("unexpected update status: %v", data)
	}
	latest := data["latest"].(map[string]any)
	if latest["message"] != "feat: new editor" {
		t.Fatalf("commit subject should be first line: %v", latest)
	}
	before := requests.Load()
	_, payload = app.request(t, http.MethodGet, "/api/v1/admin/updates/check", nil, auth)
	if payload["data"].(map[string]any)["cached"] != true || requests.Load() != before {
		t.Fatalf("expected cached result without upstream calls, requests=%d want=%d", requests.Load(), before)
	}

	rateLimited.Store(true)
	status, payload = app.request(t, http.MethodGet, "/api/v1/admin/updates/check?force=true", nil, auth)
	if status != http.StatusServiceUnavailable || payload["code"].(float64) != 10007 {
		t.Fatalf("expected 503/10007 on GitHub rate limit, got %d %v", status, payload)
	}
}

func TestSyncCommandModeRunsAndProtectsConcurrency(t *testing.T) {
	app := newTestApp(t, func(cfg *config.Config) {
		cfg.UpdateCommand = "custom-updater"
	})
	token, csrf := app.login(t)
	headers := map[string]string{"Authorization": "Bearer " + token, "X-CSRF-Token": csrf}

	gate := make(chan struct{})
	app.server.updates.run = func(ctx context.Context, dir, command string, extraEnv []string, onLine func(string)) error {
		onLine("开始拉取镜像")
		<-gate
		onLine("同步完成")
		return nil
	}

	status, payload := app.request(t, http.MethodGet, "/api/v1/admin/updates", nil, headers)
	if status != http.StatusOK || payload["data"].(map[string]any)["sync"].(map[string]any)["mode"] != "command" {
		t.Fatalf("expected command capability: %d %v", status, payload)
	}
	status, payload = app.request(t, http.MethodPost, "/api/v1/admin/updates/sync", map[string]any{}, headers)
	if status != http.StatusAccepted {
		t.Fatalf("start sync failed: %d %v", status, payload)
	}
	id := payload["data"].(map[string]any)["id"].(string)

	// 运行中重复发起返回 409。
	status, _ = app.request(t, http.MethodPost, "/api/v1/admin/updates/sync", map[string]any{}, headers)
	if status != http.StatusConflict {
		t.Fatalf("concurrent sync should return 409, got %d", status)
	}
	close(gate)

	var task map[string]any
	deadline := time.Now().Add(3 * time.Second)
	for time.Now().Before(deadline) {
		_, payload = app.request(t, http.MethodGet, "/api/v1/admin/updates/tasks/"+id, nil, headers)
		task = payload["data"].(map[string]any)
		if task["status"] == "success" {
			break
		}
		time.Sleep(20 * time.Millisecond)
	}
	if task["status"] != "success" {
		t.Fatalf("sync task did not finish: %v", task)
	}
	logs := task["logs"].([]any)
	if len(logs) < 3 {
		t.Fatalf("expected captured command logs, got %v", logs)
	}
	_, payload = app.request(t, http.MethodGet, "/api/v1/admin/updates", nil, headers)
	if payload["data"].(map[string]any)["activeTask"] != nil || payload["data"].(map[string]any)["lastTask"].(map[string]any)["status"] != "success" {
		t.Fatalf("overview did not record finished task: %v", payload["data"])
	}
}

func TestSyncAgentModeQueueAndRestartRecovery(t *testing.T) {
	app := newTestApp(t, func(cfg *config.Config) {
		heartbeat := filepath.Join(cfg.DataDir, "upstream-queue", "heartbeat.json")
		_ = os.MkdirAll(filepath.Dir(heartbeat), 0o755)
		_ = os.WriteFile(heartbeat, []byte(`{"ok":true}`), 0o644)
	})
	token, csrf := app.login(t)
	headers := map[string]string{"Authorization": "Bearer " + token, "X-CSRF-Token": csrf}

	target := "abcdef1234567890abcdef1234567890abcdef12"
	status, payload := app.request(t, http.MethodPost, "/api/v1/admin/updates/sync", map[string]any{"targetCommit": target}, headers)
	if status != http.StatusAccepted {
		t.Fatalf("enqueue agent sync failed: %d %v", status, payload)
	}
	id := payload["data"].(map[string]any)["id"].(string)
	rawRequest, err := os.ReadFile(filepath.Join(app.server.cfg.DataDir, "upstream-queue", "requests", id+".json"))
	if err != nil {
		t.Fatalf("request file was not created: %v", err)
	}
	var request map[string]any
	_ = json.Unmarshal(rawRequest, &request)
	if request["targetCommit"] != target || request["branch"] != "main" {
		t.Fatalf("unexpected agent request: %v", request)
	}

	// 模拟 updater 独立写状态与日志文件（即使 API 重启进程也不受影响）。
	dir := filepath.Join(app.server.cfg.DataDir, "upstream-queue", "tasks")
	statusFile := filepath.Join(dir, id+".json")
	logFile := filepath.Join(dir, id+".log")
	_ = os.WriteFile(logFile, []byte("pulling images\n"), 0o644)
	runningDisk := taskDiskStatus{ID: id, Status: "running", Mode: "compose-agent", Phase: "docker", StartedAt: time.Now().UTC().Format(time.RFC3339), Message: "正在拉取镜像"}
	encoded, _ := json.Marshal(runningDisk)
	_ = os.WriteFile(statusFile, encoded, 0o644)

	// 模拟 updater 在 API 不可见期间完成任务。
	finished := time.Now().UTC().Format(time.RFC3339)
	doneDisk := taskDiskStatus{ID: id, Status: "success", Mode: "compose-agent", Phase: "done", TargetCommit: target, ToCommit: target, StartedAt: runningDisk.StartedAt, FinishedAt: finished, Message: "已同步到上游最新版本"}
	encoded, _ = json.Marshal(doneDisk)
	_ = os.WriteFile(statusFile, encoded, 0o644)
	_ = os.WriteFile(logFile, []byte("pulling images\npull complete\n"), 0o644)

	_, payload = app.request(t, http.MethodGet, "/api/v1/admin/updates/tasks/"+id, nil, headers)
	task := payload["data"].(map[string]any)
	if task["status"] != "success" || task["toCommit"] != target || len(task["logs"].([]any)) != 2 {
		t.Fatalf("agent completion not read from shared volume: %v", task)
	}
	var dbStatus string
	if err := app.server.db.DB.QueryRow(`SELECT status FROM sync_runs WHERE id = ?`, id).Scan(&dbStatus); err != nil || dbStatus != "success" {
		t.Fatalf("terminal status not persisted to SQLite: %s %v", dbStatus, err)
	}
}

func TestSyncUnavailableWhenNoAgentOrCommand(t *testing.T) {
	app := newTestApp(t)
	token, csrf := app.login(t)
	headers := map[string]string{"Authorization": "Bearer " + token, "X-CSRF-Token": csrf}
	_, payload := app.request(t, http.MethodGet, "/api/v1/admin/updates", nil, headers)
	capability := payload["data"].(map[string]any)["sync"].(map[string]any)
	if capability["supported"] != false || capability["manualCommand"] == "" {
		t.Fatalf("expected unsupported capability with manual command: %v", capability)
	}
	status, payload := app.request(t, http.MethodPost, "/api/v1/admin/updates/sync", map[string]any{}, headers)
	if status != http.StatusConflict || payload["message"] == nil || fmt.Sprint(payload["message"]) == "" {
		t.Fatalf("unsupported sync should return actionable 409: %d %v", status, payload)
	}
}
