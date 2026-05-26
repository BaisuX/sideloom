---
capability: mcp-adapter
change-id: build-adapter-mvp
---

# Spec: mcp-adapter

## ADDED Requirements

### Requirement: REQ-MCP-001 MCP Tools 实现
MCP Server MUST实现以下 Tools。

#### Scenario: Tool 列表
- list_devices — 列出已配对设备
- list_kanbans — 列出看板
- create_kanban — 创建看板
- update_kanban — 更新看板
- push_kanban — 推送指定看板
- push_content — 推送临时 Markdown
- get_delivery_status — 查询推送记录
- cancel_operation — 取消进行中的长任务操作

### Requirement: REQ-MCP-002 MCP Resources 实现
MCP Server MUST实现 sideloom:// URI 资源。

#### Scenario: Resource URI 列表
- sideloom://devices
- sideloom://devices/{deviceId}
- sideloom://kanbans
- sideloom://kanbans/{kanbanId}
- sideloom://push-records/{pushRecordId}
- sideloom://snapshots/{displayId}/{kanbanId}/latest

### Requirement: REQ-MCP-003 资源变更通知
看板或投递状态变化时，MCP Server MUST发送 notifications/resources/updated。

#### Scenario: 推送后资源变更通知
- Given MCP Client 订阅了 sideloom://kanbans/{kanbanId}
- When 看板内容更新
- Then 发送 notifications/resources/updated

### Requirement: REQ-MCP-004 correlationId 支持
每个 MCP Tool input schema MUST包含可选 correlationId。

#### Scenario: 带 correlationId 调用
- Given MCP Tool push_content
- When 调用时传入 correlationId
- Then Core 事件链共享该 correlationId
