-- Cairn Cloudflare D1 Schema (100% Live Auth, Sessions & Real On-Chain TX Log)
-- Zero seeded balances, zero mock pledges, zero fake helpers.
-- Sessions store only SHA-256 hashes of opaque 32-byte CSPRNG tokens.

CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  wallet_address TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  theme TEXT NOT NULL DEFAULT 'dark' CHECK(theme IN ('dark','light')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  id_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  user_agent TEXT
);

CREATE TABLE IF NOT EXISTS auth_challenges (
  nonce TEXT PRIMARY KEY,
  wallet_address TEXT NOT NULL,
  message TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);

CREATE TABLE IF NOT EXISTS saved_txs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  tx_hash TEXT NOT NULL,
  kind TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_account_id ON sessions(account_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_auth_challenges_expires_at ON auth_challenges(expires_at);
CREATE INDEX IF NOT EXISTS idx_saved_txs_account_id ON saved_txs(account_id);

CREATE TABLE IF NOT EXISTS vault_labels (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  target_address TEXT NOT NULL,
  label TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(account_id, target_address)
);

CREATE INDEX IF NOT EXISTS idx_vault_labels_account_id ON vault_labels(account_id);
