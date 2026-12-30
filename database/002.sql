CREATE TABLE IF NOT EXISTS timings(
 job TEXT PRIMARY KEY REFERENCES jobs(id) ON DELETE CASCADE,
 kind TEXT NOT NULL, submitted REAL, started REAL, finished REAL
);
PRAGMA user_version=2;
