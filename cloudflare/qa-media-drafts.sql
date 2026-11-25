-- QA only: independent draft media inventory. No references or writes to historical profiles.
CREATE TABLE IF NOT EXISTS qa_media_drafts (
 id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, album TEXT NOT NULL,
 mime TEXT NOT NULL CHECK(mime IN ('image/jpeg','image/png','image/webp','video/mp4')),
 bytes INTEGER NOT NULL CHECK(bytes BETWEEN 1 AND 1048576),
 status TEXT NOT NULL CHECK(status IN ('pending','ready')),
 created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS qa_media_drafts_owner ON qa_media_drafts(owner_id,created_at);
