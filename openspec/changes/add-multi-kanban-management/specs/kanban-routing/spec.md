---
capability: kanban-routing
change-id: add-multi-kanban-management
---

# Spec: kanban-routing

## ADDED Requirements

### Requirement: REQ-KR-001 Subscription 优先路由
推送时MUST优先查询 Subscription 确定目标，而非 Kanban.target_device。

#### Scenario: 有 Subscription 时忽略 target_device
- Given Kanban 有 target_device="display_A"
- And Kanban 有 Subscription 指向 display_B
- When 推送
- Then 推送到 display_B（Subscription 优先）

### Requirement: REQ-KR-002 多 Display 路由
一个 Kanban MUST能推送到多个 Display。

#### Scenario: 多目标推送
- Given Kanban 有 3 个 Subscription（display_A, display_B, display_C）
- When 推送
- Then 3 个 Display 各收到 kanban:update
- And 各自产生独立 Delivery 记录

### Requirement: REQ-KR-003 target_device 废弃路径
Kanban.target_device 字段MUST标记为废弃。迁移期间路由决策逻辑：有 Subscription → 使用 Subscription 路由（忽略 target_device）；无 Subscription + 有 target_device → 回退 target_device 并返回 deprecation warning；无 Subscription + 无 target_device → 返回错误。

#### Scenario: target_device 兼容警告
- Given Kanban 有 target_device="display_A" 但无 Subscription
- When 推送
- Then 推送到 display_A（回退）
- And 返回 deprecation warning 提示迁移到 Subscription

#### Scenario: 有 Subscription 时忽略 target_device
- Given Kanban 有 target_device="display_A" 且有 Subscription 指向 display_B
- When 推送
- Then 推送到 display_B（Subscription 优先，忽略 target_device）

#### Scenario: 无路由目标时返回错误
- Given Kanban 无 target_device 且无 Subscription
- When 推送
- Then 返回错误，提示创建 Subscription
