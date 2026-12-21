package model

import (
	"regexp"
	"strings"
	"unicode"
)

var (
	fencedCodePattern = regexp.MustCompile("(?s)```.*?```")
	inlineCodePattern = regexp.MustCompile("`[^`\n]*`")
	whitespacePattern = regexp.MustCompile(`\s+`)
)

func hasLetterOrDigit(field string) bool {
	for _, r := range field {
		if unicode.IsLetter(r) || unicode.IsDigit(r) {
			return true
		}
	}
	return false
}

// PostStats estimates the reading length of a Markdown document. Code blocks
// are skipped because readers skim them instead of reading every character.
func PostStats(content string) (words int, minutes int) {
	plain := inlineCodePattern.ReplaceAllString(fencedCodePattern.ReplaceAllString(content, ""), "")
	plain = strings.TrimSpace(whitespacePattern.ReplaceAllString(plain, " "))
	if plain == "" {
		return 0, 0
	}

	chinese := 0
	var latin strings.Builder
	for _, r := range plain {
		if unicode.Is(unicode.Han, r) {
			chinese++
			latin.WriteRune(' ')
			continue
		}
		latin.WriteRune(r)
	}
	latinWords := 0
	for _, field := range strings.Fields(latin.String()) {
		if hasLetterOrDigit(field) {
			latinWords++
		}
	}

	words = chinese + latinWords
	if words == 0 {
		return 0, 0
	}
	// 中文按 400 字/分钟、拉丁词按 220 词/分钟估算，向上取整且至少 1 分钟。
	total := float64(chinese)/400 + float64(latinWords)/220
	minutes = int(total)
	if total > float64(minutes) {
		minutes++
	}
	if minutes < 1 {
		minutes = 1
	}
	return words, minutes
}
