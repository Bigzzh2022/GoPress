-- 独立标签与分类注册表、上游同步任务记录。
-- 文章正文仍保存在 Markdown frontmatter；迁移不改写任何已有文章。
CREATE TABLE IF NOT EXISTS categories (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    name_key    TEXT NOT NULL,
    slug        TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_categories_name_key ON categories (name_key);
CREATE UNIQUE INDEX IF NOT EXISTS idx_categories_slug ON categories (slug);

CREATE TABLE IF NOT EXISTS tags (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    name_key    TEXT NOT NULL,
    slug        TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_tags_name_key ON tags (name_key);
CREATE UNIQUE INDEX IF NOT EXISTS idx_tags_slug ON tags (slug);

CREATE TABLE IF NOT EXISTS sync_runs (
    id            TEXT PRIMARY KEY,
    status        TEXT NOT NULL,
    mode          TEXT NOT NULL DEFAULT '',
    phase         TEXT NOT NULL DEFAULT '',
    target_commit TEXT NOT NULL DEFAULT '',
    from_commit   TEXT NOT NULL DEFAULT '',
    to_commit     TEXT NOT NULL DEFAULT '',
    message       TEXT NOT NULL DEFAULT '',
    logs          TEXT NOT NULL DEFAULT '',
    started_at    TEXT NOT NULL,
    finished_at   TEXT
);
CREATE INDEX IF NOT EXISTS idx_sync_runs_started ON sync_runs (started_at DESC);
