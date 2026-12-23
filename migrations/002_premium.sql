CREATE TABLE IF NOT EXISTS premium_names (slug TEXT PRIMARY KEY, category TEXT NOT NULL, price INTEGER);
CREATE TABLE IF NOT EXISTS premium_prices (category TEXT PRIMARY KEY, price INTEGER);
CREATE TABLE IF NOT EXISTS name_grants (slug TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS name_requests (
  id TEXT PRIMARY KEY, slug TEXT NOT NULL, user_id TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new', created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_name_requests_status ON name_requests(status, created_at);
CREATE INDEX IF NOT EXISTS idx_name_requests_user ON name_requests(user_id);
