CREATE TABLE cloud_data_write_quota (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  burst_window_started_at INTEGER NOT NULL,
  burst_write_count INTEGER NOT NULL CHECK (burst_write_count > 0),
  daily_window_started_at INTEGER NOT NULL,
  daily_write_count INTEGER NOT NULL CHECK (daily_write_count > 0)
);
