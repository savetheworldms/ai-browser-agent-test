CREATE TABLE visit_events (
  id TEXT PRIMARY KEY, visit TEXT NOT NULL, at INTEGER NOT NULL,
  via TEXT NOT NULL, ref TEXT NOT NULL, country TEXT NOT NULL,
  resource TEXT NOT NULL, action TEXT NOT NULL, kind TEXT NOT NULL,
  provider TEXT NOT NULL, service TEXT NOT NULL, evidence TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT '', flags INTEGER NOT NULL DEFAULT 0,
  first_input INTEGER, span INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX events_time ON visit_events(at);
CREATE TABLE signature_receipts (digest TEXT PRIMARY KEY, expires INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX receipts_expiry ON signature_receipts(expires);
