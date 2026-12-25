-- Firefly 文档对齐：动态位置与发布时间/原始 Markdown、相册密码保护、项目内容集合。
ALTER TABLE dynamics ADD COLUMN location TEXT NOT NULL DEFAULT '';
ALTER TABLE dynamics ADD COLUMN published TEXT NOT NULL DEFAULT '';
UPDATE dynamics SET published = created_at WHERE published = '';
ALTER TABLE dynamics ADD COLUMN content_md TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_dynamics_published ON dynamics (published DESC);

ALTER TABLE albums ADD COLUMN password TEXT NOT NULL DEFAULT '';
ALTER TABLE albums ADD COLUMN password_hint TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS projects (
    slug        TEXT PRIMARY KEY,
    title       TEXT NOT NULL,
    published   TEXT NOT NULL,
    draft       INTEGER NOT NULL DEFAULT 0,
    sort_order  INTEGER NOT NULL DEFAULT 0,
    description TEXT NOT NULL DEFAULT '',
    image       TEXT NOT NULL DEFAULT '',
    tags        TEXT NOT NULL DEFAULT '[]',
    links       TEXT NOT NULL DEFAULT '[]',
    status      TEXT NOT NULL DEFAULT 'published',
    lang        TEXT NOT NULL DEFAULT '',
    content     TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_projects_list ON projects (draft, sort_order DESC, published DESC);
