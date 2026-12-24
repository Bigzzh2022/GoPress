package search

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"unicode/utf8"

	"github.com/blevesearch/bleve/v2"
	"github.com/blevesearch/bleve/v2/analysis"
	"github.com/blevesearch/bleve/v2/analysis/token/lowercase"
	"github.com/blevesearch/bleve/v2/mapping"
	"github.com/blevesearch/bleve/v2/registry"
	"github.com/yanyiwu/gojieba"
)

const (
	analyzerName  = "jieba"
	tokenizerName = "jieba"
)

var (
	jiebaOnce sync.Once
	jieba     *gojieba.Jieba
)

func segmenter() *gojieba.Jieba {
	jiebaOnce.Do(func() { jieba = gojieba.NewJieba() })
	return jieba
}

type jiebaTokenizer struct{}

func (jiebaTokenizer) Tokenize(input []byte) analysis.TokenStream {
	words := segmenter().Cut(string(input), true)
	stream := make(analysis.TokenStream, 0, len(words))
	position := 1
	offset := 0
	for _, word := range words {
		trimmed := strings.TrimSpace(word)
		if trimmed == "" {
			offset += len(word)
			continue
		}
		stream = append(stream, &analysis.Token{
			Term:     []byte(word),
			Start:    offset,
			End:      offset + len(word),
			Position: position,
			Type:     analysis.Ideographic,
		})
		position++
		offset += len(word)
	}
	return stream
}

func init() {
	registry.RegisterTokenizer(tokenizerName, func(config map[string]interface{}, cache *registry.Cache) (analysis.Tokenizer, error) {
		return jiebaTokenizer{}, nil
	})
	// 中文分词后再做小写归一，保证英文关键词大小写不敏感。
	registry.RegisterAnalyzer(analyzerName, func(config map[string]interface{}, cache *registry.Cache) (analysis.Analyzer, error) {
		tokenizer, err := cache.TokenizerNamed(tokenizerName)
		if err != nil {
			return nil, err
		}
		return &analysis.DefaultAnalyzer{
			Tokenizer:    tokenizer,
			TokenFilters: []analysis.TokenFilter{lowercase.NewLowerCaseFilter()},
		}, nil
	})
}

type Document struct {
	Slug        string `json:"slug"`
	Title       string `json:"title"`
	Description string `json:"description"`
	Content     string `json:"content"`
	Category    string `json:"category"`
	Tags        string `json:"tags"`
}

type Hit struct {
	Slug    string `json:"slug"`
	Title   string `json:"title"`
	Snippet string `json:"snippet"`
}

type Index struct {
	mu    sync.RWMutex
	index bleve.Index
	path  string
}

// Open 打开或创建 Bleve 索引目录。
func Open(path string) (*Index, error) {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return nil, err
	}
	// 目录存在但缺少 index_meta.json 时视为新建，避免 bleve 报 metadata 缺失。
	var index bleve.Index
	var err error
	if _, statErr := os.Stat(filepath.Join(path, "index_meta.json")); statErr != nil {
		index, err = bleve.New(path, indexMapping())
	} else {
		index, err = bleve.Open(path)
	}
	if err != nil {
		return nil, err
	}
	return &Index{index: index, path: path}, nil
}

func indexMapping() *mapping.IndexMappingImpl {
	m := bleve.NewIndexMapping()
	m.DefaultAnalyzer = analyzerName
	doc := bleve.NewDocumentMapping()
	doc.AddFieldMappingsAt("slug", bleve.NewKeywordFieldMapping())
	doc.AddFieldMappingsAt("title", bleve.NewTextFieldMapping())
	doc.AddFieldMappingsAt("description", bleve.NewTextFieldMapping())
	doc.AddFieldMappingsAt("content", bleve.NewTextFieldMapping())
	doc.AddFieldMappingsAt("category", bleve.NewTextFieldMapping())
	doc.AddFieldMappingsAt("tags", bleve.NewTextFieldMapping())
	m.AddDocumentMapping("post", doc)
	m.DefaultType = "post"
	return m
}

// Rebuild 清空并重建全部文档索引，启动时调用一次。
func (i *Index) Rebuild(docs []Document) error {
	i.mu.Lock()
	defer i.mu.Unlock()
	batch := i.index.NewBatch()
	for _, doc := range docs {
		if err := batch.Index(doc.Slug, doc); err != nil {
			return err
		}
	}
	return i.index.Batch(batch)
}

// Update 覆盖单篇文章的索引。
func (i *Index) Update(doc Document) error {
	i.mu.Lock()
	defer i.mu.Unlock()
	return i.index.Index(doc.Slug, doc)
}

func (i *Index) Delete(slug string) error {
	i.mu.Lock()
	defer i.mu.Unlock()
	return i.index.Delete(slug)
}

// Query 返回命中结果与正文片段，最多 limit 条。
func (i *Index) Query(keyword string, limit int) ([]Hit, error) {
	i.mu.RLock()
	defer i.mu.RUnlock()
	query := bleve.NewMatchQuery(keyword)
	request := bleve.NewSearchRequestOptions(query, limit, 0, false)
	request.Fields = []string{"title", "content", "description"}
	result, err := i.index.Search(request)
	if err != nil {
		return nil, err
	}
	hits := make([]Hit, 0, len(result.Hits))
	for _, hit := range result.Hits {
		title, _ := hit.Fields["title"].(string)
		body, _ := hit.Fields["content"].(string)
		if body == "" {
			body, _ = hit.Fields["description"].(string)
		}
		hits = append(hits, Hit{Slug: hit.ID, Title: title, Snippet: snippet(body, keyword)})
	}
	return hits, nil
}

func (i *Index) Close() error {
	i.mu.Lock()
	defer i.mu.Unlock()
	return i.index.Close()
}

// snippet 截取命中关键词附近的文本，按 UTF-8 字符而非字节切分。
func snippet(text, keyword string) string {
	text = strings.Join(strings.Fields(text), " ")
	if text == "" {
		return ""
	}
	lowerText := strings.ToLower(text)
	index := strings.Index(lowerText, strings.ToLower(keyword))
	runes := []rune(text)
	if index < 0 {
		if len(runes) > 120 {
			runes = runes[:120]
		}
		return string(runes)
	}
	// 字节位置转字符位置后向两侧扩展 60 个字符。
	start := utf8.RuneCountInString(text[:index])
	end := start + utf8.RuneCountInString(keyword)
	from, to := start-60, end+60
	if from < 0 {
		from = 0
	}
	if to > len(runes) {
		to = len(runes)
	}
	prefix, suffix := "", ""
	if from > 0 {
		prefix = "…"
	}
	if to < len(runes) {
		suffix = "…"
	}
	return fmt.Sprintf("%s%s%s", prefix, string(runes[from:to]), suffix)
}
