CREATE TABLE benchmarks (
  id TEXT PRIMARY KEY, via TEXT NOT NULL, edition TEXT NOT NULL, started INTEGER NOT NULL,
  beacon TEXT, finished INTEGER, mask INTEGER, receipt TEXT UNIQUE
);
CREATE INDEX bench_start ON benchmarks(started);
CREATE INDEX bench_finish ON benchmarks(finished);
CREATE TABLE observatory (slot INTEGER PRIMARY KEY, day INTEGER NOT NULL, snapshot TEXT NOT NULL);
