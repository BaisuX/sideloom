---
capability: kanban-crud
change-id: build-core-service-mvp
---

# Spec: kanban-crud

## ADDED Requirements

### Requirement: REQ-KC-001 创建看板
The system MUST支持创建看板，版本从 1 起。

#### Scenario: 创建看板成功
- Given 有效鉴权
- When POST /api/kanbans { name, type, content }
- Then 返回 201 { id, version: 1, status: "active" }
- And 发出 kanban.created 事件

### Requirement: REQ-KC-002 更新看板
The system MUST支持更新看板内容，版本自动递增。

#### Scenario: 更新看板版本递增
- Given 看板 version=1
- When PUT /api/kanbans/:id { content: "新内容" }
- Then version 递增为 2
- And 发出 kanban.updated 事件

### Requirement: REQ-KC-003 看板状态管理
看板MUST支持 active/paused/archived 状态。

#### Scenario: 暂停看板
- Given 看板 status="active"
- When PUT /api/kanbans/:id { status: "paused" }
- Then status 更新为 "paused"

### Requirement: REQ-KC-004 删除看板
The system MUST支持删除看板。

#### Scenario: 删除看板
- Given 已存在的看板
- When DELETE /api/kanbans/:id
- Then 返回 204
- And 发出 kanban.deleted 事件
