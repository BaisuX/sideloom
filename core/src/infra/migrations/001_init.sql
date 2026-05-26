CREATE TABLE IF NOT EXISTS clients (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  kind        TEXT NOT NULL,
  role        TEXT NOT NULL,
  capabilities TEXT NOT NULL DEFAULT '[]',
  token       TEXT NOT NULL UNIQUE,
  status      TEXT NOT NULL DEFAULT 'offline',
  last_seen_at TEXT NOT NULL,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS displays (
  id               TEXT PRIMARY KEY,
  client_id        TEXT NOT NULL UNIQUE REFERENCES clients(id),
  name             TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'offline',
  capabilities     TEXT NOT NULL DEFAULT '[]',
  current_kanban_id TEXT,
  last_seen_at     TEXT NOT NULL,
  last_ack_at      TEXT
);

CREATE TABLE IF NOT EXISTS kanbans (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  type       TEXT NOT NULL DEFAULT 'custom',
  content    TEXT NOT NULL DEFAULT '',
  config     TEXT NOT NULL DEFAULT '{}',
  status     TEXT NOT NULL DEFAULT 'active',
  version    INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS display_subscriptions (
  id         TEXT PRIMARY KEY,
  display_id TEXT NOT NULL REFERENCES displays(id),
  kanban_id  TEXT NOT NULL REFERENCES kanbans(id),
  mode       TEXT NOT NULL DEFAULT 'pinned',
  priority   INTEGER NOT NULL DEFAULT 0,
  enabled    INTEGER NOT NULL DEFAULT 1,
  last_delivered_version INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(display_id, kanban_id)
);

CREATE TABLE IF NOT EXISTS deliveries (
  id               TEXT PRIMARY KEY,
  kanban_id        TEXT NOT NULL REFERENCES kanbans(id),
  display_id       TEXT NOT NULL REFERENCES displays(id),
  client_id        TEXT,
  kanban_version   INTEGER NOT NULL,
  content_snapshot TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'pending',
  correlation_id   TEXT,
  created_at       TEXT NOT NULL,
  delivered_at     TEXT,
  failed_at        TEXT
);

CREATE TABLE IF NOT EXISTS snapshots (
  id         TEXT PRIMARY KEY,
  display_id TEXT NOT NULL REFERENCES displays(id),
  kanban_id  TEXT NOT NULL REFERENCES kanbans(id),
  content    TEXT NOT NULL,
  sequence   INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_clients_token ON clients(token);
CREATE INDEX IF NOT EXISTS idx_displays_client_id ON displays(client_id);
CREATE INDEX IF NOT EXISTS idx_deliveries_display_id ON deliveries(display_id);
CREATE INDEX IF NOT EXISTS idx_snapshots_display_kanban ON snapshots(display_id, kanban_id);
CREATE INDEX IF NOT EXISTS idx_display_subscriptions_display ON display_subscriptions(display_id);
CREATE INDEX IF NOT EXISTS idx_display_subscriptions_kanban ON display_subscriptions(kanban_id);
