CREATE TABLE signups (
  id INTEGER PRIMARY KEY,
  signup_id TEXT NOT NULL,
  name TEXT NOT NULL COLLATE NOCASE,
  contact TEXT NOT NULL COLLATE NOCASE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (signup_id, name, contact)
);
