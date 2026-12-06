ALTER TABLE oauth_states ADD COLUMN rate_limit_key_hash TEXT;
ALTER TABLE oauth_states ADD COLUMN consumed_at TEXT;

CREATE INDEX oauth_states_rate_limit_window_idx
  ON oauth_states(rate_limit_key_hash, created_at);
