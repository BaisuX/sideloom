---
capability: event-constants
change-id: define-shared-contracts
---

# Spec: event-constants

## ADDED Requirements

### Requirement: REQ-EC-001 device.* 事件常量
The system MUST导出 device.* 命名空间的所有 MVP 事件常量。

#### Scenario: device 事件完整性
- Given 所有已定义的事件常量
- Then MUST包含: device.pair.requested, device.paired, device.connected, device.disconnected, device.revoked, device.auth.failed
- And 每个常量值为小写点分格式

### Requirement: REQ-EC-002 content.* 事件常量
The system MUST导出 content.submitted 和 content.normalized 事件常量。

#### Scenario: content 事件使用
- Given 一个内容推送操作
- When 外部提交内容
- Then 使用 content.submitted 事件类型
- And source.type 区分来源（非事件 type）

### Requirement: REQ-EC-003 kanban.* 事件常量
The system MUST导出 kanban.* 命名空间的所有 MVP 事件常量。

#### Scenario: kanban 事件完整性
- Given 所有已定义的 kanban 事件常量
- Then MUST包含: kanban.created, kanban.updated, kanban.deleted, kanban.push.requested, kanban.push.accepted, kanban.push.rejected

### Requirement: REQ-EC-004 delivery.* 事件常量
The system MUST导出 delivery.started, delivery.succeeded, delivery.failed, delivery.retry.scheduled。

#### Scenario: delivery 事件闭环
- Given 一次推送操作
- When Core 发起投递
- Then 先发 delivery.started
- When Display ACK 到达
- Then 发 delivery.succeeded

### Requirement: REQ-EC-005 snapshot.* 事件常量
The system MUST导出 snapshot.saved 和 snapshot.restored。

#### Scenario: 快照恢复事件
- Given Display 重连
- When Core 恢复最新快照
- Then 发送 snapshot.restored 事件

### Requirement: REQ-EC-006 MUST NOT入口前缀事件
所有导出的事件常量MUST NOT包含 plugin:, mobile:, mcp: 等入口前缀。

#### Scenario: lint 校验无入口前缀
- Given 所有已导出的事件常量
- Then 没有任何常量值包含 "plugin:" 或 "mobile:" 或 "mcp:" 或 "obsidian:"

### Requirement: REQ-EC-007 client.* 事件常量
The system MUST导出 client.* 命名空间的所有 MVP 事件常量。

#### Scenario: client 事件完整性
- Given 所有已定义的 client 事件常量
- Then MUST包含: client.registered, client.connected, client.disconnected, client.authenticated
- And 每个常量值为小写点分格式

### Requirement: REQ-EC-008 resource.* 事件常量
The system MUST导出 resource.changed 事件常量。

#### Scenario: 资源变更通知
- Given 外部资源变更
- When 内容源文件修改
- Then 使用 resource.changed 事件类型

### Requirement: REQ-EC-009 operation.* 事件常量
The system MUST导出 operation.progressed 和 operation.cancelled 事件常量。

#### Scenario: 操作生命周期
- Given 长任务操作
- When 操作进度更新
- Then 使用 operation.progressed 事件类型
- When 操作被取消
- Then 使用 operation.cancelled 事件类型
