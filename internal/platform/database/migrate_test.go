package database

import "testing"

func TestSplitSQLStatements(t *testing.T) {
	input := `
CREATE TABLE posts (id INT);
INSERT INTO posts (body) VALUES ('a;b');
-- a comment with ; inside
ALTER TABLE posts ADD COLUMN deleted_at DATETIME(3) NULL;
/* block ; comment */
CREATE INDEX idx_posts_deleted_at ON posts (deleted_at);
`
	statements, err := splitSQLStatements(input)
	if err != nil {
		t.Fatalf("split: %v", err)
	}
	if len(statements) != 4 {
		t.Fatalf("expected 4 statements, got %d: %#v", len(statements), statements)
	}
	if statements[1] != "INSERT INTO posts (body) VALUES ('a;b')" {
		t.Errorf("semicolon inside string was split: %q", statements[1])
	}
}

func TestSplitSQLStatementsRejectsUnterminatedQuote(t *testing.T) {
	if _, err := splitSQLStatements("SELECT 'broken"); err == nil {
		t.Fatal("expected an error for an unterminated quote")
	}
}

func TestMigrationStatementPatterns(t *testing.T) {
	addColumn := "ALTER TABLE posts ADD COLUMN deleted_at DATETIME(3) NULL"
	matches := addColumnPattern.FindStringSubmatch(addColumn)
	if matches == nil || matches[1] != "posts" || matches[2] != "deleted_at" {
		t.Fatalf("add column pattern did not match: %#v", matches)
	}

	createIndex := "CREATE INDEX idx_posts_deleted_at ON posts (deleted_at)"
	matches = createIndexPattern.FindStringSubmatch(createIndex)
	if matches == nil || matches[1] != "idx_posts_deleted_at" || matches[2] != "posts" {
		t.Fatalf("create index pattern did not match: %#v", matches)
	}

	addIndex := "ALTER TABLE posts ADD INDEX idx_posts_deleted_at (deleted_at)"
	matches = addIndexPattern.FindStringSubmatch(addIndex)
	if matches == nil || matches[1] != "posts" || matches[2] != "idx_posts_deleted_at" {
		t.Fatalf("add index pattern did not match: %#v", matches)
	}
}
