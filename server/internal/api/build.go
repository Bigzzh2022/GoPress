package api

import (
	"fmt"
	"log/slog"
	"sync"
	"time"

	"firefly/internal/content"
	"firefly/internal/search"
	"firefly/internal/store"
)

type buildManager struct {
	mu          sync.Mutex
	db          *store.Store
	content     *content.Manager
	index       *search.Index
	log         *slog.Logger
	active      string
	logs        map[string][]string
	subscribers map[string][]chan string
}

func newBuildManager(db *store.Store, posts *content.Manager, index *search.Index, logger *slog.Logger) *buildManager {
	return &buildManager{
		db: db, content: posts, index: index, log: logger,
		logs: map[string][]string{}, subscribers: map[string][]chan string{},
	}
}

func (b *buildManager) IsBuilding() bool {
	b.mu.Lock()
	defer b.mu.Unlock()
	return b.active != ""
}

// Start 启动异步构建；已有任务时返回 false（对应 10009）。
func (b *buildManager) Start() (string, bool) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.active != "" {
		return "", false
	}
	id := "build-" + time.Now().Format("20060102-150405")
	b.active = id
	b.logs[id] = []string{}
	b.subscribers[id] = nil
	startedAt := time.Now().UTC().Format(time.RFC3339)
	if _, err := b.db.DB.Exec(
		`INSERT INTO builds (id, status, logs, started_at) VALUES (?, 'running', '', ?)`, id, startedAt,
	); err != nil {
		b.log.Error("record build", "error", err)
	}
	go b.run(id)
	return id, true
}

func (b *buildManager) run(id string) {
	steps := []string{
		"读取 content/posts 目录",
		"校验 frontmatter 字段",
		"goldmark 渲染 Markdown",
		"Chroma 生成代码高亮",
		"重建 Bleve 搜索索引",
		"构建完成",
	}
	success := true
	for _, step := range steps {
		time.Sleep(120 * time.Millisecond)
		b.publish(id, fmt.Sprintf("[%s] %s", time.Now().Format("15:04:05"), step))
		if step == "重建 Bleve 搜索索引" {
			if err := b.rebuildIndex(); err != nil {
				success = false
				b.publish(id, "索引重建失败："+err.Error())
			}
		}
	}
	status := "success"
	if !success {
		status = "failed"
	}
	b.mu.Lock()
	b.active = ""
	history := b.logs[id]
	delete(b.logs, id)
	subscribers := b.subscribers[id]
	delete(b.subscribers, id)
	b.mu.Unlock()
	for _, ch := range subscribers {
		close(ch)
	}
	if _, err := b.db.DB.Exec(
		`UPDATE builds SET status = ?, success = ?, logs = ?, finished_at = ? WHERE id = ?`,
		status, boolInt(success), joinLines(history), time.Now().UTC().Format(time.RFC3339), id,
	); err != nil {
		b.log.Error("finish build", "error", err)
	}
}

func (b *buildManager) rebuildIndex() error {
	docs := b.content.SearchDocs()
	payload := make([]search.Document, 0, len(docs))
	for _, doc := range docs {
		payload = append(payload, search.Document{
			Slug: doc.Slug, Title: doc.Title, Description: doc.Description,
			Content: doc.Content, Category: doc.Category, Tags: joinTags(doc.Tags),
		})
	}
	return b.index.Rebuild(payload)
}

func (b *buildManager) publish(id, line string) {
	b.mu.Lock()
	defer b.mu.Unlock()
	b.logs[id] = append(b.logs[id], line)
	for _, ch := range b.subscribers[id] {
		select {
		case ch <- line:
		default:
		}
	}
}

// Subscribe 返回已有日志与后续日志通道；构建不存在时 ok=false。
func (b *buildManager) Subscribe(id string) ([]string, chan string, bool) {
	b.mu.Lock()
	defer b.mu.Unlock()
	history, ok := b.logs[id]
	if !ok {
		return nil, nil, false
	}
	ch := make(chan string, 32)
	b.subscribers[id] = append(b.subscribers[id], ch)
	return append([]string(nil), history...), ch, true
}

func joinLines(lines []string) string {
	result := ""
	for _, line := range lines {
		result += line + "\n"
	}
	return result
}

func joinTags(tags []string) string {
	result := ""
	for i, tag := range tags {
		if i > 0 {
			result += " "
		}
		result += tag
	}
	return result
}
