---
capability: delivery-state-machine
change-id: build-core-service-mvp
---

# Spec: delivery-state-machine

## ADDED Requirements

### Requirement: REQ-DS-001 Delivery 创建与启动
推送请求MUST创建 Delivery 记录，初始状态为 pending，并发送 delivery.started 事件。

#### Scenario: push 创建 Delivery 并启动投递
- Given 有效推送请求
- When kanban.push.requested
- Then 创建 Delivery { status: "pending", kanbanVersion, contentSnapshot, displayId }
- And 发出 delivery.started 事件

### Requirement: REQ-DS-002 Delivery 状态转换
Delivery MUST支持 pending → delivering → delivered | failed 状态转换。delivery.started 标记投递开始，delivery.succeeded / delivery.failed 标记投递结束。

#### Scenario: ACK 驱动状态转换
- Given Delivery status="delivering"（已发 delivery.started）
- When Display 发送 kanban:ack
- Then status 转换为 "delivered"
- And 发出 delivery.succeeded 事件

#### Scenario: 离线投递失败
- Given Delivery status="delivering"（已发 delivery.started）
- And 目标 Display 离线超时
- Then status 转换为 "failed"
- And 发出 delivery.failed 事件

### Requirement: REQ-DS-003 Delivery 记录查询
The system MUST支持通过 push-records 查询投递状态。

#### Scenario: 查询投递状态
- Given 已存在的 Delivery
- When GET /api/push-records/:id
- Then 返回完整 Delivery 信息含 status
