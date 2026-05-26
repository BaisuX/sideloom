# Sideloom 实现路线图

## 1. 核心判断

开发应以 **Core 服务层为轴心**：先锁定统一领域模型、事件 Envelope、REST/WebSocket 协议，再分别接入 Producer/Controller 和 Display。

**不要让 Obsidian 插件或手机端事件名反向主导架构。**

---

## 2. 设计依据

| 原则 | 说明 | 文档 |
|------|------|------|
| Display ≠ Kanban | Display 是展示终端，Kanban 是内容对象；通过 `Subscription`、`Delivery` 关联 | [domain-model.md](./domain-model.md) |
| 统一 Client | 所有接入方注册为 `Client`，`role = producer \| display \| controller \| observer` | [client-model.md](./client-model.md) |
| 领域事件 | 不带 `plugin:`、`mobile:`、`mcp:` 前缀；来源写入 Envelope `source.type` | [event-model.md](./event-model.md)、[protocol.md](./protocol.md) |
| MVP 闭环 | 配对 → 连接 → 推送 → ACK → `delivery.succeeded` | [README.md](./README.md)、[event-model.md](./event-model.md) |

---

## 3. 整体开发路径

### 阶段 1：契约层先行

**目标**：共享类型与事件常量成为全仓库唯一真相源。

| 交付物 | 内容 |
|--------|------|
| 共享类型 | `SideloomEvent`、`SideloomClient`、`Display`、`Kanban`、`DisplaySubscription`、`Delivery` |
| 事件常量 | `client.*`、`content.*`、`kanban.*`、`delivery.*`、`snapshot.*` |
| 兼容策略 | 内部 `clientId` / `displayId`；MVP REST/WS 可保留 `/devices/*`、`kanban:update`、`kanban:ack` 作为传输别名 |

**验证点**

- Schema 单测、事件样例 JSON 校验通过
- 禁止在公开 SDK/API 中暴露 `plugin:*`、`mobile:*` 常量

**建议路径**：`packages/shared` 或 `core/src/domain/types`

---

### 阶段 2：核心服务层 MVP

**目标**：不依赖 Obsidian/Flutter 即可用 `curl` + WS 客户端跑通主链路。

| 模块 | 能力 |
|------|------|
| Client 注册与鉴权 | 配对 token、Display 注册、Producer/API token |
| Kanban CRUD | 创建、更新、版本递增、`active \| paused \| archived` |
| Delivery 状态机 | `pending → delivered \| failed`；记录 `contentSnapshot`、`kanbanVersion`、`displayId` |
| REST | 见下表 |
| WebSocket Hub | Display token 建连、在线状态、`kanban:update` 下发、`kanban:ack` 回收 |

**MVP REST（可与主方案附录 C 对齐）**

| 方法 | 路径 |
|------|------|
| POST | `/api/devices/pair` |
| GET | `/api/devices` |
| POST | `/api/kanbans` |
| PUT | `/api/kanbans/:id` |
| POST | `/api/kanbans/:id/push` |
| POST | `/api/push` |
| GET | `/api/push-records/:id` |

**验证点**

- `curl + ws client` 跑通：配对 → 建连 → push → ack
- 一次 push 产生领域事件链：`kanban.push.requested` → `delivery.started` → `delivery.succeeded`

---

### 阶段 3：展示层 MVP

**目标**：最小 Display 客户端（**Web/PWA 优先**，见 [tech-stack.md](./tech-stack.md)），不急于 Flutter 完整 App。

| 能力 | 说明 |
|------|------|
| 配对 | 手动输入 / 扫码 pairing token，保存 bearer token |
| WebSocket | 连接 Core，接收 `kanban:update` |
| 渲染 | Markdown 或纯文本；成功后发 `kanban:ack` |
| 重连 | 前台恢复连接；消费 `snapshot:restore` 或最新 `kanban:update` |

**验证点**

- Display 离线时 push → `failed` 或保持 `pending`（策略需在 Core 配置并文档化）
- 重连后恢复**该 Display** 最新快照（非其他屏内容）
- ACK 绑定具体 `deliveryId` / `displayId`

---

### 阶段 4：接入层 MVP

**目标**：所有内容入口经 Core，不绕过服务层。

| 接入方 | 优先级 | 映射 |
|--------|--------|------|
| 通用 SDK / CLI 或最小 Obsidian Adapter | 第一 | 一键推送 → `content.submitted` → `kanban.push.requested` |
| MCP Adapter | 第二 | `list_devices`、`list_kanbans`、`create_kanban`、`update_kanban`、`push_kanban`、`push_content`、`get_delivery_status` |

**验证点**

- Obsidian、CLI、MCP 推送同类内容时，领域事件类型一致，仅 `source.type` 分别为 `obsidian`、`cli`、`mcp`

---

### 阶段 5：持久化与恢复

**目标**：Core 重启与 Display 重连不丢状态。

| 表 / 实体 | 说明 |
|-----------|------|
| `clients` | 注册与 token |
| `displays` | 或 display 视图 + `currentKanbanId` 等 |
| `kanbans` | 内容与版本 |
| `display_subscriptions` | 多对多绑定（阶段 6 可先行建表） |
| `deliveries` | 投递记录 |
| `snapshots` | 按 **`displayId + kanbanId`** 保留最近 N 条 |

**验证点**

- Core 重启后 Client/token、Kanban、Delivery、Snapshot 不丢
- Display 重连仅恢复**自己的**最新内容

---

### 阶段 6：多看板与管理能力

**目标**：路由从 Kanban 字段迁到 Subscription。

| 能力 | 说明 |
|------|------|
| `DisplaySubscription` | `pinned`、`rotation`、`on_demand` |
| Web 管理面板 | `role = controller`，仅调用 Core：设备、看板、订阅、投递状态 |

**验证点**

- 一个 Kanban 可推送到多个 Display
- 一个 Display 可轮播多个 Kanban
- `target_device` 不再写死在 Kanban 本体

---

## 4. 推荐开发顺序

```text
共享契约 / types
  → Core REST + 事件总线
  → Core WS + Delivery
  → Display 最小客户端
  → Obsidian / CLI 最小接入
  → SQLite 持久化
  → MCP Adapter
  → 管理面板 / 多看板订阅
  → 离线恢复与扩展交互
```

```mermaid
flowchart LR
  A[契约 types] --> B[Core REST]
  B --> C[Core WS + Delivery]
  C --> D[Display MVP]
  D --> E[Producer Adapter]
  E --> F[SQLite]
  F --> G[MCP]
  G --> H[Controller Web + Subscription]
```

---

## 5. 关键验收门（MVP Definition of Done）

MVP **不以页面数量为准**，以以下链路为准：

| # | 验收项 |
|---|--------|
| 1 | Display 配对成功，注册为 `role = display` |
| 2 | Producer（或 CLI）推送内容 |
| 3 | Core 创建/更新 Kanban 与 Delivery（`pending`） |
| 4 | Display 收到传输层 `kanban:update` |
| 5 | Display 返回 `kanban:ack` |
| 6 | Core 将 Delivery 标记为 `delivered`，发出 `delivery.succeeded` |
| 7 | `GET /api/push-records/:id`（或等价查询）返回 `delivered` 状态 |

**领域事件链（日志或测试断言）**

```text
client.registered (display)
client.connected
content.submitted          # 或 kanban.updated
kanban.push.requested
delivery.started
delivery.succeeded
```

---

## 6. 反模式（开发过程中避免）

| 反模式 | 正确做法 |
|--------|----------|
| 插件直连手机 WebSocket | 一律经 Core |
| 在 Flutter 定义 `mobile:push` 并回写 Core 事件名 | Adapter 映射到 `content.submitted` 等 |
| `Display` 表嵌套 `Kanban` JSON 所有权 | 关联表 + Delivery + Runtime 缓存 |
| 快照仅按 `kanbanId` | 按 `displayId + kanbanId` |
| 先写 Obsidian UI 再补 Core API | 阶段 2 完成后再做阶段 4 |

---

## 7. 相关文档

| 文档 | 用途 |
|------|------|
| [tech-stack.md](./tech-stack.md) | Node/Fastify/SQLite/ws、Web Display MVP、暂缓 Flutter/CRDT |
| [domain-model.md](./domain-model.md) | 实体与关系 |
| [client-model.md](./client-model.md) | 注册与 role |
| [event-model.md](./event-model.md) | 事件清单与 MVP 映射 |
| [events.md](./events.md) | Envelope 与命名空间细则 |
| [protocol.md](./protocol.md) | REST/WS/MCP |
| [Sideloom - 多端协同看板系统设计方案.md](../Sideloom%20-%20多端协同看板系统设计方案.md) | 产品 MVP 边界与里程碑 |
