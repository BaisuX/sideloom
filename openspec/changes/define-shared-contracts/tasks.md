---
change-id: define-shared-contracts
---

# Tasks: define-shared-contracts

## Ordered Tasks

### T1: 初始化 packages/shared 包结构
- 创建 `packages/shared` 目录及 `package.json`、`tsconfig.json`
- 配置 TypeScript 严格模式
- **验证**: `tsc --noEmit` 通过

### T2: 定义领域类型 — Client 与 Display
- `SideloomClient`：id, name, kind, role, capabilities, token, status, lastSeenAt
- `ClientRole`: "producer" | "display" | "controller" | "observer"
- `ClientKind`: "obsidian" | "web" | "cli" | "mcp" | "sdk" | "mobile" | "tablet" | "browser-display"
- `Display`：id, clientId, name, status, capabilities, currentKanbanId, lastSeenAt, lastAckAt
- **验证**: 类型可实例化，无编译错误

### T3: 定义领域类型 — Kanban, Subscription, Delivery
- `Kanban`：id, name, type, content, config, status, version, updatedAt
- `DisplaySubscription`：id, displayId, kanbanId, mode, priority, enabled, lastDeliveredVersion
- `Delivery`：id, kanbanId, displayId, kanbanVersion, contentSnapshot, status, sourceClientId, pushedAt, deliveredAt
- `DisplayRuntimeState`：displayId, currentKanbanId, cachedKanbanSnapshots
- **验证**: 类型可实例化，与 doc/domain-model.md 一致

### T4: 定义 SideloomEvent Envelope Schema
- `SideloomEvent`：id, type, version, occurredAt, source, actor, correlationId, causationId, target, payload, auth
- `source.type` 枚举：obsidian, mcp, sdk, web, cli, backend, mobile, system
- `actor.type` 枚举：user, agent, service
- **验证**: 与 doc/protocol.md Envelope 定义一致

### T5: 定义事件常量 — client.* 与 device.* 与 content.*
- `client.registered`, `client.connected`, `client.disconnected`, `client.authenticated`
- `device.pair.requested`, `device.paired`, `device.connected`, `device.disconnected`, `device.revoked`, `device.auth.failed`
- `content.submitted`, `content.normalized`
- 使用 `as const` 对象导出
- **验证**: 事件常量值与 doc/event-model.md 一致（含 client.* 完整生命周期）

### T6: 定义事件常量 — kanban.*, delivery.*, snapshot.*
- `kanban.created`, `kanban.updated`, `kanban.deleted`, `kanban.push.requested`, `kanban.push.accepted`, `kanban.push.rejected`
- `delivery.started`, `delivery.succeeded`, `delivery.failed`, `delivery.retry.scheduled`
- `snapshot.saved`, `snapshot.restored`
- **验证**: 事件常量值与 doc/event-model.md 一致

### T7: 定义事件常量 — resource.* 与 operation.*
- `resource.changed`
- `operation.progressed`, `operation.cancelled`
- **验证**: 事件常量值与 doc/event-model.md 一致

### T8: 创建统一导出与传输层别名映射
- `src/index.ts` 统一导出所有类型和常量
- 传输层别名映射表：`TRANSPORT_EVENT_MAP`（kanban:update → kanban.updated 等）
- **验证**: `import { SideloomEvent, KANBAN_UPDATED } from '@sideloom/shared'` 可用

### T9: Schema 单测与 JSON 样例校验
- 每种领域类型创建样例 JSON，验证符合 TypeScript 类型
- 每种事件常量创建样例 SideloomEvent，验证 Envelope 结构
- lint 规则：禁止导出含入口前缀的事件常量
- **验证**: `npm test` 全部通过

## Parallelization

- T2、T3 可并行（类型定义互不依赖）
- T5、T6、T7 可并行（事件常量互不依赖）
- T8 依赖 T4-T7 全部完成
- T9 依赖 T1-T8 全部完成
