ALTER TABLE oauth_states ADD COLUMN nonce TEXT;
PRAGMA foreign_keys = ON;
CREATE TABLE oidc_identities (
  issuer TEXT NOT NULL,
  subject TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (issuer, subject),
  UNIQUE (user_id)
);
CREATE INDEX oidc_identities_user_id_idx ON oidc_identities(user_id);
CREATE TABLE pending_oidc_bindings (
  token_hash TEXT PRIMARY KEY NOT NULL,
  issuer TEXT NOT NULL,
  subject TEXT NOT NULL,
  profile_login TEXT NOT NULL,
  profile_display_name TEXT,
  profile_avatar_url TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  github_reauth_target_user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  github_oauth_state_hash TEXT UNIQUE,
  github_reauthenticated_github_id TEXT,
  github_reauthenticated_at TEXT
);
CREATE UNIQUE INDEX pending_oidc_bindings_identity_idx ON pending_oidc_bindings(issuer, subject);
CREATE INDEX pending_oidc_bindings_expiry_idx ON pending_oidc_bindings(expires_at);
