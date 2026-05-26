# Sideloom 设计文档

本目录存放 Sideloom Core 的领域设计与接入协议，与根目录 [Sideloom - 多端协同看板系统设计方案.md](../Sideloom%20-%20多端协同看板系统设计方案.md) 互补：主方案描述产品架构与 MVP 范围，此处细化**统一事件模型**与**跨端协议**。

## 文档索引

| 文档 | 说明 |
|------|------|
| [domain-model.md](./domain-model.md) | `Display` vs `Kanban`、`Subscription`、`Delivery`、运行态缓存 |
| [client-model.md](./client-model.md) | 统一 `Client` 注册、`role`（producer/display/controller/observer）、与 Device 迁移 |
| [event-model.md](./event-model.md) | 领域事件命名、分层对照、MVP 闭环、接入方映射 |
| [events.md](./events.md) | 领域事件规范（Envelope + 命名空间，与 event-model 互补） |
| [protocol.md](./protocol.md) | 事件 Envelope、REST/WebSocket、MCP 适配、版本与扩展 |
| [implementation-roadmap.md](./implementation-roadmap.md) | **开发顺序**、分阶段交付、MVP 验收门（以 Core 为轴心） |
| [tech-stack.md](./tech-stack.md) | **技术栈决策**：TypeScript 主线、Web Display MVP、暂缓 Flutter/CRDT |

## 设计原则（摘要）

1. **Display ≠ Kanban**：展示终端与内容对象分离，多对多绑定（见 [domain-model.md](./domain-model.md)）。
2. **统一 Client**：所有接入方（含手机看板）注册为 `Client`，用 `role` 区分 producer / display / controller / observer（见 [client-model.md](./client-model.md)）。
3. **入口无关**：事件名不出现 `plugin`、`mobile`、`obsidian`；来源写入 `source.type` / `Client.kind`。
4. **Core 为中心**：Obsidian 插件、MCP Server、Web/SDK、CLI、后端任务均为 **Adapter**，调用同一套命令与事件流。
5. **MVP 先行**：先跑通「配对 → 连接 → 推送 → ACK → 送达」；收藏、手势、AI 摘要、冲突解决等作为扩展事件。
6. **实现顺序**：契约 → Core REST/WS → Display → Adapter → 持久化 → MCP/管理面板，见 [implementation-roadmap.md](./implementation-roadmap.md)。
7. **技术栈**：TypeScript-first 本地服务；Display MVP 用 Web；详见 [tech-stack.md](./tech-stack.md)。

## 与主方案的关系

- 主方案附录 C 的 WebSocket 事件（`kanban:update`、`kanban:ack` 等）在 MVP 阶段可继续使用**传输层别名**；领域层统一为 `kanban.updated`、`delivery.succeeded` 等（见 [event-model.md](./event-model.md) 映射表）。
- 仓库 Monorepo 结构中的 `docs/` 可逐步迁移或软链至本 `doc/` 目录。
