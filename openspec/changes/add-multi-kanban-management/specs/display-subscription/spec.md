---
capability: display-subscription
change-id: add-multi-kanban-management
---

# Spec: display-subscription

## ADDED Requirements

### Requirement: REQ-DS-001 Subscription CRUD
The system MUST支持 DisplaySubscription 的创建、查询、更新、删除。

#### Scenario: 创建订阅
- Given 一个 Display 和一个 Kanban
- When 创建 subscription { displayId, kanbanId, mode: "rotation" }
- Then 订阅创建成功
- And 发出 subscription.created 事件

### Requirement: REQ-DS-002 三种订阅模式
The system MUST支持 pinned、rotation、on_demand 三种订阅模式。

#### Scenario: 模式行为
- pinned — 固定显示该 Kanban
- rotation — 参与轮播
- on_demand — 仅在被推送或手动切换时显示

### Requirement: REQ-DS-003 多目标推送路由
推送时MUST查询 Subscription 确定目标 Display 列表。

#### Scenario: 一个 Kanban 推送到多个 Display
- Given Kanban A 订阅了 Display 1 和 Display 2
- When 推送 Kanban A
- Then Display 1 和 Display 2 都收到 kanban:update

### Requirement: REQ-DS-004 向后兼容
无 Subscription 时MUST回退到 Kanban.target_device。

#### Scenario: 无订阅回退
- Given Kanban 无 Subscription 但有 target_device
- When 推送
- Then 推送到 target_device 指定的 Display
