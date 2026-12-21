package model

import "testing"

func TestParseThemeConfigEmptyUsesDefaults(t *testing.T) {
	cfg := ParseThemeConfig("")
	if cfg.PostsPerPage != 8 || cfg.ThemeHue != 165 || cfg.DefaultMode != "system" {
		t.Fatalf("unexpected defaults: %+v", cfg)
	}
	if len(cfg.NavLinks) == 0 || len(cfg.Banner.Desktop) == 0 {
		t.Fatalf("default navigation and banner should not be empty")
	}
}

func TestParseThemeConfigKeepsNestedDefaults(t *testing.T) {
	cfg := ParseThemeConfig(`{"banner":{"title":"Hello"}}`)
	if cfg.Banner.Title != "Hello" {
		t.Fatalf("title not applied: %q", cfg.Banner.Title)
	}
	if len(cfg.Banner.Desktop) != 6 {
		t.Fatalf("nested default wallpapers were lost: %d", len(cfg.Banner.Desktop))
	}
}

func TestParseThemeConfigClampsAndDropsUnsafeLinks(t *testing.T) {
	cfg := ParseThemeConfig(`{
		"theme_hue": 999,
		"default_mode": "neon",
		"posts_per_page": 0,
		"nav_links": [
			{"name": "bad", "url": "javascript:alert(1)", "icon": "link"},
			{"name": "good", "url": "/archive", "icon": "archive"}
		]
	}`)
	if cfg.ThemeHue != 165 {
		t.Fatalf("hue should be clamped, got %d", cfg.ThemeHue)
	}
	if cfg.DefaultMode != "system" {
		t.Fatalf("mode should fall back to system, got %q", cfg.DefaultMode)
	}
	if cfg.PostsPerPage != 8 {
		t.Fatalf("posts per page should fall back to 8, got %d", cfg.PostsPerPage)
	}
	if len(cfg.NavLinks) != 1 || cfg.NavLinks[0].URL != "/archive" {
		t.Fatalf("unsafe navigation link was not dropped: %+v", cfg.NavLinks)
	}
}
