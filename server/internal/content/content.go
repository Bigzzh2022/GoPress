package content

import (
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"
	"unicode"
	"unicode/utf8"

	"gopkg.in/yaml.v3"
)

var (
	ErrNotFound    = errors.New("post not found")
	ErrConflict    = errors.New("post slug already exists")
	ErrInvalid     = errors.New("invalid post input")
	ErrInvalidSlug = errors.New("invalid slug")
	slugPattern    = regexp.MustCompile(`^[a-z0-9][a-z0-9-]{0,119}$`)
)

// TaxonomyError 表示文章引用了未注册或非法的标签/分类，可直接返回给管理员。
type TaxonomyError struct {
	Message string
}

func (e *TaxonomyError) Error() string { return e.Message }

// ValidateSlug 防止路径穿越并保证文件名与 URL 行为稳定。
func ValidateSlug(slug string) error {
	if !slugPattern.MatchString(slug) {
		return ErrInvalidSlug
	}
	return nil
}

// Frontmatter 与 Firefly 的 Markdown 元数据字段保持一致。
type Frontmatter struct {
	Title        string    `yaml:"title" json:"title"`
	Published    time.Time `yaml:"published" json:"published"`
	Updated      time.Time `yaml:"updated" json:"updated"`
	Description  string    `yaml:"description" json:"description"`
	Image        string    `yaml:"image" json:"image"`
	Category     string    `yaml:"category" json:"category"`
	Tags         []string  `yaml:"tags" json:"tags"`
	Pinned       bool      `yaml:"pinned" json:"pinned"`
	Draft        bool      `yaml:"draft" json:"draft"`
	Lang         string    `yaml:"lang" json:"lang"`
	Password     string    `yaml:"password,omitempty" json:"-"`
	PasswordHint string    `yaml:"passwordHint,omitempty" json:"passwordHint,omitempty"`
	Author       string    `yaml:"author,omitempty" json:"author,omitempty"`
	LicenseName  string    `yaml:"licenseName,omitempty" json:"licenseName,omitempty"`
	LicenseUrl   string    `yaml:"licenseUrl,omitempty" json:"licenseUrl,omitempty"`
	SourceLink   string    `yaml:"sourceLink,omitempty" json:"sourceLink,omitempty"`
	Series       string    `yaml:"series,omitempty" json:"series,omitempty"`
	SeriesOrder  *int      `yaml:"seriesOrder,omitempty" json:"seriesOrder,omitempty"`
	Comment      *bool     `yaml:"comment,omitempty" json:"comment,omitempty"`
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
	Series       string
	Sort         string
	IncludeDraft bool
}

type Manager struct {
	opMu     sync.Mutex // 串行化文件写入、移动与批量分类/标签改写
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
	meta.Category = strings.TrimSpace(meta.Category)
	meta.Tags = normalizeTags(meta.Tags)
	return meta, body, nil
}

// Get 返回已发布文章的副本。
func (m *Manager) Get(slug string) (Post, error) {
	if err := ValidateSlug(slug); err != nil {
		return Post{}, ErrNotFound
	}
	m.mu.RLock()
	defer m.mu.RUnlock()
	post, ok := m.posts[slug]
	if !ok || !isPublicPost(post, time.Now()) {
		return Post{}, ErrNotFound
	}
	return *post, nil
}

// GetAny 返回包含草稿在内的文章副本，供管理接口使用。
func (m *Manager) GetAny(slug string) (Post, error) {
	if err := ValidateSlug(slug); err != nil {
		return Post{}, ErrNotFound
	}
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
	now := time.Now()
	for _, slug := range slugs {
		post := m.posts[slug]
		if !f.IncludeDraft && !isPublicPost(post, now) {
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
		if f.Category != "" && !matchesTerm(post.Category, f.Category) {
			continue
		}
		if f.Tag != "" && !hasTagSlug(post.Tags, f.Tag) {
			continue
		}
		if f.Lang != "" && !strings.EqualFold(post.Lang, f.Lang) {
			continue
		}
		if f.Series != "" && post.Series != f.Series {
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

func isPublicPost(post *Post, now time.Time) bool {
	return post != nil && !post.Draft && !post.Published.After(now)
}

func matchesTerm(value, want string) bool {
	return strings.EqualFold(value, want) || (Slugify(value) != "" && Slugify(value) == strings.ToLower(strings.TrimSpace(want)))
}

func hasTagSlug(tags []string, want string) bool {
	for _, tag := range tags {
		if matchesTerm(tag, want) {
			return true
		}
	}
	return false
}

func normalizeTags(tags []string) []string {
	result := make([]string, 0, len(tags))
	for _, tag := range tags {
		tag = strings.TrimSpace(tag)
		if tag == "" {
			continue
		}
		exists := false
		for _, existing := range result {
			if strings.EqualFold(existing, tag) {
				exists = true
				break
			}
		}
		if !exists {
			result = append(result, tag)
		}
	}
	return result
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
	now := time.Now()
	visible := make([]string, 0, len(m.order))
	index := -1
	for _, item := range m.order {
		if isPublicPost(m.posts[item], now) {
			if item == slug {
				index = len(visible)
			}
			visible = append(visible, item)
		}
	}
	if index < 0 {
		return nil, nil
	}
	var prev, next *Link
	if index > 0 {
		post := m.posts[visible[index-1]]
		prev = &Link{Slug: post.Slug, Title: post.Title}
	}
	if index+1 < len(visible) {
		post := m.posts[visible[index+1]]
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
	now := time.Now()
	for _, other := range m.order {
		if other == slug || !isPublicPost(m.posts[other], now) {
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
			if other == slug || !isPublicPost(m.posts[other], now) {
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
	m.opMu.Lock()
	defer m.opMu.Unlock()

	title := strings.TrimSpace(input.Title)
	if title == "" || strings.TrimSpace(input.Content) == "" || utf8.RuneCountInString(title) > 120 {
		return Post{}, ErrInvalid
	}
	slug := strings.TrimSpace(input.Slug)
	if slug == "" {
		slug = Slugify(title)
	}
	if err := ValidateSlug(slug); err != nil {
		return Post{}, err
	}
	if _, err := os.Stat(filepath.Join(m.dir, slug+".md")); err == nil {
		return Post{}, ErrConflict
	}
	meta := input.Frontmatter
	meta.Title = title
	meta.Category = strings.TrimSpace(meta.Category)
	meta.Tags = normalizeTags(meta.Tags)
	meta.Password = strings.TrimSpace(meta.Password)
	meta.PasswordHint = strings.TrimSpace(meta.PasswordHint)
	meta.Author = strings.TrimSpace(meta.Author)
	meta.Series = strings.TrimSpace(meta.Series)
	if meta.Series == "" {
		meta.SeriesOrder = nil
	}
	if err := validateExtendedMeta(meta); err != nil {
		return Post{}, err
	}
	now := time.Now()
	if meta.Published.IsZero() {
		meta.Published = now
	}
	meta.Updated = now
	if meta.Lang == "" {
		meta.Lang = "zh-CN"
	}
	if err := writePost(filepath.Join(m.dir, slug+".md"), "", meta, input.Content); err != nil {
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
	Slug             *string    `json:"slug"`
	Title            *string    `json:"title"`
	Content          *string    `json:"content"`
	Description      *string    `json:"description"`
	Image            *string    `json:"image"`
	Category         *string    `json:"category"`
	Tags             *[]string  `json:"tags"`
	Lang             *string    `json:"lang"`
	Pinned           *bool      `json:"pinned"`
	Draft            *bool      `json:"draft"`
	Published        *time.Time `json:"published"`
	Password         *string    `json:"password"`
	PasswordHint     *string    `json:"passwordHint"`
	Author           *string    `json:"author"`
	LicenseName      *string    `json:"licenseName"`
	LicenseUrl       *string    `json:"licenseUrl"`
	SourceLink       *string    `json:"sourceLink"`
	Series           *string    `json:"series"`
	SeriesOrder      *int       `json:"seriesOrder"`
	ClearSeriesOrder bool       `json:"clearSeriesOrder"`
}

func (m *Manager) Update(slug string, input PatchInput) (Post, error) {
	m.opMu.Lock()
	defer m.opMu.Unlock()

	current, err := m.GetAny(slug)
	if err != nil {
		return Post{}, err
	}
	meta := current.Frontmatter
	if input.Title != nil {
		title := strings.TrimSpace(*input.Title)
		if title == "" || utf8.RuneCountInString(title) > 120 {
			return Post{}, ErrInvalid
		}
		meta.Title = title
	}
	if input.Description != nil {
		meta.Description = *input.Description
	}
	if input.Image != nil {
		meta.Image = *input.Image
	}
	if input.Category != nil {
		meta.Category = strings.TrimSpace(*input.Category)
	}
	if input.Tags != nil {
		meta.Tags = normalizeTags(*input.Tags)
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
	if input.Password != nil {
		meta.Password = strings.TrimSpace(*input.Password)
	}
	if input.PasswordHint != nil {
		meta.PasswordHint = strings.TrimSpace(*input.PasswordHint)
	}
	if input.Author != nil {
		meta.Author = strings.TrimSpace(*input.Author)
	}
	if input.LicenseName != nil {
		meta.LicenseName = strings.TrimSpace(*input.LicenseName)
	}
	if input.LicenseUrl != nil {
		meta.LicenseUrl = strings.TrimSpace(*input.LicenseUrl)
	}
	if input.SourceLink != nil {
		meta.SourceLink = strings.TrimSpace(*input.SourceLink)
	}
	if input.Series != nil {
		meta.Series = strings.TrimSpace(*input.Series)
	}
	if input.ClearSeriesOrder || meta.Series == "" {
		meta.SeriesOrder = nil
	}
	if input.SeriesOrder != nil {
		meta.SeriesOrder = input.SeriesOrder
	}
	if err := validateExtendedMeta(meta); err != nil {
		return Post{}, err
	}
	meta.Updated = time.Now()

	body := current.Raw
	if input.Content != nil {
		if strings.TrimSpace(*input.Content) == "" {
			return Post{}, ErrInvalid
		}
		body = *input.Content
	}
	nextSlug := slug
	if input.Slug != nil {
		nextSlug = strings.TrimSpace(*input.Slug)
		if err := ValidateSlug(nextSlug); err != nil {
			return Post{}, err
		}
	}
	sourcePath := filepath.Join(m.dir, slug+".md")
	targetPath := filepath.Join(m.dir, nextSlug+".md")
	if nextSlug != slug {
		if _, err := os.Stat(targetPath); err == nil {
			return Post{}, ErrConflict
		}
	}
	if err := writePost(targetPath, sourcePath, meta, body); err != nil {
		return Post{}, err
	}
	if nextSlug != slug {
		if err := os.Remove(sourcePath); err != nil {
			_ = os.Remove(targetPath)
			return Post{}, err
		}
	}
	if err := m.Load(); err != nil {
		return Post{}, err
	}
	return m.GetAny(nextSlug)
}

// Delete 把文章移入回收站，保留原始文件字节（包括自定义 frontmatter 与格式）。
func (m *Manager) Delete(slug string) error {
	m.opMu.Lock()
	defer m.opMu.Unlock()
	if err := ValidateSlug(slug); err != nil {
		return ErrNotFound
	}
	if _, err := m.GetAny(slug); err != nil {
		return err
	}
	source := filepath.Join(m.dir, slug+".md")
	target := filepath.Join(m.trashDir, slug+".md")
	if err := moveFile(source, target); err != nil {
		return err
	}
	return m.Load()
}

// Restore 把文章从回收站移回内容目录，不覆盖同名文章。
func (m *Manager) Restore(slug string) (Post, error) {
	m.opMu.Lock()
	defer m.opMu.Unlock()
	if err := ValidateSlug(slug); err != nil {
		return Post{}, ErrNotFound
	}
	source := filepath.Join(m.trashDir, slug+".md")
	target := filepath.Join(m.dir, slug+".md")
	if _, err := os.Stat(source); err != nil {
		return Post{}, ErrNotFound
	}
	if _, err := os.Stat(target); err == nil {
		return Post{}, ErrConflict
	}
	if err := moveFile(source, target); err != nil {
		return Post{}, err
	}
	if err := m.Load(); err != nil {
		return Post{}, err
	}
	return m.GetAny(slug)
}

func moveFile(source, target string) error {
	if _, err := os.Stat(target); err == nil {
		return ErrConflict
	}
	if err := os.Rename(source, target); err == nil {
		return nil
	}
	data, err := os.ReadFile(source)
	if err != nil {
		return err
	}
	if err := atomicWriteFile(target, data); err != nil {
		return err
	}
	return os.Remove(source)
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

// Stats 汇总公开可见（已发布且已到发布时间）的文章、分类、标签与总字数。
func (m *Manager) Stats() (posts, categories, tags, words int) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	now := time.Now()
	catSet := map[string]struct{}{}
	tagSet := map[string]struct{}{}
	for _, slug := range m.order {
		post := m.posts[slug]
		if !isPublicPost(post, now) {
			continue
		}
		posts++
		words += post.WordCount
		if post.Category != "" {
			catSet[strings.ToLower(post.Category)] = struct{}{}
		}
		for _, tag := range normalizeTags(post.Tags) {
			tagSet[strings.ToLower(tag)] = struct{}{}
		}
	}
	return posts, len(catSet), len(tagSet), words
}

// TotalCount 返回未进入回收站的全部文章数（含草稿与定时文章）。
func (m *Manager) TotalCount() int {
	m.mu.RLock()
	defer m.mu.RUnlock()
	return len(m.all)
}

// LastUpdated 返回最近一篇公开文章的发布时间。
func (m *Manager) LastUpdated() time.Time {
	m.mu.RLock()
	defer m.mu.RUnlock()
	now := time.Now()
	var latest time.Time
	for _, slug := range m.order {
		post := m.posts[slug]
		if isPublicPost(post, now) && post.Published.After(latest) {
			latest = post.Published
		}
	}
	return latest
}

// Term 是公开接口沿用的分类/标签聚合结构。
type Term struct {
	Name  string `json:"name"`
	Count int    `json:"count"`
	URL   string `json:"url"`
}

func (m *Manager) Tags() []Term {
	m.mu.RLock()
	defer m.mu.RUnlock()
	now := time.Now()
	counts := map[string]int{}
	names := map[string]string{}
	for _, slug := range m.order {
		post := m.posts[slug]
		if !isPublicPost(post, now) {
			continue
		}
		for _, tag := range normalizeTags(post.Tags) {
			key := strings.ToLower(tag)
			names[key] = tag
			counts[key]++
		}
	}
	terms := make([]Term, 0, len(counts))
	for key, count := range counts {
		name := names[key]
		terms = append(terms, Term{Name: name, Count: count, URL: "/tags/" + Slugify(name) + "/"})
	}
	sort.Slice(terms, func(i, j int) bool { return terms[i].Name < terms[j].Name })
	return terms
}

func (m *Manager) Categories() []Term {
	m.mu.RLock()
	defer m.mu.RUnlock()
	now := time.Now()
	counts := map[string]int{}
	names := map[string]string{}
	for _, slug := range m.order {
		post := m.posts[slug]
		if !isPublicPost(post, now) || post.Category == "" {
			continue
		}
		key := strings.ToLower(post.Category)
		names[key] = post.Category
		counts[key]++
	}
	terms := make([]Term, 0, len(counts))
	for key, count := range counts {
		name := names[key]
		terms = append(terms, Term{Name: name, Count: count, URL: "/categories/" + Slugify(name) + "/"})
	}
	sort.Slice(terms, func(i, j int) bool {
		return terms[i].Count > terms[j].Count || (terms[i].Count == terms[j].Count && terms[i].Name < terms[j].Name)
	})
	return terms
}

func hasTag(tags []string, want string) bool {
	for _, tag := range tags {
		if strings.EqualFold(tag, want) {
			return true
		}
	}
	return false
}

// SearchDoc 是提供给 Bleve 建索引的轻量文档。
type SearchDoc struct {
	Slug        string
	Title       string
	Description string
	Content     string
	Tags        []string
	Category    string
}

// SearchDocs 提供给 Bleve 建索引的文档；定时文章可预先索引，查询时按发布时间过滤。
func (m *Manager) SearchDocs() []SearchDoc {
	m.mu.RLock()
	defer m.mu.RUnlock()
	docs := make([]SearchDoc, 0, len(m.all))
	for _, slug := range m.all {
		post := m.posts[slug]
		if post.Draft || post.Password != "" {
			continue
		}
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

// writePost 合并保留原文件中的自定义 frontmatter 字段，并原子替换目标文件。
func writePost(targetPath, sourcePath string, meta Frontmatter, body string) error {
	fields := map[string]any{}
	if sourcePath != "" {
		if raw, err := os.ReadFile(sourcePath); err == nil {
			if existing, _, _, splitErr := splitRawDocument(raw); splitErr == nil && existing != nil {
				fields = existing
			}
		}
	}
	encodedMeta, err := yaml.Marshal(meta)
	if err != nil {
		return err
	}
	var metaMap map[string]any
	if err := yaml.Unmarshal(encodedMeta, &metaMap); err != nil {
		return err
	}
	for key, value := range metaMap {
		fields[key] = value
	}
	if _, exists := fields["comment"]; !exists && meta.Comment == nil {
		delete(fields, "comment")
	}
	if meta.Password == "" {
		delete(fields, "password")
	}
	for key, empty := range map[string]bool{
		"passwordHint": meta.PasswordHint == "",
		"author":       meta.Author == "",
		"licenseName":  meta.LicenseName == "",
		"licenseUrl":   meta.LicenseUrl == "",
		"sourceLink":   meta.SourceLink == "",
		"series":       meta.Series == "",
		"seriesOrder":  meta.SeriesOrder == nil,
	} {
		if empty {
			delete(fields, key)
		}
	}
	head, err := yaml.Marshal(fields)
	if err != nil {
		return err
	}
	content := "---\n" + string(head) + "---\n\n" + strings.TrimLeft(strings.ReplaceAll(body, "\r\n", "\n"), "\n")
	return atomicWriteFile(targetPath, []byte(content))
}

// splitRawDocument 拆出 frontmatter map、正文原始后缀及完整正文文本，不重排正文空行。
func splitRawDocument(raw []byte) (map[string]any, string, string, error) {
	text := string(raw)
	if !strings.HasPrefix(text, "---\n") && !strings.HasPrefix(text, "---\r\n") {
		return map[string]any{}, text, text, nil
	}
	firstEnd := strings.IndexByte(text, '\n')
	restStart := firstEnd + 1
	for pos := restStart; pos <= len(text); {
		next := strings.IndexByte(text[pos:], '\n')
		lineEnd := len(text)
		nextPos := len(text)
		if next >= 0 {
			lineEnd = pos + next
			nextPos = lineEnd + 1
		}
		line := strings.TrimSuffix(text[pos:lineEnd], "\r")
		if line == "---" {
			fields := map[string]any{}
			if err := yaml.Unmarshal([]byte(text[restStart:pos]), &fields); err != nil {
				return nil, "", "", err
			}
			suffix := text[nextPos:]
			return fields, suffix, strings.TrimPrefix(suffix, "\n"), nil
		}
		if next < 0 {
			break
		}
		pos = nextPos
	}
	return nil, "", "", fmt.Errorf("frontmatter 缺少结束标记")
}

func atomicWriteFile(target string, data []byte) error {
	if err := os.MkdirAll(filepath.Dir(target), 0o755); err != nil {
		return err
	}
	tmp, err := os.CreateTemp(filepath.Dir(target), ".firefly-write-*")
	if err != nil {
		return err
	}
	tmpName := tmp.Name()
	defer os.Remove(tmpName)
	if err := tmp.Chmod(0o644); err != nil {
		tmp.Close()
		return err
	}
	if _, err := tmp.Write(data); err != nil {
		tmp.Close()
		return err
	}
	if err := tmp.Close(); err != nil {
		return err
	}
	return os.Rename(tmpName, target)
}

// RewriteTaxonomy 批量替换所有文章（含草稿与回收站）中的分类或标签名称。
// 仅修改 frontmatter 中变化的 taxonomy 字段，正文与 updated 时间保持不变；
// 返回精确回滚函数，供数据库事务失败时恢复原始文件字节。
func (m *Manager) RewriteTaxonomy(rewrite func(category string, tags []string) (string, []string)) (int, func() error, error) {
	m.opMu.Lock()
	defer m.opMu.Unlock()

	paths := make([]string, 0)
	for _, dir := range []string{m.dir, m.trashDir} {
		entries, err := os.ReadDir(dir)
		if err != nil {
			return 0, nil, err
		}
		for _, entry := range entries {
			if !entry.IsDir() && strings.HasSuffix(entry.Name(), ".md") {
				paths = append(paths, filepath.Join(dir, entry.Name()))
			}
		}
	}
	backups := make(map[string][]byte)
	written := make([]string, 0)
	restore := func() error {
		var firstErr error
		for _, path := range written {
			if err := atomicWriteFile(path, backups[path]); err != nil && firstErr == nil {
				firstErr = err
			}
		}
		_ = m.Load()
		return firstErr
	}

	for _, path := range paths {
		raw, err := os.ReadFile(path)
		if err != nil {
			_ = restore()
			return 0, nil, err
		}
		fields, suffix, _, err := splitRawDocument(raw)
		if err != nil {
			continue // 与 Load 一致的容错策略：无法识别的非标准文件不强行改写
		}
		category, _ := fields["category"].(string)
		tags := yamlTags(fields["tags"])
		nextCategory, nextTags := rewrite(category, tags)
		nextCategory = strings.TrimSpace(nextCategory)
		nextTags = normalizeTags(nextTags)
		if nextCategory == category && equalStrings(nextTags, normalizeTags(tags)) {
			continue
		}
		if nextCategory == "" {
			fields["category"] = ""
		} else {
			fields["category"] = nextCategory
		}
		fields["tags"] = nextTags
		head, err := yaml.Marshal(fields)
		if err != nil {
			_ = restore()
			return 0, nil, err
		}
		// suffix 是 closing --- 行换行之后的原始字节，原样拼回即可保留正文与间距。
		encoded := "---\n" + string(head) + "---\n" + suffix
		backups[path] = raw
		written = append(written, path)
		if err := atomicWriteFile(path, []byte(encoded)); err != nil {
			_ = restore()
			return 0, nil, err
		}
	}
	if err := m.Load(); err != nil {
		_ = restore()
		return 0, nil, err
	}
	rollback := func() error {
		m.opMu.Lock()
		defer m.opMu.Unlock()
		return restore()
	}
	return len(written), rollback, nil
}

func yamlTags(value any) []string {
	switch typed := value.(type) {
	case []string:
		return append([]string(nil), typed...)
	case []any:
		result := make([]string, 0, len(typed))
		for _, item := range typed {
			if text, ok := item.(string); ok {
				result = append(result, text)
			}
		}
		return result
	default:
		return []string{}
	}
}

func equalStrings(left, right []string) bool {
	if len(left) != len(right) {
		return false
	}
	for i := range left {
		if left[i] != right[i] {
			return false
		}
	}
	return true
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

// MetaError 表示文章扩展元数据校验失败，可安全回显给后台。
type MetaError struct {
	Message string
}

func (e *MetaError) Error() string { return e.Message }

func validHTTPOrRelativeURL(value string) bool {
	u, err := url.Parse(strings.TrimSpace(value))
	if err != nil {
		return false
	}
	if u.Scheme != "" {
		return u.Scheme == "http" || u.Scheme == "https"
	}
	return strings.HasPrefix(value, "/") || strings.HasPrefix(value, "./")
}

func validateExtendedMeta(meta Frontmatter) error {
	if utf8.RuneCountInString(meta.Password) > 200 {
		return &MetaError{Message: "文章密码不能超过 200 个字符"}
	}
	if utf8.RuneCountInString(meta.PasswordHint) > 200 {
		return &MetaError{Message: "密码提示不能超过 200 个字符"}
	}
	if utf8.RuneCountInString(meta.Author) > 100 {
		return &MetaError{Message: "作者字段不能超过 100 个字符"}
	}
	if utf8.RuneCountInString(meta.Series) > 100 {
		return &MetaError{Message: "系列名称不能超过 100 个字符"}
	}
	if utf8.RuneCountInString(meta.LicenseName) > 100 {
		return &MetaError{Message: "自定义许可证名称不能超过 100 个字符"}
	}
	for label, raw := range map[string]string{"许可链接": meta.LicenseUrl, "文章来源链接": meta.SourceLink} {
		if raw != "" && !validHTTPOrRelativeURL(raw) {
			return &MetaError{Message: label + "必须是有效的 http(s) 链接或站内路径"}
		}
	}
	return nil
}

// AllPublic 返回全部已发布且到达发布时间的文章，不限制分页条数。
func (m *Manager) AllPublic() []Post {
	m.mu.RLock()
	defer m.mu.RUnlock()
	now := time.Now()
	result := make([]Post, 0, len(m.order))
	for _, slug := range m.order {
		if post := m.posts[slug]; isPublicPost(post, now) {
			result = append(result, *post)
		}
	}
	return result
}

// SeriesGroup 是一个文章系列及其按阅读顺序排列的公开文章。
type SeriesGroup struct {
	Name  string `json:"name"`
	Count int    `json:"count"`
	Posts []Post `json:"-"`
}

// PublicSeries 汇总所有公开文章的系列，组内按 seriesOrder 升序、发布日期降序、标题升序排列。
// 注意 seriesOrder = 0 是合法序号，只有 nil 视为未设置排在最后。
func (m *Manager) PublicSeries() []SeriesGroup {
	posts := m.AllPublic()
	groups := map[string][]Post{}
	for _, post := range posts {
		if strings.TrimSpace(post.Series) != "" {
			groups[post.Series] = append(groups[post.Series], post)
		}
	}
	names := make([]string, 0, len(groups))
	for name := range groups {
		names = append(names, name)
	}
	sort.Strings(names)
	result := make([]SeriesGroup, 0, len(names))
	for _, name := range names {
		items := groups[name]
		sort.SliceStable(items, func(i, j int) bool {
			left, right := items[i].SeriesOrder, items[j].SeriesOrder
			if (left != nil) != (right != nil) {
				return left != nil
			}
			if left != nil && *left != *right {
				return *left < *right
			}
			if !items[i].Published.Equal(items[j].Published) {
				return items[i].Published.After(items[j].Published)
			}
			return items[i].Title < items[j].Title
		})
		result = append(result, SeriesGroup{Name: name, Count: len(items), Posts: items})
	}
	sort.SliceStable(result, func(i, j int) bool {
		return result[i].Posts[0].Published.After(result[j].Posts[0].Published)
	})
	return result
}

// SeriesByName 返回指定名称系列的排序后公开文章；名称按文档要求精确匹配。
func (m *Manager) SeriesByName(name string) []Post {
	for _, group := range m.PublicSeries() {
		if group.Name == name {
			return group.Posts
		}
	}
	return []Post{}
}
