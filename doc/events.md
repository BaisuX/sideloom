# Sideloom 领域事件规范

## 1. 概述

Sideloom 将系统交互划分为三层职责（与具体实现模块对应，**不等同于事件命名空间**）：

| 层级 | 职责 | 典型实现 |
|------|------|----------|
| 接入层 | 内容生产、推送意图、鉴权上下文 | Obsidian 插件、MCP、SDK、Web、CLI、后端 |
| Core 服务层 | 设备/看板/同步状态编排、投递、快照 | Sideloom Core |
| 展示层 | 渲染、确认、轻交互反馈 | 手机/平板 Display App |

**领域事件只描述 Core 业务事实**；各接入层与展示层的「口语化事件」通过 Adapter 映射到本规范中的 `type`，并在 `source` 中标注来源。

## 2. 统一事件 Envelope

所有对外发布（WebSocket、事件总线、Webhook、MCP 通知映射）的事件均使用同一结构：

```ts
type SideloomEvent = {
  /** 事件实例 ID */
  id: string;
  /** 领域事件类型，见下文命名空间 */
  type: string;
  /** 事件 schema 版本，便于演进 */
  version: number;
  /** ISO 8601 */
  occurredAt: string;

  source: {
    type: "obsidian" | "mcp" | "sdk" | "web" | "cli" | "backend" | "mobile" | "system";
    id?: string;
    name?: string;
  };

  actor?: {
    type: "user" | "agent" | "service";
    id?: string;
  };

  /** 同一业务操作链（如一次 push） */
  correlationId?: string;
  /** 触发本事件的直接上游事件 id */
  causationId?: string;

  target?: {
    deviceId?: string;
    kanbanId?: string;
    pushRecordId?: string;
  };

  payload: Record<string, unknown>;

  auth?: {
    scopes?: string[];
  };
};
```

### 命名约定

- 格式：`{aggregate}.{action}` 或 `{aggregate}.{state}`，全小写，点号分隔。
- 聚合示例：`source`、`device`、`kanban`、`content`、`delivery`、`snapshot`、`resource`、`operation`。
- **禁止**在 `type` 中使用：`plugin:`、`mobile:`、`mcp:`、`obsidian` 等入口前缀。

### 反模式（不要采用）

```text
plugin:push-content
mcp:push-content
cli:push-content
web:push-content
```

应改为单一领域事件 + `source` 字段区分来源。

## 3. 领域事件目录

### 3.1 `source.*` — 接入方

| type | 方向 | 说明 |
|------|------|------|
| `source.registered` | 接入方 → Core | MCP/SDK/Web 等注册元数据 |
| `source.authenticated` | Core 内部 | 鉴权成功 |
| `source.permission.denied` | Core → 接入方 | 权限不足（如不可推送到某设备） |

### 3.2 `device.*` — 设备生命周期

| type | 方向 | 说明 |
|------|------|------|
| `device.pair.requested` | Display → Core | 扫码/配对请求，对应 `POST /api/devices/pair` |
| `device.paired` | Core → Display/接入方 | 配对成功，下发 token |
| `device.connected` | Display → Core | WebSocket 建连，`status = online` |
| `device.disconnected` | Core 内部 | WebSocket 断开，`status = offline` |
| `device.revoked` | Core → Display | token 吊销 |
| `device.auth.failed` | Core → Display | 鉴权失败 |

> MVP 对外可简写通知：`device.paired`、`device.connected`（在线）、`device.disconnected`（离线）。与主方案中 `device:online` / `device:offline` **语义等价**，协议层见 [protocol.md](./protocol.md)。

### 3.3 `content.*` — 内容提交与规范化

| type | 方向 | 说明 |
|------|------|------|
| `content.submitted` | 接入方 → Core | 外部提交原始内容（笔记片段、JSON、任务列表等） |
| `content.normalized` | Core 内部 | 统一为看板可渲染格式（Markdown/卡片 JSON） |

### 3.4 `kanban.*` — 看板 CRUD 与推送意图

| type | 方向 | 说明 |
|------|------|------|
| `kanban.created` | 接入方 → Core | `POST /api/kanbans` |
| `kanban.updated` | 接入方 → Core | `PUT /api/kanbans/:id` |
| `kanban.deleted` | 接入方 → Core | `DELETE /api/kanbans/:id` |
| `kanban.push.requested` | 接入方 → Core | 请求推送到设备，创建 `PushRecord` |
| `kanban.push.accepted` | Core 内部 | 参数与权限校验通过 |
| `kanban.push.rejected` | Core → 接入方 | 参数/权限/设备状态不满足 |

展示层渲染由 **`kanban.updated`**（WebSocket 载荷）驱动，见协议文档。

### 3.5 `delivery.*` — 投递状态机

| type | 方向 | 说明 |
|------|------|------|
| `delivery.started` | Core 内部 | 开始向目标设备投递 |
| `delivery.succeeded` | Core → 接入方 | 收到 Display ACK，`PushRecord.status = delivered` |
| `delivery.failed` | Core → 接入方 | 离线、超时、鉴权失败等 |
| `delivery.retry.scheduled` | Core 内部 | 安排重试（含接入方本地队列补推） |

### 3.6 `snapshot.*` — 断连双缓冲

| type | 方向 | 说明 |
|------|------|------|
| `snapshot.saved` | Core 内部 | 推送或更新时写入最近 3 条快照 |
| `snapshot.restored` | Core → Display | 重连后恢复最新状态 |

### 3.7 `resource.*` / `operation.*` — MCP 与长任务

| type | 方向 | 说明 |
|------|------|------|
| `resource.changed` | Core → 订阅方 | 映射 MCP `notifications/resources/updated` |
| `operation.progressed` | Core → 接入方 | 批量推送、AI 摘要等进度 |
| `operation.cancelled` | 接入方 → Core | 取消长任务 |

### 3.8 后续扩展（非 MVP）

| type | 说明 |
|------|------|
| `sync.conflict.detected` | 双向同步版本冲突 |
| `sync.conflict.resolved` | 用户选择解决策略 |
| `kanban.action.favorited` | 收藏（原 `mobile:double-tap-favorite`） |
| `display.mode.changed` | focus / time / content 模式切换 |
| `display.rotation.tick` | 多看板轮播 |
| `content.summarize.requested` | AI 摘要请求 |

## 4. MVP 核心事件集

第一批实现建议锁定以下类型（足以支撑 Obsidian → Core → 手机闭环，并为 MCP 预留扩展）：

```text
device.paired
device.connected          # 对外可通知为 online
device.disconnected       # 对外可通知为 offline
kanban.created
kanban.updated
kanban.push.requested
kanban.updated            # WebSocket 下行载荷（展示层）
kanban.acknowledged       # WebSocket 上行（原 kanban:ack）
delivery.succeeded
delivery.failed
snapshot.restored
```

### MVP 序列图

```mermaid
sequenceDiagram
    participant Adapter as 接入方(Obsidian)
    participant Core as Sideloom Core
    participant Display as 手机看板

    Display->>Core: device.pair.requested
    Core-->>Display: device.paired
    Display->>Core: device.connected (WS)
    Adapter->>Core: content.submitted / kanban.push.requested
    Core->>Core: snapshot.saved
    Core->>Display: kanban.updated
    Display-->>Core: kanban.acknowledged
    Core-->>Adapter: delivery.succeeded
```

## 5. 接入层事件映射

以下为**各层实现参考事件**与领域事件的对应关系。Adapter 在边界将左列转换为右列 `SideloomEvent`。

### 5.1 Obsidian 插件层

| 接入层事件（实现参考） | 领域事件 |
|------------------------|----------|
| `plugin:push-content` | `content.submitted` + `kanban.push.requested` |
| `plugin:auto-push` | `content.submitted`（`source` 含 auto_push 配置） |
| `plugin:update-kanban` | `kanban.updated` |
| `plugin:create-kanban` | `kanban.created` |
| `plugin:select-target-device` | 更新看板 `target_device`，随后 `kanban.push.requested` |
| `plugin:sync-status-received` | `delivery.succeeded` / `delivery.failed` |
| `plugin:cache-push` | 本地队列，无 Core 事件 |
| `plugin:retry-push` | `delivery.retry.scheduled` → 再次 `kanban.push.requested` |
| `plugin:ai-summarize-request` | `content.summarize.requested`（后续） |
| `device:online` / `device:offline`（WS 通知） | `device.connected` / `device.disconnected` |

### 5.2 Core 服务层（内部编排）

| 实现参考 | 领域事件 |
|----------|----------|
| `service:mdns-broadcast` | 无领域事件（基础设施） |
| `service:device-discovered` | 内部状态，可选 `device.discovered` |
| `kanban:push-requested` | `kanban.push.requested` |
| `push:delivered` | `delivery.succeeded` |
| `push:failed` | `delivery.failed` |
| `snapshot:saved` | `snapshot.saved` |
| `snapshot:restore` | `snapshot.restored` |
| `sync:conflict-detected` | `sync.conflict.detected` |
| `display-mode:changed` | `display.mode.changed` |

### 5.3 手机展示层

| 展示层事件（实现参考） | 领域事件 / 说明 |
|------------------------|-----------------|
| `mobile:discover-service` | 本地 mDNS，无 Core 事件 |
| `mobile:scan-qr` / `mobile:pair` | `device.pair.requested` |
| `mobile:ws-connect` | `device.connected` |
| `mobile:ws-reconnect` | `device.connected` + `snapshot.restored` |
| `mobile:ws-disconnect` | `device.disconnected` |
| `kanban:update`（WS） | `kanban.updated`（协议载荷名可保留，见 protocol） |
| `kanban:ack`（WS） | `kanban.acknowledged` |
| `mobile:render-kanban` | Display 内部，无 Core 事件 |
| `mobile:shake-clear` | Display 内部 |
| `mobile:double-tap-favorite` | `kanban.action.favorited`（后续） |
| `mobile:offline-standby` | Display 内部 |
| `mobile:restore-latest` | `snapshot.restored` |

## 6. MCP 与多接入方适配

### 6.1 结论

| 范围 | 是否足够 |
|------|----------|
| Obsidian → Core → 手机 MVP | 现有分层事件 **足够**，映射到 MVP 核心集即可 |
| MCP / SDK / Web / CLI / 后端长期统一接入 | 必须以 **本节领域事件 + Envelope** 为准，不能以插件事件为中心 |

### 6.2 MCP Tool → 领域事件

| MCP Tool | Core 命令 | 触发领域事件 |
|----------|-----------|----------------|
| `list_devices` | 查询设备 | — 或 `device.list.requested` |
| `list_kanbans` | 查询看板 | — 或 `kanban.list.requested` |
| `create_kanban` | 创建看板 | `kanban.created` |
| `update_kanban` | 更新看板 | `kanban.updated` |
| `push_kanban` | 推送看板 | `kanban.push.requested` |
| `push_content` | 临时内容推送 | `content.submitted` → `kanban.push.requested` |
| `get_delivery_status` | 查询投递 | — |
| `cancel_operation` | 取消任务 | `operation.cancelled` |

### 6.3 示例：同一推送，不同来源

```json
{
  "id": "evt_01HXYZ",
  "type": "kanban.push.requested",
  "version": 1,
  "occurredAt": "2026-05-25T10:00:00.000Z",
  "source": { "type": "mcp", "id": "claude-desktop", "name": "Claude" },
  "correlationId": "corr_abc",
  "target": { "kanbanId": "kb_1", "deviceId": "dev_living_room" },
  "payload": { "priority": "normal" }
}
```

```json
{
  "type": "kanban.push.requested",
  "source": { "type": "obsidian", "id": "sideloom-connector" },
  "correlationId": "corr_def",
  "target": { "kanbanId": "kb_2", "deviceId": "dev_living_room" },
  "payload": { "trigger": "one_click_push" }
}
```

## 7. 事件分组速查

| 分组 | 前缀 | 用途 |
|------|------|------|
| 接入 | `source.*` | 注册、鉴权、权限 |
| 设备 | `device.*` | 配对、连接、吊销 |
| 看板 | `kanban.*` | CRUD、推送请求 |
| 内容 | `content.*` | 提交、规范化 |
| 投递 | `delivery.*` | 投递、ACK、失败、重试 |
| 快照 | `snapshot.*` | 断连恢复 |
| 资源 | `resource.*` | MCP/SDK 订阅 |
| 操作 | `operation.*` | 长任务进度与取消 |

---

*版本：与主方案 MVP 对齐；WebSocket 帧级字段见 [protocol.md](./protocol.md)。*
