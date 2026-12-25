//go:build !cgo

package search

import (
	"strings"
	"unicode"
)

// segmentText 为无 cgo 环境（如本地 Windows 开发或交叉编译测试）提供纯 Go 分词兜底：
// 拉丁字母与数字按词切分，连续汉字额外生成二元词组并保留单字。
func segmentText(input string) []string {
	var words []string
	var latin strings.Builder
	var han []rune
	flushLatin := func() {
		if latin.Len() > 0 {
			words = append(words, latin.String())
			latin.Reset()
		}
	}
	flushHan := func() {
		if len(han) == 0 {
			return
		}
		if len(han) == 1 {
			words = append(words, string(han))
		} else {
			for i := 0; i+1 < len(han); i++ {
				words = append(words, string(han[i:i+2]))
			}
		}
		han = han[:0]
	}
	for _, r := range input {
		switch {
		case unicode.Is(unicode.Han, r):
			flushLatin()
			han = append(han, r)
		case unicode.IsLetter(r) || unicode.IsDigit(r):
			flushHan()
			latin.WriteRune(r)
		default:
			flushLatin()
			flushHan()
		}
	}
	flushLatin()
	flushHan()
	return words
}
