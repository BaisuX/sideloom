---
change-id: add-persistence-recovery
---

# Design: add-persistence-recovery

## Architecture

在 Core 服务层引入 SQLite 持久化层，替换内存存储。使用 `better-sqlite3` 同步 API 简化实现。

```
core/src/
├── infra/
│   ├── database.ts      # SQLite 连接与迁移
│   ├── migrations/      # Schema 迁移脚本
│   │   └── 001_init.sql
│   └── store.ts         # 存储接口 → SQLite 实现
```

## Key Decisions

1. **better-sqlite3**：同步 API，无需 async/await 复杂性，MVP 阶段性能足够。
2. **Repository 模式**：定义 `IClientStore`、`IKanbanStore`、`IDeliveryStore`、`ISnapshotStore` 接口，内存/SQLite 实现可切换。
3. **快照按 displayId + kanbanId 维度**：而非仅 kanbanId，确保多 Display 各自恢复自己的内容。
4. **保留最近 N 条快照**：默认 N=3，避免无限增长。

## Schema

```sql
CREATE TABLE clients (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  role TEXT NOT NULL,
  capabilities TEXT DEFAULT '[]',
  token TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'offline',
  last_seen_at TEXT NOT NULL
);

CREATE TABLE displays (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id),
  name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'offline',
  capabilities TEXT DEFAULT '[]',
  current_kanban_id TEXT,
  last_seen_at TEXT NOT NULL,
  last_ack_at TEXT
);

CREATE TABLE kanbans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  content TEXT NOT NULL,
  config TEXT DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'active',
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE display_subscriptions (
  id TEXT PRIMARY KEY,
  display_id TEXT NOT NULL REFERENCES displays(id),
  kanban_id TEXT NOT NULL REFERENCES kanbans(id),
  mode TEXT NOT NULL DEFAULT 'on_demand',
  priority INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1,
  last_delivered_version INTEGER
);

CREATE TABLE deliveries (
  id TEXT PRIMARY KEY,
  kanban_id TEXT NOT NULL REFERENCES kanbans(id),
  display_id TEXT NOT NULL REFERENCES displays(id),
  kanban_version INTEGER NOT NULL,
  content_snapshot TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  source_client_id TEXT,
  pushed_at TEXT NOT NULL,
  delivered_at TEXT
);

CREATE TABLE snapshots (
  id TEXT PRIMARY KEY,
  kanban_id TEXT NOT NULL REFERENCES kanbans(id),
  display_id TEXT NOT NULL REFERENCES displays(id),
  version INTEGER NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);
```

## Validation

- Core 重启后 Client/token、Kanban、Delivery、Snapshot 不丢
- Display 重连仅恢复自己的最新内容
