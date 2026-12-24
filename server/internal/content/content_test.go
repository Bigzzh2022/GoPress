package content

import (
	"os"
	"path/filepath"
	"testing"
)

func newTestManager(t *testing.T) *Manager {
	t.Helper()
	root := t.TempDir()
	manager, err := NewManager(filepath.Join(root, "posts"), filepath.Join(root, "trash"))
	if err != nil {
		t.Fatalf("new manager: %v", err)
	}
	return manager
}

func TestSlugifyConvertsChinese(t *testing.T) {
	if got := Slugify("我的第一篇文章"); got != "wo-de-di-yi-pian-wen-zhang" {
		t.Fatalf("unexpected slug: %s", got)
	}
	if got := Slugify("Hello, Go World!"); got != "hello-go-world" {
		t.Fatalf("unexpected latin slug: %s", got)
	}
}

func TestStatsSkipsCodeBlocks(t *testing.T) {
	words, minutes := Stats("这是一段中文。\n\n```go\nfmt.Println(\"hi\")\n```\n")
	if words != 6 {
		t.Fatalf("expected 6 words, got %d", words)
	}
	if minutes != 1 {
		t.Fatalf("expected 1 minute, got %d", minutes)
	}
}

func TestCreateUpdateDeleteRestore(t *testing.T) {
	manager := newTestManager(t)
	post, err := manager.Create(Input{
		Title:   "测试文章",
		Content: "## 正文\n\n这是一段内容。",
		Frontmatter: Frontmatter{
			Category: "技术",
			Tags:     []string{"Go", "测试"},
		},
	})
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if post.Slug != "ce-shi-wen-zhang" {
		t.Fatalf("expected pinyin slug, got %s", post.Slug)
	}
	if post.Draft {
		t.Fatal("expected published post")
	}

	title := "更新后的标题"
	body := "新的正文"
	updated, err := manager.Update(post.Slug, PatchInput{Title: &title, Content: &body})
	if err != nil {
		t.Fatalf("update: %v", err)
	}
	if updated.Title != "更新后的标题" {
		t.Fatalf("title not updated: %s", updated.Title)
	}

	if err := manager.Delete(post.Slug); err != nil {
		t.Fatalf("delete: %v", err)
	}
	if _, err := manager.Get(post.Slug); err != ErrNotFound {
		t.Fatalf("expected ErrNotFound after delete, got %v", err)
	}
	trash, err := manager.Trash()
	if err != nil || len(trash) != 1 {
		t.Fatalf("expected one trashed post, got %d (%v)", len(trash), err)
	}

	if _, err := manager.Restore(post.Slug); err != nil {
		t.Fatalf("restore: %v", err)
	}
	if _, err := manager.Get(post.Slug); err != nil {
		t.Fatalf("restored post missing: %v", err)
	}
}

func TestDraftHiddenFromPublicList(t *testing.T) {
	manager := newTestManager(t)
	if _, err := manager.Create(Input{
		Title: "草稿", Content: "内容", Frontmatter: Frontmatter{Draft: true},
	}); err != nil {
		t.Fatalf("create draft: %v", err)
	}
	items, total := manager.List(Filter{Page: 1, PageSize: 10})
	if total != 0 || len(items) != 0 {
		t.Fatalf("expected draft hidden, got %d", total)
	}
	items, total = manager.List(Filter{Page: 1, PageSize: 10, IncludeDraft: true})
	if total != 1 || len(items) != 1 {
		t.Fatalf("expected draft visible for admin, got %d", total)
	}
}

func TestFrontmatterRoundTrip(t *testing.T) {
	manager := newTestManager(t)
	if _, err := manager.Create(Input{
		Title: "往返测试", Content: "正文",
		Frontmatter: Frontmatter{Category: "生活", Tags: []string{"随笔"}, Pinned: true},
	}); err != nil {
		t.Fatalf("create: %v", err)
	}
	entries, err := os.ReadDir(manager.dir)
	if err != nil || len(entries) != 1 {
		t.Fatalf("expected one file, got %d", len(entries))
	}
	loaded, err := manager.GetAny("wang-fan-ce-shi")
	if err != nil {
		t.Fatalf("reload: %v", err)
	}
	if loaded.Category != "生活" || !loaded.Pinned {
		t.Fatalf("frontmatter lost: %+v", loaded.Frontmatter)
	}
}
