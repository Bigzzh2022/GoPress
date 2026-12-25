package api

import (
	"encoding/json"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"firefly/internal/config"
)

func findTermByName(t *testing.T, items []any, name string) map[string]any {
	t.Helper()
	for _, raw := range items {
		item := raw.(map[string]any)
		if item["name"] == name {
			return item
		}
	}
	t.Fatalf("term %q not found in %v", name, items)
	return nil
}

func termID(item map[string]any) int64 { return int64(item["id"].(float64)) }

func listAdminTerms(t *testing.T, app *testApp, path string, headers map[string]string) []any {
	t.Helper()
	status, payload := app.request(t, http.MethodGet, path, nil, headers)
	if status != http.StatusOK {
		t.Fatalf("list %s: %d %v", path, status, payload)
	}
	return payload["data"].([]any)
}

func createTerm(t *testing.T, app *testApp, path, name string, headers map[string]string) map[string]any {
	t.Helper()
	status, payload := app.request(t, http.MethodPost, path, map[string]any{"name": name}, headers)
	if status != http.StatusCreated {
		t.Fatalf("create %s %s: %d %v", path, name, status, payload)
	}
	return payload["data"].(map[string]any)
}

func TestTaxonomySeedCRUDAndArticleProtection(t *testing.T) {
	const legacyRaw = "---\ntitle: 旧文章\npublished: 2025-01-02T03:04:05Z\nupdated: 2025-01-03T04:05:06Z\ncategory: 旧分类\ntags:\n  - Go\n  - 旧标签\ncustom_field: keep-me\n---\n\n正文第一行\n\n- 保持格式\n"
	app := newTestApp(t, func(cfg *config.Config) {
		_ = os.MkdirAll(cfg.ContentDir, 0o755)
		if err := os.WriteFile(filepath.Join(cfg.ContentDir, "legacy.md"), []byte(legacyRaw), 0o644); err != nil {
			panic(err)
		}
	})
	token, csrf := app.login(t)
	auth := map[string]string{"Authorization": "Bearer " + token}
	headers := map[string]string{"Authorization": "Bearer " + token, "X-CSRF-Token": csrf}

	// 首次启动把历史 frontmatter 分类/标签收编进独立注册表。
	categories := listAdminTerms(t, app, "/api/v1/admin/categories", auth)
	tags := listAdminTerms(t, app, "/api/v1/admin/tags", auth)
	legacyCat := findTermByName(t, categories, "旧分类")
	goTag := findTermByName(t, tags, "Go")
	oldTag := findTermByName(t, tags, "旧标签")
	if legacyCat["post_count"].(float64) != 1 || legacyCat["reference_count"].(float64) != 1 {
		t.Fatalf("unexpected seeded counts: %v", legacyCat)
	}

	status, payload := app.request(t, http.MethodGet, "/api/v1/categories", nil, nil)
	if status != http.StatusOK || len(payload["data"].([]any)) != 1 {
		t.Fatalf("public categories should keep aggregated terms: %d %v", status, payload)
	}

	freshTag := createTerm(t, app, "/api/v1/admin/tags", "全新标签", headers)
	_, _ = app.request(t, http.MethodPost, "/api/v1/admin/tags", map[string]any{"slug": "fresh-slug", "name": "全新标签2"}, headers)
	status, _ = app.request(t, http.MethodPost, "/api/v1/admin/tags", map[string]any{"name": "go"}, headers)
	if status != http.StatusConflict {
		t.Fatalf("case-insensitive duplicate tag should return 409, got %d", status)
	}
	status, _ = app.request(t, http.MethodPost, "/api/v1/admin/tags", map[string]any{"name": "坏\n名字"}, headers)
	if status != http.StatusBadRequest {
		t.Fatalf("control character name should return 400, got %d", status)
	}
	status, _ = app.request(t, http.MethodPost, "/api/v1/admin/tags", map[string]any{"name": "路径测试", "slug": "../evil"}, headers)
	if status != http.StatusBadRequest {
		t.Fatalf("unsafe slug should return 400, got %d", status)
	}

	// 新建未使用的标签只出现在后台可选列表，不污染公开标签聚合。
	_, payload = app.request(t, http.MethodGet, "/api/v1/tags", nil, nil)
	for _, raw := range payload["data"].([]any) {
		if raw.(map[string]any)["name"] == "全新标签" {
			t.Fatalf("unused tag should not appear as used public tag")
		}
	}

	// 文章可通过 category_id / tag_ids 选择，后台校验会拒绝任意新名称。
	status, payload = app.request(t, http.MethodPost, "/api/v1/admin/posts", map[string]any{
		"title": "选择已有项", "content": "正文",
		"category_id": termID(legacyCat), "tag_ids": []int64{termID(freshTag), termID(goTag)},
	}, headers)
	if status != http.StatusCreated {
		t.Fatalf("create post with existing ids failed: %d %v", status, payload)
	}
	createdSlug := payload["data"].(map[string]any)["slug"].(string)

	for _, body := range []map[string]any{
		{"title": "非法分类", "content": "正文", "category": "随意分类"},
		{"title": "非法标签", "content": "正文", "tags": []string{"未注册标签"}},
		{"title": "非法标签 ID", "content": "正文", "tag_ids": []int64{999999}},
		{"title": "穿越", "content": "正文", "slug": "../escape"},
	} {
		status, _ = app.request(t, http.MethodPost, "/api/v1/admin/posts", body, headers)
		if status != http.StatusBadRequest {
			t.Fatalf("expected 400 for invalid post payload %v, got %d", body, status)
		}
	}

	// 重命名标签同步更新所有引用文章，并保留自定义 frontmatter、正文与 updated 字段。
	status, payload = app.request(t, http.MethodPut, "/api/v1/admin/tags/"+itoa64(termID(goTag)), map[string]any{"name": "Golang"}, headers)
	if status != http.StatusOK || payload["data"].(map[string]any)["name"] != "Golang" {
		t.Fatalf("rename tag failed: %d %v", status, payload)
	}
	rawAfterRename, err := os.ReadFile(filepath.Join(app.server.cfg.ContentDir, "legacy.md"))
	if err != nil {
		t.Fatal(err)
	}
	text := string(rawAfterRename)
	if !strings.Contains(text, "custom_field: keep-me") || !strings.Contains(text, "正文第一行\n\n- 保持格式") ||
		!strings.Contains(text, "2025-01-03T04:05:06Z") || strings.Contains(text, "- Go\n") {
		t.Fatalf("rename corrupted frontmatter or body:\n%s", text)
	}
	_, payload = app.request(t, http.MethodGet, "/api/v1/posts/"+createdSlug, nil, nil)
	createdTags := payload["data"].(map[string]any)["tags"].([]any)
	if len(createdTags) != 2 || !containsAny(createdTags, "Golang") {
		t.Fatalf("created post tags not renamed: %v", createdTags)
	}
	status, _ = app.request(t, http.MethodPut, "/api/v1/admin/tags/"+itoa64(termID(goTag)), map[string]any{"name": "旧标签"}, headers)
	if status != http.StatusConflict {
		t.Fatalf("rename to existing term should be 409, got %d", status)
	}

	// 删除被引用标签默认返回 409；显式替换后关联迁移到目标标签，正文不变。
	freshPath := "/api/v1/admin/tags/" + itoa64(termID(freshTag))
	status, payload = app.request(t, http.MethodDelete, freshPath, nil, headers)
	if status != http.StatusConflict || payload["data"].(map[string]any)["referenced"] != true {
		t.Fatalf("referenced tag deletion should return 409 with reference data: %d %v", status, payload)
	}
	status, _ = app.request(t, http.MethodDelete, freshPath+"?force=true&replacement="+itoa64(termID(oldTag)), nil, headers)
	if status != http.StatusOK {
		t.Fatalf("replace and delete tag failed: %d", status)
	}
	_, payload = app.request(t, http.MethodGet, "/api/v1/admin/posts/"+createdSlug, nil, auth)
	resultTags := payload["data"].(map[string]any)["tags"].([]any)
	if !containsAny(resultTags, "旧标签") || containsAny(resultTags, "全新标签") {
		t.Fatalf("tag replacement mismatch: %v", resultTags)
	}

	// 草稿和回收站引用同样受保护，替换分类后从回收站恢复也不会带回已删分类。
	for _, item := range []struct {
		slug  string
		draft bool
	}{{"draft-taxonomy-ref", true}, {"trash-taxonomy-ref", false}} {
		_, p := app.request(t, http.MethodPost, "/api/v1/admin/posts", map[string]any{
			"slug": item.slug, "title": "分类引用保护", "content": "正文", "category_id": termID(legacyCat),
			"frontmatter": map[string]any{"draft": item.draft},
		}, headers)
		if p["data"] == nil {
			t.Fatalf("fixture post failed: %v", p)
		}
		if !item.draft {
			app.request(t, http.MethodDelete, "/api/v1/admin/posts/"+item.slug, nil, headers)
		}
	}
	status, payload = app.request(t, http.MethodDelete, "/api/v1/admin/categories/"+itoa64(termID(legacyCat)), nil, headers)
	if status != http.StatusConflict || payload["data"].(map[string]any)["reference_count"].(float64) < 4 {
		t.Fatalf("draft/trash references must count towards protection: %d %v", status, payload)
	}
	replacementCat := createTerm(t, app, "/api/v1/admin/categories", "替代分类", headers)
	status, _ = app.request(t, http.MethodDelete, "/api/v1/admin/categories/"+itoa64(termID(legacyCat))+"?force=true&replacement="+itoa64(termID(replacementCat)), nil, headers)
	if status != http.StatusOK {
		t.Fatalf("delete category with replacement failed: %d", status)
	}
	trashStatus, trashPayload := app.request(t, http.MethodGet, "/api/v1/admin/posts/trash", nil, auth)
	if trashStatus != http.StatusOK {
		t.Fatal("trash list failed")
	}
	for _, raw := range trashPayload["data"].(map[string]any)["items"].([]any) {
		item := raw.(map[string]any)
		if item["category"] != "替代分类" {
			t.Fatalf("trash article category not migrated: %v", item)
		}
		status, _ = app.request(t, http.MethodPost, "/api/v1/admin/posts/"+item["slug"].(string)+"/restore", nil, headers)
		if status != http.StatusOK {
			t.Fatalf("restore after taxonomy replace failed: %d", status)
		}
	}

	// 服务启动后直接放入磁盘的历史文章：部分更新未触碰标签时保留历史值，但拒绝追加新值。
	manualRaw := "---\ntitle: 手工文章\npublished: 2025-01-01T00:00:00Z\ncategory: 磁盘分类\ntags: [磁盘标签]\n---\n\n手工正文\n"
	if err := os.WriteFile(filepath.Join(app.server.cfg.ContentDir, "manual.md"), []byte(manualRaw), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := app.server.content.Load(); err != nil {
		t.Fatal(err)
	}
	status, payload = app.request(t, http.MethodPatch, "/api/v1/admin/posts/manual", map[string]any{"title": "手工文章改标题"}, headers)
	if status != http.StatusOK || payload["data"].(map[string]any)["category"] != "磁盘分类" {
		t.Fatalf("partial update must preserve unregistered legacy values: %d %v", status, payload)
	}
	status, _ = app.request(t, http.MethodPatch, "/api/v1/admin/posts/manual", map[string]any{"tags": []string{"磁盘标签", "新造标签"}}, headers)
	if status != http.StatusBadRequest {
		t.Fatalf("adding a new unregistered tag must fail: %d", status)
	}
}

func TestEncryptedPostRequiresCorrectPassword(t *testing.T) {
	app := newTestApp(t, func(cfg *config.Config) {
		_ = os.MkdirAll(cfg.ContentDir, 0o755)
		raw := "---\ntitle: 加密文章\npublished: 2025-01-01T00:00:00Z\npassword: right-pass\n---\n\n秘密正文\n"
		_ = os.WriteFile(filepath.Join(cfg.ContentDir, "secret.md"), []byte(raw), 0o644)
	})
	_, payload := app.request(t, http.MethodGet, "/api/v1/posts/secret", nil, nil)
	if payload["data"].(map[string]any)["contentRaw"] != "" {
		t.Fatalf("locked post leaked raw content")
	}
	status, _ := app.request(t, http.MethodGet, "/api/v1/posts/secret?unlockKey=wrong", nil, nil)
	if status != http.StatusBadRequest {
		t.Fatalf("wrong password should be rejected, got %d", status)
	}
	_, payload = app.request(t, http.MethodGet, "/api/v1/posts/secret?unlockKey=right-pass", nil, nil)
	if !strings.Contains(payload["data"].(map[string]any)["contentHtml"].(string), "秘密正文") {
		t.Fatalf("correct password should unlock content: %v", payload)
	}
}

func containsAny(values []any, want string) bool {
	for _, raw := range values {
		if s, ok := raw.(string); ok && s == want {
			return true
		}
	}
	return false
}

func itoa64(value int64) string {
	encoded, _ := json.Marshal(value)
	return string(encoded)
}
