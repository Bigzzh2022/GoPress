package database

import (
	"context"
	"fmt"
	"regexp"
	"sort"
	"strings"

	"gopress/migrations"

	"gorm.io/gorm"
)

var (
	addColumnPattern   = regexp.MustCompile("(?is)^\\s*ALTER\\s+TABLE\\s+`?([A-Za-z0-9_]+)`?\\s+ADD\\s+COLUMN\\s+`?([A-Za-z0-9_]+)`?(?:\\s|$)")
	createIndexPattern = regexp.MustCompile("(?is)^\\s*CREATE\\s+(?:UNIQUE\\s+)?INDEX\\s+`?([A-Za-z0-9_]+)`?\\s+ON\\s+`?([A-Za-z0-9_]+)`?(?:\\s|$)")
	addIndexPattern    = regexp.MustCompile("(?is)^\\s*ALTER\\s+TABLE\\s+`?([A-Za-z0-9_]+)`?\\s+ADD\\s+(?:UNIQUE\\s+)?(?:INDEX|KEY)\\s+`?([A-Za-z0-9_]+)`?(?:\\s|$)")
)

func Migrate(ctx context.Context, db *gorm.DB) error {
	if err := db.WithContext(ctx).Exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
		version VARCHAR(191) NOT NULL PRIMARY KEY,
		applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
	) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`).Error; err != nil {
		return fmt.Errorf("create schema_migrations: %w", err)
	}

	entries, err := migrations.Files.ReadDir(".")
	if err != nil {
		return fmt.Errorf("read migrations: %w", err)
	}
	sort.Slice(entries, func(i, j int) bool { return entries[i].Name() < entries[j].Name() })

	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".up.sql") {
			continue
		}
		var count int64
		if err := db.WithContext(ctx).Model(&struct{}{}).Table("schema_migrations").
			Where("version = ?", entry.Name()).Count(&count).Error; err != nil {
			return fmt.Errorf("check migration %s: %w", entry.Name(), err)
		}
		if count > 0 {
			continue
		}
		contents, err := migrations.Files.ReadFile(entry.Name())
		if err != nil {
			return fmt.Errorf("read migration %s: %w", entry.Name(), err)
		}
		statements, err := splitSQLStatements(string(contents))
		if err != nil {
			return fmt.Errorf("parse migration %s: %w", entry.Name(), err)
		}
		for _, statement := range statements {
			applied, err := statementAlreadyApplied(ctx, db, statement)
			if err != nil {
				return fmt.Errorf("inspect migration %s: %w", entry.Name(), err)
			}
			if applied {
				continue
			}
			if err := db.WithContext(ctx).Exec(statement).Error; err != nil {
				return fmt.Errorf("apply migration %s: %w", entry.Name(), err)
			}
		}
		// INSERT IGNORE keeps a concurrent first boot from turning a duplicate
		// version row into a fatal error after the statements already applied.
		if err := db.WithContext(ctx).Exec(
			"INSERT IGNORE INTO schema_migrations (version) VALUES (?)", entry.Name(),
		).Error; err != nil {
			return fmt.Errorf("record migration %s: %w", entry.Name(), err)
		}
	}
	return nil
}

// statementAlreadyApplied lets a migration be re-run safely after a crash
// between a DDL statement and recording its version. MySQL commits DDL
// implicitly, so a transaction cannot make the migration atomic; checking the
// information schema before ALTER/CREATE INDEX is the portable alternative.
func statementAlreadyApplied(ctx context.Context, db *gorm.DB, statement string) (bool, error) {
	if matches := addColumnPattern.FindStringSubmatch(statement); matches != nil {
		var count int64
		err := db.WithContext(ctx).Raw(
			`SELECT COUNT(*) FROM information_schema.COLUMNS
			 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
			matches[1], matches[2],
		).Scan(&count).Error
		return count > 0, err
	}
	if matches := createIndexPattern.FindStringSubmatch(statement); matches != nil {
		return indexExists(ctx, db, matches[2], matches[1])
	}
	if matches := addIndexPattern.FindStringSubmatch(statement); matches != nil {
		return indexExists(ctx, db, matches[1], matches[2])
	}
	return false, nil
}

func indexExists(ctx context.Context, db *gorm.DB, table, index string) (bool, error) {
	var count int64
	err := db.WithContext(ctx).Raw(
		`SELECT COUNT(*) FROM information_schema.STATISTICS
		 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?`,
		table, index,
	).Scan(&count).Error
	return count > 0, err
}

// splitSQLStatements splits a migration on semicolons outside quoted strings
// and comments. It intentionally does not support MySQL's client-side
// DELIMITER directive; migrations should stay to plain SQL statements.
func splitSQLStatements(input string) ([]string, error) {
	var (
		statements     []string
		current        strings.Builder
		quote          rune
		inLineComment  bool
		inBlockComment bool
	)
	runes := []rune(input)
	for i := 0; i < len(runes); i++ {
		ch := runes[i]
		var next rune
		if i+1 < len(runes) {
			next = runes[i+1]
		}

		if inLineComment {
			if ch == '\n' {
				inLineComment = false
				current.WriteRune(ch)
			}
			continue
		}
		if inBlockComment {
			if ch == '*' && next == '/' {
				inBlockComment = false
				i++
			}
			continue
		}
		if quote != 0 {
			current.WriteRune(ch)
			if ch == '\\' && quote != '`' && i+1 < len(runes) {
				i++
				current.WriteRune(runes[i])
				continue
			}
			if ch == quote {
				if quote != '`' && next == quote {
					i++
					current.WriteRune(runes[i])
					continue
				}
				quote = 0
			}
			continue
		}

		switch {
		case ch == '\'' || ch == '"' || ch == '`':
			quote = ch
			current.WriteRune(ch)
		case ch == '-' && next == '-' && i+2 < len(runes) && isSpace(runes[i+2]):
			inLineComment = true
			i++
		case ch == '#':
			inLineComment = true
		case ch == '/' && next == '*':
			inBlockComment = true
			i++
			current.WriteRune(' ')
		case ch == ';':
			if statement := strings.TrimSpace(current.String()); statement != "" {
				statements = append(statements, statement)
			}
			current.Reset()
		default:
			current.WriteRune(ch)
		}
	}
	if quote != 0 {
		return nil, fmt.Errorf("unterminated quote %q", quote)
	}
	if inBlockComment {
		return nil, fmt.Errorf("unterminated block comment")
	}
	if statement := strings.TrimSpace(current.String()); statement != "" {
		statements = append(statements, statement)
	}
	return statements, nil
}

func isSpace(ch rune) bool {
	return ch == ' ' || ch == '\t' || ch == '\n' || ch == '\r'
}
