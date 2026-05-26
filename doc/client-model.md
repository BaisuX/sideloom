# Sideloom Client 注册模型

## 1. 结论

**看板端（Display）也必须注册到服务层**，与 Obsidian 插件、Web、CLI、MCP 等接入方共用统一注册入口，但**注册语义不同**：

| 接入类型 | 语义 |
|----------|------|
| 数据提供端（Producer / Controller） | 我是谁、我能提交什么内容、我能控制哪些看板 |
| 看板端（Display） | 我是谁、我能显示什么、是否在线、我能接收哪些推送 |

可以统一注册，**不要把看板端建模成普通数据源**。

---

## 2. 统一抽象：`Client` + `role`

所有接入方抽象为 `Client`，用 `role` 区分能力：

```ts
type ClientRole = "producer" | "display" | "controller" | "observer";
```

| role | 典型接入方 | 说明 |
|------|------------|------|
| `display` | 手机/平板 App、网页看板、桌面悬浮窗、电子墨水屏 | 接收并展示内容，上报 ACK / 轻交互 |
| `producer` | Obsidian 插件、后端 SDK、CLI | 提交内容、创建/更新看板 |
| `controller` | Web 管理面板、MCP（带写权限）、部分 SDK | 配置、推送、设备/看板管理 |
| `observer` | 只读 MCP、监控、日志订阅 | 查询状态，不修改 |

**看板端：**

```ts
role: "display"
```

**插件、Web、后端 SDK、CLI、MCP Server（写操作）：**

```ts
role: "producer" | "controller"
```

后续「网页看板端」「桌面悬浮窗」「电子墨水屏」仅需 `kind` 不同、`role = display`，无需重新设计模型。

---

## 3. 为什么看板端也要注册

| 原因 | 说明 |
|------|------|
| 鉴权 | 服务层必须确认该手机/平板有权接收内容 |
| 设备寻址 | 推送需明确目标：客厅屏、桌面屏、旧手机等 |
| 状态管理 | 在线、离线、前台、后台、最后活跃时间 |
| 能力协商 | 各端支持的 Markdown、图片、PDF、手势、语音、常亮等可能不同 |
| 投递确认 | `delivery.succeeded` 须绑定具体 display client |
| 断连恢复 | 重连后按设备身份恢复对应快照 |
| 多屏路由 | 书房屏、会议屏、厨房屏等依赖注册模型 |
| 权限隔离 | 部分数据源仅允许推送到指定看板端 |

---

## 4. 数据模型

### 4.1 `SideloomClient`（统一注册表）

```ts
type SideloomClient = {
  id: string;
  name: string;
  kind:
    | "obsidian"
    | "web"
    | "cli"
    | "mcp"
    | "sdk"
    | "mobile"
    | "tablet"
    | "browser-display";
  role: ClientRole;
  capabilities: string[];
  token: string;
  status: "online" | "offline" | "revoked";
  lastSeenAt: string;
};
```

### 4.2 示例：看板端（Display）

```json
{
  "id": "display_living_room_phone",
  "name": "Living Room Display",
  "kind": "mobile",
  "role": "display",
  "capabilities": [
    "render.markdown",
    "render.cards",
    "interaction.ack",
    "interaction.favorite",
    "display.wakelock"
  ],
  "token": "<bearer>",
  "status": "online",
  "lastSeenAt": "2026-05-25T08:00:00.000Z"
}
```

### 4.3 示例：插件端（Producer）

```json
{
  "id": "obsidian_macbook",
  "name": "Obsidian on MacBook",
  "kind": "obsidian",
  "role": "producer",
  "capabilities": [
    "content.markdown",
    "content.tasks",
    "kanban.create",
    "kanban.push"
  ],
  "token": "<bearer>",
  "status": "online",
  "lastSeenAt": "2026-05-25T08:00:00.000Z"
}
```

### 4.4 能力字符串约定（节选）

| 前缀 | 示例 | 适用 role |
|------|------|-----------|
| `render.*` | `render.markdown`, `render.cards` | display |
| `interaction.*` | `interaction.ack`, `interaction.favorite` | display |
| `display.*` | `display.wakelock`, `display.rotation` | display |
| `content.*` | `content.markdown`, `content.tasks` | producer |
| `kanban.*` | `kanban.create`, `kanban.push` | producer / controller |
| `admin.*` | `admin.devices`, `admin.kanbans` | controller |

注册或重连时可上报 `capabilities`；变更触发 `client.capabilities.updated`。

---

## 5. 服务层关系模型

主方案附录中的 `Device` 在实现上应归入 **`Client`（role = display）**。

**`Display` 不包含 `Kanban`**：Display 是展示终端，Kanban 是内容对象；二者通过 `Subscription`、`Delivery`、`currentKanbanId` 与运行态缓存关联。详见 [domain-model.md](./domain-model.md)。

```text
Client           所有接入方：插件、MCP、Web、CLI、手机看板
  ├─ Display     role = display（展示终端，非内容容器）
  └─ Producer    role = producer | controller

Kanban           内容 / 视图对象（独立实体）
Subscription     Display ↔ Kanban 多对多绑定
Delivery         一次 Kanban → Display 的投递
```

| 实体 | 说明 |
|------|------|
| `Client` | 持久化注册与鉴权主体 |
| `Display` | `Client` 的展示侧视图 + `currentKanbanId` 等（见 domain-model） |
| `Producer` | `Client` 的内容提供侧角色 |
| `Kanban` | 看板内容，**不**嵌在 Display 内 |
| `DisplaySubscription` | 订阅、轮播、固定显示配置 |
| `Delivery` / `PushRecord` | `kanbanId` + `displayId` + 版本快照 |

**迁移说明**：MVP API 路径 `/api/devices/*` 可保留别名；领域事件与内部存储优先使用 `clientId` / `displayId`。

---

## 6. 注册与生命周期事件

### 6.1 通用 Client 事件

```text
client.register.requested
client.registered
client.authenticated
client.connected
client.disconnected
client.capabilities.updated
client.revoked
```

与 [event-model.md](./event-model.md) 中 `device.paired` / `device.connected` 的映射：

| 旧领域/传输名 | 新推荐（Client 模型） |
|---------------|----------------------|
| `device.paired` | `client.registered`（display 场景可同时发 `display.paired`） |
| `device.connected` | `client.connected` |
| `device.disconnected` | `client.disconnected` |
| `device.revoked` | `client.revoked` |
| `source.authenticated` | `client.authenticated` |

### 6.2 Display 专属事件

```text
display.paired          # 扫码/配对完成，已签发 token
display.ready           # 前台就绪，可接收推送
display.heartbeat       # 存活与前台/后台状态（可选）
display.render.ack      # 渲染完成，对应 delivery.succeeded 的展示侧事实
display.interaction.received   # 收藏、手势等（后续）
display.snapshot.restored      # 重连后恢复快照
```

### 6.3 Producer / Controller 专属事件

```text
producer.registered
producer.content.submitted
producer.permission.denied
producer.operation.cancelled
```

`producer.content.submitted` 与领域事件 `content.submitted` 等价；Adapter 层可使用 `producer.*` 前缀便于审计，Core 总线统一为 `content.submitted`。

---

## 7. 注册流程（MVP）

```mermaid
sequenceDiagram
    participant Display as Display (role=display)
    participant Core as Sideloom Core
    participant Producer as Producer (role=producer)

    Display->>Core: client.register.requested (pairingToken)
    Core-->>Display: client.registered / display.paired
    Display->>Core: client.connected (WebSocket)
    Note over Display,Core: display.ready

    Producer->>Core: client.authenticated (已有 token 或注册)
    Producer->>Core: producer.content.submitted
    Core->>Display: delivery.started → kanban:update
    Display-->>Core: display.render.ack
    Note over Core: delivery.succeeded
```

**数据提供端**首次接入：管理面板或 OAuth/API Key 流程 → `client.registered` + `role: producer | controller`。

**看板端**首次接入：扫码配对 → `display.paired` + `client.registered`。

---

## 8. 与协议、事件文档的关系

| 文档 | 关联 |
|------|------|
| [protocol.md](./protocol.md) | Envelope 中 `source.type` 对应 `Client.kind`；`source.id` 对应 `Client.id` |
| [event-model.md](./event-model.md) / [events.md](./events.md) | `delivery.*` 的 `target.deviceId` 应逐步改为 `target.clientId`（display） |
| 主方案 `Device` 表 | 字段映射见下表 |

| Device（主方案） | Client（本模型） |
|------------------|------------------|
| `id` | `id` |
| `name` | `name` |
| `type` phone \| tablet | `kind` mobile \| tablet |
| `token` | `token` |
| `status` | `status`（online \| offline \| revoked） |
| `last_seen` | `lastSeenAt` |
| — | `role` = display |
| — | `capabilities` |

---

## 9. 设计原则（摘要）

1. **统一注册、区分语义**：同一 `Client` 表与注册 API，`role` 决定行为与权限。
2. **Display 是一等公民**：与 Producer 同级注册，而非「被推送的匿名设备」。
3. **能力协商**：避免向不支持 PDF 的端强推 PDF；由 `capabilities` 与 `kanban.push.rejected` 处理。
4. **扩展友好**：新形态看板端只增 `kind` + `capabilities`，不增平行注册体系。
