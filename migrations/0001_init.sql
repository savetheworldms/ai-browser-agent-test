CREATE TABLE page_counts (
  hour_utc INTEGER NOT NULL, via TEXT NOT NULL, request_class TEXT NOT NULL,
  count INTEGER NOT NULL, last_seen_at INTEGER NOT NULL,
  PRIMARY KEY (hour_utc, via, request_class)
) WITHOUT ROWID;
CREATE TABLE invitations (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL);
CREATE INDEX invites_date ON invitations(created_at);
CREATE TABLE runs (
  run_id TEXT PRIMARY KEY, started_at INTEGER NOT NULL,
  via TEXT NOT NULL, referrer_group TEXT NOT NULL, start_class TEXT NOT NULL,
  completed_at INTEGER, channel TEXT, code TEXT UNIQUE, first_verified_at INTEGER,
  action_class TEXT, provider TEXT, evidence TEXT,
  invitation TEXT REFERENCES invitations(id) ON DELETE SET NULL
);
CREATE INDEX starts ON runs(started_at);
CREATE INDEX completions ON runs(completed_at);
CREATE INDEX invite_runs ON runs(invitation) WHERE invitation IS NOT NULL;
CREATE TABLE directory (provider TEXT PRIMARY KEY, expires INTEGER NOT NULL, prefixes TEXT NOT NULL);
