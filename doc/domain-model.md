# Sideloom 领域模型：Display 与 Kanban

## 1. 结论

**`Display` 和 `Kanban` 不是同一类东西。**

```text
Display = 展示终端
Kanban  = 被展示的内容 / 视图对象
```

- `Display` **不包含** `Kanban` 本体。
- `Display` 可以**绑定、订阅、当前显示、缓存、渲染**某些 `Kanban`。
- 两者是**关联关系**，不是包含关系。

---

## 2. Display：展示终端

### 2.1 是什么

展示终端 / 客户端实例，例如：

```text
客厅旧手机
桌面 iPad
网页展示屏
电子墨水屏
```

在注册模型中，`Display` 对应 `Client` 且 `role = "display"`（见 [client-model.md](./client-model.md)）。领域上单独建模是为了表达**展示侧状态**，而非把 Kanban 嵌进设备。

### 2.2 关心什么

```text
我是谁
我是否在线
我支持什么渲染能力
我当前在显示哪个看板
我能否接收推送
我最后一次 ACK 是什么时候
```

### 2.3 核心字段

```ts
type Display = {
  id: string;
  /** 关联统一注册表 Client.id */
  clientId: string;
  name: string;
  status: "online" | "offline";
  capabilities: string[];
  /** 当前正在渲染的看板，非所有权 */
  currentKanbanId?: string;
  lastSeenAt: string;
  /** 可选：最后一次成功 ACK 的投递 */
  lastAckAt?: string;
};
```

`currentKanbanId` 仅表示**运行态焦点**，不表示 Display 拥有该 Kanban。

---

## 3. Kanban：内容 / 视图对象

### 3.1 是什么

可被创建、更新、推送、订阅的**内容单元**，例如：

```text
今日待办
会议摘要
番茄钟状态
Obsidian 当前笔记摘要
明日计划
```

### 3.2 关心什么

```text
内容是什么
类型是什么
布局配置是什么
版本是多少
是否暂停
应该推送给谁（通过 Subscription / 单次 Delivery 表达）
```

### 3.3 核心字段

```ts
type Kanban = {
  id: string;
  name: string;
  type: "schedule" | "task" | "note" | "custom";
  content: string;
  config: Record<string, unknown>;
  status: "active" | "paused" | "archived";
  version: number;
  updatedAt: string;
};
```

与主方案附录 A 的 `Kanban` 表一致；`target_device` 等路由字段建议逐步迁移到 **Subscription** 或推送时的 `Delivery` 目标，避免把路由写死在 Kanban 上（多 Display 场景）。

---

## 4. 关系：多对多 + 中间表

### 4.1 Cardinality

```text
一个 Display 可以显示多个 Kanban
一个 Kanban 可以推送到多个 Display
```

### 4.2 DisplaySubscription（绑定 / 订阅）

```ts
type DisplaySubscription = {
  id: string;
  displayId: string;
  kanbanId: string;
  mode: "pinned" | "rotation" | "on_demand";
  priority: number;
  enabled: boolean;
  /** 该 Display 上已送达的版本，用于增量推送与断连恢复 */
  lastDeliveredVersion?: number;
};
```

| mode | 含义 |
|------|------|
| `pinned` | 固定显示该 Kanban（如桌面 iPad 当前笔记摘要） |
| `rotation` | 参与轮播（如客厅手机：今日待办、日程、天气） |
| `on_demand` | 仅在被推送或手动切换时显示 |

**示例：**

```text
客厅手机订阅：今日待办、日程、天气        → rotation
桌面 iPad 固定：当前笔记摘要              → pinned
网页看板轮播：会议纪要、项目进度、明日计划 → rotation
```

### 4.3 Delivery（单次投递）

一次 **Kanban 版本** 到 **某个 Display** 的投递记录（对应主方案 `PushRecord`）：

```ts
type Delivery = {
  id: string;
  kanbanId: string;
  displayId: string;
  kanbanVersion: number;
  contentSnapshot: string;
  status: "pending" | "delivered" | "failed";
  sourceClientId?: string;
  pushedAt: string;
  deliveredAt?: string;
};
```

领域事件 `delivery.succeeded` 绑定 `deliveryId` + `displayId`。

### 4.4 关系图

```text
Producer → Kanban → Delivery → Display
                    ↘ Subscription ↗
```

```mermaid
erDiagram
    Client ||--o| Display : "role=display"
    Client ||--o| Producer : "role=producer|controller"
    Display ||--o{ DisplaySubscription : subscribes
    Kanban ||--o{ DisplaySubscription : subscribed_by
    Kanban ||--o{ Delivery : pushed_as
    Display ||--o{ Delivery : receives
    Producer ||--o{ Kanban : creates_updates
```

---

## 5. 运行态缓存（非所有权）

概念上 Display **不包含** Kanban；实现上可为断连恢复保留缓存：

```ts
type DisplayRuntimeState = {
  displayId: string;
  currentKanbanId?: string;
  cachedKanbanSnapshots: Array<{
    kanbanId: string;
    version: number;
    contentSnapshot: string;
  }>;
};
```

对应主方案 `SyncSnapshot`（最近 N 条快照 per kanban + display 维度）。这是**运行态 / 持久化缓存**，不是 Display 对 Kanban 的所有权。

---

## 6. 推荐实体边界

```text
Client         所有接入方（注册、鉴权、capabilities）
Producer       能提交内容的一类 Client（逻辑角色）
Display        能展示内容的一类 Client（逻辑角色 + 展示态字段）
Kanban         可被展示 / 推送的内容单元
Subscription   Display ↔ Kanban 多对多绑定
Delivery       一次 Kanban → Display 的投递
```

**职责分工：**

```text
Producer  创建 / 更新 Kanban
Service   管理 Kanban、Subscription、路由与 Delivery
Display   订阅 / 接收 / 渲染 Kanban
```

---

## 7. 与 Client 模型的关系

| 概念 | 存储建议 |
|------|----------|
| `Client` | 单表，`role` 区分 producer / display / … |
| `Display` | `Client` 扩展表或视图 + `Display` 专属字段（`currentKanbanId` 等） |
| `Kanban` | 独立表 |
| `DisplaySubscription` | 独立关联表 |
| `Delivery` | 独立表（即 PushRecord，含 `displayId`） |

**不要**在 `Display` 文档或 API 里嵌套完整 `Kanban` 对象作为子资源所有权；读取当前内容应通过：

- `GET /displays/:id/runtime` → `DisplayRuntimeState`
- `GET /kanbans/:id` → `Kanban`
- `GET /displays/:id/subscriptions` → `DisplaySubscription[]`

---

## 8. 相关文档

| 文档 | 内容 |
|------|------|
| [client-model.md](./client-model.md) | Client 注册、`role`、为何 Display 须注册 |
| [event-model.md](./event-model.md) | `kanban.*`、`delivery.*`、`display.*` 事件 |
| [protocol.md](./protocol.md) | REST / WebSocket 与 Envelope |
