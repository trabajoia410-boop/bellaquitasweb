-- Isolated staging restriction, never updates profiles or Clerk user records.
CREATE TABLE IF NOT EXISTS qa_member_access (
 profile_id TEXT PRIMARY KEY NOT NULL REFERENCES profiles(id),
 blocked INTEGER NOT NULL CHECK(blocked IN (0,1)),
 changed_by TEXT NOT NULL REFERENCES profiles(id),
 reason TEXT NOT NULL CHECK(length(reason) BETWEEN 5 AND 100),
 changed_at TEXT NOT NULL DEFAULT (datetime('now'))
);
