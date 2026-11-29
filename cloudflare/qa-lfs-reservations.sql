-- Separate QA accounting only. Never delete reservations merely because a pointer was removed.
CREATE TABLE IF NOT EXISTS qa_lfs_reservations (
 id TEXT PRIMARY KEY NOT NULL,
 owner_id TEXT NOT NULL,
 operation TEXT NOT NULL CHECK(operation IN ('upload','download')),
 bytes INTEGER NOT NULL CHECK(bytes BETWEEN 1 AND 300000000),
 created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS qa_lfs_reservations_operation_date ON qa_lfs_reservations(operation,created_at);
