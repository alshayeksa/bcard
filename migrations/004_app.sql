-- Mobile apps: remote settings (forced update, site address), installed devices, daily counters, admin messages.
CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY, platform TEXT NOT NULL, version TEXT NOT NULL DEFAULT '', build INTEGER NOT NULL DEFAULT 0,
  lang TEXT NOT NULL DEFAULT '', country TEXT NOT NULL DEFAULT '', first_seen INTEGER NOT NULL, last_seen INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_devices_seen ON devices(last_seen);
CREATE TABLE IF NOT EXISTS stats (day TEXT NOT NULL, metric TEXT NOT NULL, k TEXT NOT NULL DEFAULT '', n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, metric, k));
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY, title_ar TEXT NOT NULL DEFAULT '', title_en TEXT NOT NULL DEFAULT '', body_ar TEXT NOT NULL DEFAULT '', body_en TEXT NOT NULL DEFAULT '',
  link TEXT NOT NULL DEFAULT '', platform TEXT NOT NULL DEFAULT 'all', starts_at INTEGER NOT NULL DEFAULT 0, ends_at INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1, created_at INTEGER NOT NULL
);
