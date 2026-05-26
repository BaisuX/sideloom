---
capability: domain-types
change-id: define-shared-contracts
---

# Spec: domain-types

## ADDED Requirements

### Requirement: REQ-DT-001 SideloomClient 类型
The system MUST定义 `SideloomClient` 类型，包含 id, name, kind, role, capabilities, token, status, lastSeenAt 字段。

#### Scenario: 实例化 SideloomClient
- Given 一个 SideloomClient 类型的对象
- When 设置 kind="mobile", role="display"
- Then 对象可通过 TypeScript 类型检查
- And status MUST为 "online" | "offline" | "revoked" 之一

### Requirement: REQ-DT-002 Display 类型
The system MUST定义 `Display` 类型，作为展示终端的领域模型，与 SideloomClient 通过 clientId 关联。

#### Scenario: Display 不包含 Kanban 所有权
- Given 一个 Display 实例
- Then 仅有 currentKanbanId 作为运行态焦点引用
- And 不嵌套完整 Kanban 对象

### Requirement: REQ-DT-003 Kanban 类型
The system MUST定义 `Kanban` 类型，包含 name, type, content, config, status, version 字段。

#### Scenario: Kanban 版本递增
- Given 一个 Kanban 实例 version=1
- When 更新内容
- Then version 递增为 2

### Requirement: REQ-DT-004 DisplaySubscription 类型
The system MUST定义 `DisplaySubscription` 类型，支持 pinned/rotation/on_demand 三种模式。

#### Scenario: 创建轮播订阅
- Given 一个 Display 和一个 Kanban
- When 创建 subscription mode="rotation"
- Then 该 Display 将参与该 Kanban 的轮播

### Requirement: REQ-DT-005 Delivery 类型
The system MUST定义 `Delivery` 类型，记录一次 Kanban 版本到某个 Display 的投递。

#### Scenario: Delivery 状态机
- Given 一个 Delivery status="pending"
- When Display ACK 到达
- Then status 转换为 "delivered"
