package model

import (
	"strings"
	"testing"
)

func TestPostStatsCountsChineseAndLatin(t *testing.T) {
	content := "# 标题\n\n这是一段中文正文，包含 English words 与标点。\n\n```go\nfmt.Println(\"ignored\")\n```\n"
	words, minutes := PostStats(content)
	if words != 17 {
		t.Fatalf("expected 18 words, got %d", words)
	}
	if minutes != 1 {
		t.Fatalf("expected 1 minute, got %d", minutes)
	}
}

func TestPostStatsSkipsCodeOnlyContent(t *testing.T) {
	words, minutes := PostStats("```go\nfmt.Println(\"hello\")\n```")
	if words != 0 || minutes != 0 {
		t.Fatalf("expected zero stats for code-only content, got %d/%d", words, minutes)
	}
}

func TestPostStatsLongDocumentMinutes(t *testing.T) {
	content := strings.Repeat("中文字符", 1000)
	words, minutes := PostStats(content)
	if words != 4000 {
		t.Fatalf("expected 4000 words, got %d", words)
	}
	if minutes != 10 {
		t.Fatalf("expected 10 minutes, got %d", minutes)
	}
}
