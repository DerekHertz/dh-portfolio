CREATE TABLE visitors_log (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  origin TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL,
  stamp TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX visitors_log_newest ON visitors_log (created_at DESC);
