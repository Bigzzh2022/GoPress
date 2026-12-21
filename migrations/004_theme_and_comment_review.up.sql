ALTER TABLE site_settings ADD COLUMN theme_config LONGTEXT NULL;

ALTER TABLE comments ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'approved';

CREATE INDEX idx_comments_status ON comments (status);
