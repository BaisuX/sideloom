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

### Requirement: REQ-DS-003 Display 订阅多看板推送路由
推送时MUST查询 Subscription 确定目标 Display 列表。订阅关系由 Display 侧发起——Display 订阅 Kanban，mode（pinned/rotation/on_demand）表达 Display 的展示模式。

#### Scenario: 一个 Kanban 被多个 Display 订阅
- Given Display 1 和 Display 2 都订阅了 Kanban A
- When 推送 Kanban A
- Then Display 1 和 Display 2 都收到 kanban:update

#### Scenario: Display 轮播多个看板
- Given Display 1 以 rotation 模式订阅了 Kanban A 和 Kanban B
- Then Display 1 轮播显示 Kanban A 和 Kanban B

### Requirement: REQ-DS-004 向后兼容（迁移期）
迁移期间无 Subscription 时MUST回退到 Kanban.target_device，并返回 deprecation warning。详见 kanban-routing spec REQ-KR-003。

#### Scenario: 无订阅回退
- Given Kanban 无 Subscription 但有 target_device
- When 推送
- Then 推送到 target_device 指定的 Display
- And 返回 deprecation warning 提示迁移到 Subscription

#### Scenario: 无订阅且无 target_device
- Given Kanban 无 Subscription 且无 target_device
- When 推送
- Then 返回错误，提示创建 Subscription
