-- Keep the original high-five experiment and the additional practice tasks separate.
CREATE TABLE practice (
  run_id TEXT PRIMARY KEY,
  task TEXT NOT NULL CHECK (task IN ('form','table','booking')),
  edition TEXT NOT NULL,
  via TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  mistakes INTEGER NOT NULL DEFAULT 0,
  completed_at INTEGER,
  action_class TEXT,
  provider TEXT,
  evidence TEXT,
  code TEXT UNIQUE,
  first_verified_at INTEGER
);
CREATE INDEX practice_start ON practice(started_at);
CREATE TABLE practice_counts (
  hour_utc INTEGER NOT NULL,
  resource TEXT NOT NULL,
  via TEXT NOT NULL,
  request_class TEXT NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY (hour_utc,resource,via,request_class)
) WITHOUT ROWID;
