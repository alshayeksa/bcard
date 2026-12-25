-- Push notifications: one token per installed app that opted in, and the result of sending a message as a notification.
CREATE TABLE IF NOT EXISTS push_tokens (
  device TEXT PRIMARY KEY, platform TEXT NOT NULL, token TEXT NOT NULL, sandbox INTEGER NOT NULL DEFAULT 0,
  lang TEXT NOT NULL DEFAULT 'ar', updated_at INTEGER NOT NULL
);
ALTER TABLE messages ADD COLUMN pushed_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE messages ADD COLUMN push_sent INTEGER NOT NULL DEFAULT 0;
ALTER TABLE messages ADD COLUMN push_failed INTEGER NOT NULL DEFAULT 0;
