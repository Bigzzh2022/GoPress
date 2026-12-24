package content

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
	"unicode"

	"gopkg.in/yaml.v3"
)

var (
	ErrNotFound = errors.New("post not found")
	ErrConflict = errors.New("post slug already exists")
	ErrInvalid  = errors.New("invalid post input")
)

// Frontmatter 与 Firefly 的 Markdown 元数据字段保持一致。
type Frontmatter struct {
	Title       string    `yaml:"title" json:"title"`
	Published   time.Time `yaml:"published" json:"published"`
	Updated     time.Time `yaml:"updated" json:"updated"`
	Description string    `yaml:"description" json:"description"`
	Image       string    `yaml:"image" json:"image"`
	Category    string    `yaml:"category" json:"category"`
	Tags        []string  `yaml:"tags" json:"tags"`
	Pinned      bool      `yaml:"pinned" json:"pinned"`
	Draft       bool      `yaml:"draft" json:"draft"`
	Lang        string    `yaml:"lang" json:"lang"`
	Password    string    `yaml:"password,omitempty" json:"-"`
	Comment     *bool     `yaml:"comment,omitempty" json:"comment,omitempty"`
}

// Post 是加载到内存的一篇文章，Raw 为 Markdown 正文，HTML 为渲染结果。
type Post struct {
	Frontmatter
	Slug        string
	Raw         string
	HTML        string
	WordCount   int
	ReadMinutes int
}

type Link struct {
	Slug  string `json:"slug"`
	Title string `json:"title"`
}

type Filter struct {
	Page         int
	PageSize     int
	Category     string
	Tag          string
	Lang         string
	Status       string // draft / published，空表示不限制
	Pinned       *bool
	Search       string
	Sort         string
	IncludeDraft bool
}

type Manager struct {
	mu       sync.RWMutex
	dir      string
	trashDir string
	renderer *renderer
	posts    map[string]*Post
	order    []string // 已发布文章按时间倒序的 slug 列表
	drafts   []string
	all      []string // 全部 slug（含草稿），按时间倒序
}

func NewManager(dir, trashDir string) (*Manager, error) {
	m := &Manager{
		dir:      dir,
		trashDir: trashDir,
		renderer: newRenderer(),
		posts:    make(map[string]*Post),
	}
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, err
	}
	if err := os.MkdirAll(trashDir, 0o755); err != nil {
		return nil, err
	}
	if err := m.Load(); err != nil {
		return nil, err
	}
	return m, nil
}

// Load 重新扫描内容目录，读取全部 Markdown 并重建内存索引。
func (m *Manager) Load() error {
	entries, err := os.ReadDir(m.dir)
	if err != nil {
		return err
	}
	loaded := make(map[string]*Post, len(entries))
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".md") {
			continue
		}
		slug := strings.TrimSuffix(entry.Name(), ".md")
		body, err := os.ReadFile(filepath.Join(m.dir, entry.Name()))
		if err != nil {
			return err
		}
		post, err := parsePost(slug, string(body), m.renderer)
		if err != nil {
			return fmt.Errorf("parse %s: %w", entry.Name(), err)
		}
		loaded[slug] = post
	}
	slugs := make([]string, 0, len(loaded))
	for slug := range loaded {
		slugs = append(slugs, slug)
	}
	sort.Slice(slugs, func(i, j int) bool { return loaded[slugs[i]].Published.After(loaded[slugs[j]].Published) })

	all := make([]string, 0, len(slugs))
	published := make([]string, 0, len(slugs))
	drafts := make([]string, 0)
	for _, slug := range slugs {
		all = append(all, slug)
		if loaded[slug].Draft {
			drafts = append(drafts, slug)
		} else {
			published = append(published, slug)
		}
	}

	m.mu.Lock()
	m.posts, m.order, m.all, m.drafts = loaded, published, all, drafts
	m.mu.Unlock()
	return nil
}

func parsePost(slug, raw string, r *renderer) (*Post, error) {
	meta, body, err := splitFrontmatter(raw)
	if err != nil {
		return nil, err
	}
	if meta.Title == "" {
		meta.Title = slug
	}
	if meta.Published.IsZero() {
		meta.Published = time.Now()
	}
	if meta.Lang == "" {
		meta.Lang = "zh-CN"
	}
	html, err := r.render(body)
	if err != nil {
		return nil, err
	}
	words, minutes := Stats(body)
	return &Post{
		Frontmatter: meta, Slug: slug, Raw: body, HTML: html,
		WordCount: words, ReadMinutes: minutes,
	}, nil
}

func splitFrontmatter(raw string) (Frontmatter, string, error) {
	normalized := strings.ReplaceAll(raw, "\r\n", "\n")
	if !strings.HasPrefix(normalized, "---\n") {
		return Frontmatter{}, normalized, nil
	}
	rest := normalized[len("---\n"):]
	end := strings.Index(rest, "\n---")
	if end < 0 {
		return Frontmatter{}, "", fmt.Errorf("frontmatter 缺少结束标记")
	}
	head := rest[:end]
	body := rest[end+len("\n---"):]
	body = strings.TrimPrefix(body, "\n")
	var meta Frontmatter
	if err := yaml.Unmarshal([]byte(head), &meta); err != nil {
		return Frontmatter{}, "", err
	}
	for i, tag := range meta.Tags {
		meta.Tags[i] = strings.TrimSpace(tag)
	}
	return meta, body, nil
}

// Get 返回已发布文章的副本。
func (m *Manager) Get(slug string) (Post, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	post, ok := m.posts[slug]
	if !ok || post.Draft {
		return Post{}, ErrNotFound
	}
	return *post, nil
}

// GetAny 返回包含草稿在内的文章副本，供管理接口使用。
func (m *Manager) GetAny(slug string) (Post, error) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	post, ok := m.posts[slug]
	if !ok {
		return Post{}, ErrNotFound
	}
	return *post, nil
}

// List 返回分页结果、总数以及命中项。
func (m *Manager) List(f Filter) ([]Post, int) {
	if f.Page < 1 {
		f.Page = 1
	}
	if f.PageSize < 1 {
		f.PageSize = 20
	}
	if f.PageSize > 100 {
		f.PageSize = 100
	}
	m.mu.RLock()
	defer m.mu.RUnlock()

	slugs := m.order
	if f.IncludeDraft {
		slugs = m.all
	}
	matched := make([]Post, 0, len(slugs))
	for _, slug := range slugs {
		post := m.posts[slug]
		if !f.IncludeDraft && post.Draft {
			continue
		}
		switch f.Status {
		case "draft":
			if !post.Draft {
				continue
			}
		case "published":
			if post.Draft {
				continue
			}
		}
		if f.Category != "" && !strings.EqualFold(post.Category, f.Category) {
			continue
		}
		if f.Tag != "" && !hasTag(post.Tags, f.Tag) {
			continue
		}
		if f.Lang != "" && !strings.EqualFold(post.Lang, f.Lang) {
			continue
		}
		if f.Pinned != nil && post.Pinned != *f.Pinned {
			continue
		}
		if f.Search != "" && !matches(post, f.Search) {
			continue
		}
		matched = append(matched, *post)
	}
	sortPosts(matched, f.Sort)
	total := len(matched)
	start := (f.Page - 1) * f.PageSize
	if start >= total {
		return []Post{}, total
	}
	end := start + f.PageSize
	if end > total {
		end = total
	}
	return matched[start:end], total
}

func sortPosts(posts []Post, mode string) {
	switch mode {
	case "title":
		sort.SliceStable(posts, func(i, j int) bool { return posts[i].Title < posts[j].Title })
	case "updated":
		sort.SliceStable(posts, func(i, j int) bool { return posts[i].Updated.After(posts[j].Updated) })
	default:
		sort.SliceStable(posts, func(i, j int) bool { return posts[i].Published.After(posts[j].Published) })
	}
}

func hasTag(tags []string, want string) bool {
	for _, tag := range tags {
		if strings.EqualFold(tag, want) {
			return true
		}
	}
	return false
}

func matches(post *Post, keyword string) bool {
	keyword = strings.ToLower(keyword)
	return strings.Contains(strings.ToLower(post.Title), keyword) ||
		strings.Contains(strings.ToLower(post.Description), keyword) ||
		strings.Contains(strings.ToLower(post.Raw), keyword)
}

// PrevNext 返回较新与较旧的相邻文章。
func (m *Manager) PrevNext(slug string) (*Link, *Link) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	index := -1
	for i, item := range m.order {
		if item == slug {
			index = i
			break
		}
	}
	if index < 0 {
		return nil, nil
	}
	var prev, next *Link
	if index > 0 {
		post := m.posts[m.order[index-1]]
		prev = &Link{Slug: post.Slug, Title: post.Title}
	}
	if index+1 < len(m.order) {
		post := m.posts[m.order[index+1]]
		next = &Link{Slug: post.Slug, Title: post.Title}
	}
	return prev, next
}

// Related 依据共享标签与相同分类打分，不足时回退到最新文章。
func (m *Manager) Related(slug string, limit int) []Post {
	m.mu.RLock()
	defer m.mu.RUnlock()
	current, ok := m.posts[slug]
	if !ok {
		return []Post{}
	}
	type scored struct {
		post  Post
		score int
	}
	candidates := make([]scored, 0)
	for _, other := range m.order {
		if other == slug {
			continue
		}
		post := m.posts[other]
		score := 0
		if post.Category != "" && post.Category == current.Category {
			score += 3
		}
		for _, tag := range post.Tags {
			if hasTag(current.Tags, tag) {
				score += 2
			}
		}
		if score > 0 {
			candidates = append(candidates, scored{post: *post, score: score})
		}
	}
	sort.SliceStable(candidates, func(i, j int) bool {
		if candidates[i].score != candidates[j].score {
			return candidates[i].score > candidates[j].score
		}
		return candidates[i].post.Published.After(candidates[j].post.Published)
	})
	result := make([]Post, 0, limit)
	for _, item := range candidates {
		if len(result) >= limit {
			break
		}
		result = append(result, item.post)
	}
	if len(result) < limit {
		for _, other := range m.order {
			if len(result) >= limit {
				break
			}
			if other == slug {
				continue
			}
			dup := false
			for _, existing := range result {
				if existing.Slug == other {
					dup = true
					break
				}
			}
			if !dup {
				result = append(result, *m.posts[other])
			}
		}
	}
	return result
}

type Input struct {
	Slug        string      `json:"slug"`
	Title       string      `json:"title"`
	Content     string      `json:"content"`
	Frontmatter Frontmatter `json:"frontmatter"`
}

// Create 写入新的 Markdown 文件并刷新索引。
func (m *Manager) Create(input Input) (Post, error) {
	title := strings.TrimSpace(input.Title)
	if title == "" || strings.TrimSpace(input.Content) == "" {
		return Post{}, ErrInvalid
	}
	slug := strings.TrimSpace(input.Slug)
	if slug == "" {
		slug = Slugify(title)
	}
	if slug == "" {
		return Post{}, ErrInvalid
	}
	if _, err := os.Stat(filepath.Join(m.dir, slug+".md")); err == nil {
		return Post{}, ErrConflict
	}
	meta := input.Frontmatter
	meta.Title = title
	now := time.Now()
	if meta.Published.IsZero() {
		meta.Published = now
	}
	meta.Updated = now
	if meta.Lang == "" {
		meta.Lang = "zh-CN"
	}
	if err := writePost(m.dir, slug, meta, input.Content); err != nil {
		return Post{}, err
	}
	if err := m.Load(); err != nil {
		return Post{}, err
	}
	return m.GetAny(slug)
}

// Update 按 slug 更新文章，支持修改 slug（重命名文件）。
// PatchInput 使用指针字段实现真正的部分更新，未出现的字段保持原值。
type PatchInput struct {
	Slug        *string    `json:"slug"`
	Title       *string    `json:"title"`
	Content     *string    `json:"content"`
	Description *string    `json:"description"`
	Image       *string    `json:"image"`
	Category    *string    `json:"category"`
	Tags        *[]string  `json:"tags"`
	Lang        *string    `json:"lang"`
	Pinned      *bool      `json:"pinned"`
	Draft       *bool      `json:"draft"`
	Published   *time.Time `json:"published"`
}

func (m *Manager) Update(slug string, input PatchInput) (Post, error) {
	current, err := m.GetAny(slug)
	if err != nil {
		return Post{}, err
	}
	meta := current.Frontmatter
	if input.Title != nil && strings.TrimSpace(*input.Title) != "" {
		meta.Title = strings.TrimSpace(*input.Title)
	}
	if input.Description != nil {
		meta.Description = *input.Description
	}
	if input.Image != nil {
		meta.Image = *input.Image
	}
	if input.Category != nil {
		meta.Category = *input.Category
	}
	if input.Tags != nil {
		meta.Tags = *input.Tags
	}
	if input.Lang != nil && *input.Lang != "" {
		meta.Lang = *input.Lang
	}
	if input.Pinned != nil {
		meta.Pinned = *input.Pinned
	}
	if input.Draft != nil {
		meta.Draft = *input.Draft
	}
	if input.Published != nil && !input.Published.IsZero() {
		meta.Published = *input.Published
	}
	meta.Updated = time.Now()

	body := current.Raw
	if input.Content != nil && strings.TrimSpace(*input.Content) != "" {
		body = *input.Content
	}
	nextSlug := slug
	if input.Slug != nil && strings.TrimSpace(*input.Slug) != "" {
		nextSlug = strings.TrimSpace(*input.Slug)
	}
	if nextSlug != slug {
		if _, err := os.Stat(filepath.Join(m.dir, nextSlug+".md")); err == nil {
			return Post{}, ErrConflict
		}
	}
	if err := writePost(m.dir, nextSlug, meta, body); err != nil {
		return Post{}, err
	}
	if nextSlug != slug {
		if err := os.Remove(filepath.Join(m.dir, slug+".md")); err != nil {
			return Post{}, err
		}
	}
	if err := m.Load(); err != nil {
		return Post{}, err
	}
	return m.GetAny(nextSlug)
}

// Delete 把文章移入回收站，保留 frontmatter 与正文。
func (m *Manager) Delete(slug string) error {
	post, err := m.GetAny(slug)
	if err != nil {
		return err
	}
	target := filepath.Join(m.trashDir, slug+".md")
	if err := writePost(m.trashDir, slug, post.Frontmatter, post.Raw); err != nil {
		return err
	}
	if err := os.Remove(filepath.Join(m.dir, slug+".md")); err != nil {
		return err
	}
	_ = target
	return m.Load()
}

// Restore 把文章从回收站移回内容目录。
func (m *Manager) Restore(slug string) (Post, error) {
	source := filepath.Join(m.trashDir, slug+".md")
	body, err := os.ReadFile(source)
	if err != nil {
		return Post{}, ErrNotFound
	}
	if err := os.WriteFile(filepath.Join(m.dir, slug+".md"), body, 0o644); err != nil {
		return Post{}, err
	}
	if err := os.Remove(source); err != nil {
		return Post{}, err
	}
	if err := m.Load(); err != nil {
		return Post{}, err
	}
	return m.GetAny(slug)
}

// Trash 返回回收站中的文章列表。
func (m *Manager) Trash() ([]Post, error) {
	entries, err := os.ReadDir(m.trashDir)
	if err != nil {
		return nil, err
	}
	items := make([]Post, 0)
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".md") {
			continue
		}
		slug := strings.TrimSuffix(entry.Name(), ".md")
		body, err := os.ReadFile(filepath.Join(m.trashDir, entry.Name()))
		if err != nil {
			return nil, err
		}
		post, err := parsePost(slug, string(body), m.renderer)
		if err != nil {
			continue
		}
		items = append(items, *post)
	}
	sort.SliceStable(items, func(i, j int) bool { return items[i].Updated.After(items[j].Updated) })
	return items, nil
}

// Stats 汇总站点文章、分类、标签与总字数。
func (m *Manager) Stats() (posts, categories, tags, words int) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	catSet := map[string]struct{}{}
	tagSet := map[string]struct{}{}
	for _, slug := range m.order {
		post := m.posts[slug]
		posts++
		words += post.WordCount
		if post.Category != "" {
			catSet[post.Category] = struct{}{}
		}
		for _, tag := range post.Tags {
			tagSet[tag] = struct{}{}
		}
	}
	return posts, len(catSet), len(tagSet), words
}

// LastUpdated 返回最近一篇已发布文章的更新时间。
func (m *Manager) LastUpdated() time.Time {
	m.mu.RLock()
	defer m.mu.RUnlock()
	if len(m.order) == 0 {
		return time.Time{}
	}
	return m.posts[m.order[0]].Published
}

// Tags 与 Categories 聚合计数，供分类/标签页使用。
type Term struct {
	Name  string `json:"name"`
	Count int    `json:"count"`
	URL   string `json:"url"`
}

func (m *Manager) Tags() []Term {
	m.mu.RLock()
	defer m.mu.RUnlock()
	counts := map[string]int{}
	for _, slug := range m.order {
		for _, tag := range m.posts[slug].Tags {
			counts[tag]++
		}
	}
	terms := make([]Term, 0, len(counts))
	for name, count := range counts {
		terms = append(terms, Term{Name: name, Count: count, URL: "/tags/" + Slugify(name) + "/"})
	}
	sort.Slice(terms, func(i, j int) bool { return terms[i].Name < terms[j].Name })
	return terms
}

func (m *Manager) Categories() []Term {
	m.mu.RLock()
	defer m.mu.RUnlock()
	counts := map[string]int{}
	for _, slug := range m.order {
		if post := m.posts[slug]; post.Category != "" {
			counts[post.Category]++
		}
	}
	terms := make([]Term, 0, len(counts))
	for name, count := range counts {
		terms = append(terms, Term{Name: name, Count: count, URL: "/categories/" + Slugify(name) + "/"})
	}
	sort.Slice(terms, func(i, j int) bool { return terms[i].Count > terms[j].Count })
	return terms
}

// SearchDocs 提供给 Bleve 建索引的轻量文档。
type SearchDoc struct {
	Slug        string
	Title       string
	Description string
	Content     string
	Tags        []string
	Category    string
}

func (m *Manager) SearchDocs() []SearchDoc {
	m.mu.RLock()
	defer m.mu.RUnlock()
	docs := make([]SearchDoc, 0, len(m.order))
	for _, slug := range m.order {
		post := m.posts[slug]
		docs = append(docs, SearchDoc{
			Slug: post.Slug, Title: post.Title, Description: post.Description,
			Content: post.Raw, Tags: post.Tags, Category: post.Category,
		})
	}
	return docs
}

// DraftCount 返回草稿数量。
func (m *Manager) DraftCount() int {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return len(m.drafts)
}

// References 找出正文或封面引用了指定 URL 的文章 slug。
func (m *Manager) References(url string) []string {
	if url == "" {
		return nil
	}
	m.mu.RLock()
	defer m.mu.RUnlock()
	hits := make([]string, 0)
	for _, slug := range m.all {
		post := m.posts[slug]
		if strings.Contains(post.Raw, url) || strings.Contains(post.Image, url) {
			hits = append(hits, slug)
		}
	}
	return hits
}

// Render 渲染任意 Markdown 片段，供留言板等非文章内容复用。
func (m *Manager) Render(raw string) (string, error) {
	return m.renderer.render(raw)
}

func writePost(dir, slug string, meta Frontmatter, body string) error {
	head, err := yaml.Marshal(meta)
	if err != nil {
		return err
	}
	content := "---\n" + string(head) + "---\n\n" + strings.TrimLeft(body, "\n")
	return os.WriteFile(filepath.Join(dir, slug+".md"), []byte(content), 0o644)
}

// Stats 估算阅读长度：中文按 400 字/分钟，拉丁词按 220 词/分钟。
func Stats(raw string) (words int, minutes int) {
	plain := stripCode(raw)
	chinese, latin := 0, 0
	inWord := false
	for _, r := range plain {
		switch {
		case unicode.Is(unicode.Han, r):
			chinese++
			inWord = false
		case unicode.IsLetter(r) || unicode.IsDigit(r):
			if !inWord {
				latin++
				inWord = true
			}
		default:
			inWord = false
		}
	}
	words = chinese + latin
	if words == 0 {
		return 0, 0
	}
	total := float64(chinese)/400 + float64(latin)/220
	minutes = int(total)
	if total > float64(minutes) {
		minutes++
	}
	if minutes < 1 {
		minutes = 1
	}
	return words, minutes
}

func stripCode(raw string) string {
	var out strings.Builder
	inFence := false
	for _, line := range strings.Split(raw, "\n") {
		if strings.HasPrefix(strings.TrimSpace(line), "```") {
			inFence = !inFence
			continue
		}
		if inFence {
			continue
		}
		out.WriteString(strings.ReplaceAll(line, "`", " "))
		out.WriteString("\n")
	}
	return out.String()
}
