-- NULL marks requests made before these coarse categories were available.
ALTER TABLE visit_events ADD COLUMN network TEXT;
ALTER TABLE visit_events ADD COLUMN client TEXT;
ALTER TABLE visit_events ADD COLUMN navigation TEXT;
ALTER TABLE visit_events ADD COLUMN campaign TEXT;
CREATE INDEX events_visit_time ON visit_events(visit,at);
