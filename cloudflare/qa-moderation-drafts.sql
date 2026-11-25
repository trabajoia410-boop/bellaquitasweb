-- Apply exclusively to the QA D1 database after identifying the staging binding.
-- This table does not modify profiles, roles, points, or authentication.
CREATE TABLE IF NOT EXISTS qa_moderation_drafts (
 profile_id TEXT PRIMARY KEY NOT NULL,
 proposed_banned INTEGER NOT NULL CHECK (proposed_banned IN (0,1)),
 requested_by TEXT NOT NULL,
 reason TEXT NOT NULL CHECK (length(reason) BETWEEN 5 AND 100),
 updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
