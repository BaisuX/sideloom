# Sideloom 协议规范

本文定义跨 Adapter（Obsidian、MCP、Web SDK、后端 SDK、CLI、Display App）与 Sideloom Core 之间的**统一事件 Envelope**、**REST**、**WebSocket** 及 **MCP 映射**。

---

## 1. 事件 Envelope

所有进入 Core 事件总线（或审计日志）的消息使用同一结构：

```ts
type SideloomEvent = {
  /** 事件实例 ID */
  id: string;
  /** 领域事件类型，如 kanban.push.requested */
  type: string;
  /** 事件 schema 版本 */
  version: number;
  /** ISO 8601 */
  occurredAt: string;

  /** 接入方，禁止用 type 字段表达 plugin/mobile */
  source: {
    type: "obsidian" | "mcp" | "sdk" | "web" | "cli" | "backend" | "mobile" | "system";
    id?: string;
    name?: string;
  };

  /** 触发者 */
  actor?: {
    type: "user" | "agent" | "service";
    id?: string;
  };

  /** 关联同一业务流程的多条事件 */
  correlationId?: string;
  /** 引发本事件的上一事件 ID */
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

### 1.1 字段约定

| 字段 | 要求 |
|------|------|
| `type` | 小写 + 点分，如 `delivery.succeeded` |
| `version` | 从 `1` 起；破坏性变更递增 |
| `source.type` | 必填；区分 Adapter，**不**写入事件 type |
| `correlationId` | 推送、重试、MCP tool 调用链路必填 |
| `payload` | 仅放业务数据；禁止重复 Envelope 元数据 |

### 1.2 示例：MCP 推送内容

```json
{
  "id": "evt_01HQXYZ",
  "type": "content.submitted",
  "version": 1,
  "occurredAt": "2026-05-25T08:00:00.000Z",
  "source": {
    "type": "mcp",
    "id": "claude-desktop",
    "name": "Claude Desktop"
  },
  "actor": {
    "type": "agent",
    "id": "default"
  },
  "correlationId": "corr_abc123",
  "target": {
    "deviceId": "dev_living_room",
    "kanbanId": "kb_today"
  },
  "payload": {
    "format": "markdown",
    "body": "## 今日重点\n- 完成 MVP 联调"
  }
}
```

---

## 2. REST API

与主方案附录 C 一致；所有写操作在成功后由 Core 发出对应领域事件（可通过 SSE/Webhook/内部总线暴露给 Adapter）。

### 2.1 基础约定

| 项 | 值 |
|----|-----|
| Base URL | `http://<host>:<port>/api`（端口由 Core 配置，默认见实现） |
| 鉴权 | `Authorization: Bearer <device_or_api_token>` |
| 内容类型 | `application/json` |
| 错误体 | `{ "error": { "code": string, "message": string, "correlationId"?: string } }` |

### 2.2 资源接口

| 方法 | 路径 | 说明 | 成功后领域事件 |
|------|------|------|----------------|
| POST | `/devices/pair` | 扫码配对 | `device.paired` |
| GET | `/devices` | 已配对设备列表 | — |
| DELETE | `/devices/:id` | 吊销设备（可选） | `device.revoked` |
| GET | `/kanbans` | 看板列表 | — |
| POST | `/kanbans` | 创建看板 | `kanban.created` |
| GET | `/kanbans/:id` | 看板详情 | — |
| PUT | `/kanbans/:id` | 更新看板 | `kanban.updated` |
| DELETE | `/kanbans/:id` | 删除看板 | `kanban.deleted` |
| POST | `/kanbans/:id/push` | 推送到设备 | `kanban.push.requested` → `delivery.*` |
| POST | `/push` | 快捷推送（MVP 兼容 Obsidian） | 同上 |
| GET | `/push-records/:id` | 投递状态 | — |

### 2.3 推送请求体（示例）

`POST /api/kanbans/:id/push`

```json
{
  "deviceId": "uuid-optional",
  "correlationId": "corr_optional_client_generated"
}
```

`POST /api/push`（临时内容，不持久看板时由 Core 创建临时 Kanban 或 inline 投递，实现阶段二选一）

```json
{
  "deviceId": "uuid",
  "format": "markdown",
  "content": "string",
  "correlationId": "corr_abc"
}
```

### 2.4 配对请求体

`POST /api/devices/pair`

```json
{
  "pairingToken": "from_qr",
  "deviceName": "客厅显示器",
  "deviceType": "phone"
}
```

响应：

```json
{
  "deviceId": "uuid",
  "token": "bearer_token",
  "wsUrl": "ws://192.168.1.10:30001/ws"
}
```

---

## 3. WebSocket 协议

> 本文前半部分保留长期统一协议设计；当前三包 MVP 使用下方“当前实现”中的简化消息。

### 3.1 连接

| 项 | 说明 |
|----|------|
| URL | `ws://<host>:<port>/ws?token=<clientToken>` |
| 鉴权 | Query 参数 `token`，Core 通过 `~/.sideloom/clients.json` 中的已配对 client token 校验 |
| 角色 | `producer`（Obsidian Plugin） / `display`（手机端） |

### 3.2 当前实现消息

| type | 方向 | payload |
|------|------|---------|
| `kanban:sync` | Plugin → Core | `{ name, content, targetDisplayId? }` |
| `kanban:update` | Core → Display | `{ name, content }` |
| `kanban:task-update` | Display → Core → Plugin | `{ listName, taskId?, label, done, completedAt? }` |
| `kanban:ack` | Display → Core | `{}` |
| `sync:status` | Core → Plugin | `{ status, displayId?, displayName?, reason? }` |
| `note:sync` | Plugin → Core | `{ title, content }` |
| `note:update` | Core → Display | `{ title, content }` |
| `theme:update` | Plugin → Core → Display | `{ mode, colors }` |
| `device:online` | Core → Plugin | `{ clientId, name, role }` |
| `device:offline` | Core → Plugin | `{ clientId, name, role }` |

`kanban:task-update.taskId` 是 Display 解析任务时生成的稳定行号 ID（如 `t0`、`t1`），与 Plugin 端 `parseTaskLine(line, index)` 生成规则对齐。Plugin 优先按 `taskId` 匹配，找不到时按 `label` 兜底，以兼容旧客户端。

### 3.3 长期设计消息帧格式

```json
{
  "event": "kanban:update",
  "version": 1,
  "id": "msg_uuid",
  "correlationId": "corr_abc",
  "payload": { }
}
```

- `event`：传输层事件名（MVP 保留冒号风格，见 [event-model.md](./event-model.md) 映射表）。
- Core 收到/发出时须同步写入领域事件 Envelope。

### 3.4 长期设计 MVP 传输事件

| event | 方向 | payload 要点 |
|-------|------|----------------|
| `kanban:update` | Core → Display | `kanbanId`, `content`, `version`, `displayMode?` |
| `kanban:ack` | Display → Core | `kanbanId`, `pushRecordId?`, `receivedAt` |
| `device:online` | Core → Adapter | `deviceId`, `name` |
| `device:offline` | Core → Adapter | `deviceId`, `lastSeen` |
| `snapshot:restore` | Core → Display | `kanbanId`, `content`, `sequence` |

### 3.5 心跳与重连

| 行为 | 说明 |
|------|------|
| Ping/Pong | 建议 30s；超时标记 `device.disconnected` |
| 重连 | Display 重连后 Core 发送 `snapshot:restore` 或 `kanban:update`（最新版本） |
| 后台 | MVP Display 退后台断开 WS；回前台 `mobile` Adapter 触发重连 |

---

## 4. MCP Adapter 协议

MCP Server 不单独定义业务事件名，而是：

1. 实现 [MCP Tools](https://modelcontextprotocol.io/specification/2025-03-26/server/tools) 调用 Core REST；
2. 将 HTTP 响应与 Core 内部领域事件对齐；
3. 通过 [Resources](https://modelcontextprotocol.io/docs/concepts/resources) 暴露 `sideloom://` URI；
4. 状态变更时发送 `notifications/resources/updated`。

### 4.1 Tool 定义（第一批）

| name | 描述 | 映射 REST |
|------|------|-----------|
| `list_devices` | 列出已配对设备 | GET `/devices` |
| `list_kanbans` | 列出看板 | GET `/kanbans` |
| `create_kanban` | 创建看板 | POST `/kanbans` |
| `update_kanban` | 更新看板 | PUT `/kanbans/:id` |
| `push_kanban` | 推送指定看板 | POST `/kanbans/:id/push` |
| `push_content` | 推送临时 Markdown | POST `/push` |
| `get_delivery_status` | 查询推送记录 | GET `/push-records/:id` |
| `cancel_operation` | 取消进行中的长任务 | POST `/operations/:id/cancel`（实现期） |

每个 Tool 的 input schema 应包含可选 `correlationId`，便于与 Envelope 对齐。

### 4.2 Resource URI

| URI | 内容 |
|-----|------|
| `sideloom://devices` | 设备列表 JSON |
| `sideloom://devices/{deviceId}` | 单设备 |
| `sideloom://kanbans` | 看板列表 |
| `sideloom://kanbans/{kanbanId}` | 单看板含 content |
| `sideloom://push-records/{pushRecordId}` | 投递状态 |
| `sideloom://snapshots/{kanbanId}/latest` | 最新断连快照 |

---

## 5. SDK 与 CLI 约定

| Adapter | `source.type` | 说明 |
|---------|---------------|------|
| npm `@sideloom/sdk` | `sdk` | 浏览器/Node 共用 HTTP + 可选 WS |
| 网站嵌入 | `web` | 与 sdk 相同，id 为站点 origin |
| 后端服务 | `backend` | 使用 API token，`actor.type=service` |
| CLI | `cli` | 本地命令行，`source.id` 为机器 hostname |
| Obsidian 插件 | `obsidian` | 见 plugin 包 |
| Display App | `mobile` | 仅上报 `kanban:ack` 等，消费 WS |

**禁止**在公开 SDK 中暴露 `plugin:*` / `mobile:*` 事件名为 API 常量；应导出领域事件类型常量（如 `KanbanPushRequested` → `kanban.push.requested`）。

---

## 6. 版本与兼容

| 层级 | 策略 |
|------|------|
| Envelope `version` | 仅 payload schema 演进；旧版 Adapter 忽略未知字段 |
| REST | URL `/api/v1/...`（实现时可选；MVP 可暂用 `/api`） |
| WebSocket `event` | 新传输事件追加，不修改既有 payload 语义 |
| 领域 `type` | 只增不改；废弃事件保留别名至少一个大版本 |

---

## 7. 安全（与主方案一致）

| 阶段 | 策略 |
|------|------|
| 配对 | QR 含短期 `pairingToken` |
| 会话 | 每设备独立 Bearer Token，可吊销 → `device.revoked` |
| 传输 | MVP 局域网明文 WS/HTTP；后续可选 TLS/mTLS |
| 权限 | `auth.scopes` 限制 push / admin / read |

---

## 8. 参考

- [MCP Specification (2025-11-25)](https://modelcontextprotocol.io/specification/2025-11-25)
- [MCP Resources](https://modelcontextprotocol.io/docs/concepts/resources)
- [MCP Server Tools](https://modelcontextprotocol.io/specification/2025-03-26/server/tools)
- 项目事件清单：[event-model.md](./event-model.md)
