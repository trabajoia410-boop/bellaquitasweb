-- Independent QA ticket configuration; no orders or balances are modified.
CREATE TABLE IF NOT EXISTS qa_ticket_settings (
 owner_id TEXT PRIMARY KEY NOT NULL REFERENCES profiles(id),
 organizer_url TEXT NOT NULL,
 event_url TEXT NOT NULL,
 event_title TEXT NOT NULL,
 points_per_ticket INTEGER CHECK(points_per_ticket BETWEEN 0 AND 10000),
 preview_enabled INTEGER NOT NULL CHECK(preview_enabled IN (0,1)),
 updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
