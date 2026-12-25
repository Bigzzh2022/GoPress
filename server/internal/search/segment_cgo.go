//go:build cgo

package search

import (
	"sync"

	"github.com/yanyiwu/gojieba"
)

var (
	jiebaOnce sync.Once
	jieba     *gojieba.Jieba
)

// segmentText 在启用 cgo 的生产构建中使用结巴分词，保持原有中文检索效果。
func segmentText(input string) []string {
	jiebaOnce.Do(func() { jieba = gojieba.NewJieba() })
	return jieba.Cut(input, true)
}
