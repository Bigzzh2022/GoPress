package store

import (
	"path/filepath"
	"testing"
)

func TestMigrateUpgradesExistingV1DatabaseWithoutDataLoss(t *testing.T) {
	s, err := Open(filepath.Join(t.TempDir(), "upgrade.db"))
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	defer s.Close()

	if _, err := s.DB.Exec(`CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)`); err != nil {
		t.Fatal(err)
	}
	body, err := migrationFS.ReadFile("migrations/0001_init.up.sql")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.DB.Exec(string(body)); err != nil {
		t.Fatalf("apply baseline v1 schema: %v", err)
	}
	if _, err := s.DB.Exec(`INSERT INTO schema_migrations (version, applied_at) VALUES (1, datetime('now'))`); err != nil {
		t.Fatal(err)
	}
	if _, err := s.DB.Exec(`INSERT INTO configs (key, overlay, updated_at) VALUES ('site', '{"title":"旧站标题"}', datetime('now'))`); err != nil {
		t.Fatal(err)
	}
	if _, err := s.DB.Exec(`INSERT INTO dynamics (id, html, images, search_text, pinned, created_at, updated_at) VALUES ('d-old', '<p>旧动态</p>', '[]', '旧动态', 0, '2026-01-02T03:04:05Z', '2026-01-02T03:04:05Z')`); err != nil {
		t.Fatal(err)
	}

	if err := s.Migrate(); err != nil {
		t.Fatalf("migrate to latest: %v", err)
	}
	if err := s.Migrate(); err != nil {
		t.Fatalf("second idempotent migrate failed: %v", err)
	}

	// 直接核对 overlay 原始 JSON 字符串未被改动。
	var overlay string
	if err := s.DB.QueryRow(`SELECT overlay FROM configs WHERE key='site'`).Scan(&overlay); err != nil {
		t.Fatalf("existing config row lost: %v", err)
	}
	if overlay != `{"title":"旧站标题"}` {
		t.Fatalf("existing overlay changed unexpectedly: %s", overlay)
	}

	for _, table := range []string{"categories", "tags", "sync_runs", "projects"} {
		var count int
		if err := s.DB.QueryRow(`SELECT COUNT(1) FROM ` + table).Scan(&count); err != nil {
			t.Fatalf("new table %s not created: %v", table, err)
		}
	}
	var versionCount int
	if err := s.DB.QueryRow(`SELECT COUNT(1) FROM schema_migrations WHERE version IN (1,2,3)`).Scan(&versionCount); err != nil || versionCount != 3 {
		t.Fatalf("migration versions wrong: count=%d err=%v", versionCount, err)
	}
	var pub, loc, contentMD string
	if err := s.DB.QueryRow(`SELECT published, location, content_md FROM dynamics WHERE id='d-old'`).Scan(&pub, &loc, &contentMD); err != nil {
		t.Fatalf("dynamics new columns missing: %v", err)
	}
	if pub != "2026-01-02T03:04:05Z" || loc != "" {
		t.Fatalf("dynamics backfill incorrect: published=%s location=%s", pub, loc)
	}
	var albumCols int
	if err := s.DB.QueryRow(`SELECT COUNT(1) FROM pragma_table_info('albums') WHERE name IN ('password','password_hint')`).Scan(&albumCols); err != nil || albumCols != 2 {
		t.Fatalf("albums password columns missing: count=%d err=%v", albumCols, err)
	}
}
