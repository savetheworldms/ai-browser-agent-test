-- Existing rows keep NULL. Zero means resource measurement was enabled for this page.
ALTER TABLE visit_events ADD COLUMN loads INTEGER;
ALTER TABLE visit_events ADD COLUMN load_key TEXT;
CREATE UNIQUE INDEX events_load_key ON visit_events(load_key) WHERE load_key IS NOT NULL;
CREATE INDEX events_campaign_time ON visit_events(via,resource,campaign,at)
  WHERE action='page' AND campaign<>'';
CREATE TABLE publications (
  at INTEGER NOT NULL, via TEXT NOT NULL, path TEXT NOT NULL, post INTEGER NOT NULL,
  change TEXT NOT NULL, tagged INTEGER NOT NULL,
  PRIMARY KEY(at,via,path,post)
) WITHOUT ROWID;
