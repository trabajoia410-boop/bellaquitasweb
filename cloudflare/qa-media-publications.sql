-- QA only. A publication is a snapshot of ready files, not a blanket grant to future uploads.
CREATE TABLE IF NOT EXISTS qa_media_publications (
 media_id TEXT PRIMARY KEY NOT NULL,
 owner_id TEXT NOT NULL,
 published_at TEXT NOT NULL DEFAULT (datetime('now')),
 FOREIGN KEY(media_id) REFERENCES qa_media_drafts(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS qa_media_publications_owner ON qa_media_publications(owner_id);
