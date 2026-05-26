---
capability: envelope-schema
change-id: define-shared-contracts
---

# Spec: envelope-schema

## ADDED Requirements

### Requirement: REQ-ES-001 SideloomEvent Envelope 结构
所有领域事件MUST使用统一的 SideloomEvent Envelope，包含 id, type, version, occurredAt, source, payload 字段。

#### Scenario: 构建合规的 Envelope
- Given 一次领域操作产生事件
- When 构建事件对象
- Then id 为唯一标识
- And type 为小写点分格式
- And version 从 1 起
- And occurredAt 为 ISO 8601
- And source.type 必填

### Requirement: REQ-ES-002 source 字段区分来源
事件来源MUST通过 source.type 字段表达，MUST NOT写入事件 type。

#### Scenario: 多来源同一事件类型
- Given Obsidian 推送内容
- Then type 为 "content.submitted", source.type 为 "obsidian"
- Given MCP 推送内容
- Then type 为 "content.submitted", source.type 为 "mcp"

### Requirement: REQ-ES-003 correlationId 链路追踪
推送、重试、MCP tool 调用链路MUST填写 correlationId。

#### Scenario: 推送链路追踪
- Given 一次推送操作
- When 从 kanban.push.requested 到 delivery.succeeded
- Then 所有事件共享同一 correlationId

### Requirement: REQ-ES-004 传输层别名映射
MVP 阶段传输层事件名（kanban:update 等）MUST映射到领域事件名。

#### Scenario: WebSocket 帧映射
- Given WebSocket 帧事件 "kanban:update"
- Then 映射到领域事件 "kanban.updated" + "delivery.started"
- Given WebSocket 帧事件 "kanban:ack"
- Then 映射到领域事件 "delivery.succeeded"
