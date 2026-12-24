package content

import (
	"strings"
	"unicode"

	"github.com/mozillazg/go-pinyin"
)

// Slugify 生成 URL 安全的 slug：中文转拼音，其余保留字母数字与连字符。
func Slugify(title string) string {
	args := pinyin.NewArgs()
	args.Style = pinyin.Normal
	args.Heteronym = false
	var builder strings.Builder
	for _, r := range title {
		switch {
		case unicode.Is(unicode.Han, r):
			if converted := pinyin.Pinyin(string(r), args); len(converted) > 0 && len(converted[0]) > 0 {
				builder.WriteString(converted[0][0])
				builder.WriteString("-")
			}
		case unicode.IsLetter(r) || unicode.IsDigit(r):
			builder.WriteRune(unicode.ToLower(r))
		default:
			builder.WriteString("-")
		}
	}
	slug := builder.String()
	for strings.Contains(slug, "--") {
		slug = strings.ReplaceAll(slug, "--", "-")
	}
	slug = strings.Trim(slug, "-")
	if len(slug) > 191 {
		slug = strings.Trim(slug[:191], "-")
	}
	return slug
}
