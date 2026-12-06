CREATE TABLE recall_ai_user_quota (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  daily_window_started_at INTEGER NOT NULL,
  daily_generation_count INTEGER NOT NULL CHECK (daily_generation_count > 0)
);

CREATE TABLE recall_ai_global_quota (
  scope TEXT PRIMARY KEY NOT NULL CHECK (scope = 'project'),
  daily_window_started_at INTEGER NOT NULL,
  daily_generation_count INTEGER NOT NULL CHECK (daily_generation_count >= 0)
);
