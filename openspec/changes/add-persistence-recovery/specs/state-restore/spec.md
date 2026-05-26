---
capability: state-restore
change-id: add-persistence-recovery
---

# Spec: state-restore

## ADDED Requirements

### Requirement: REQ-ST-001 Core 重启状态恢复
Core 重启后MUST从 SQLite 恢复所有持久化状态。

#### Scenario: 重启后 token 有效
- Given 已配对的 Display 持有 token
- When Core 重启
- Then Display 重连后 token 仍有效

### Requirement: REQ-ST-002 重启后 Delivery 状态保留
Core 重启后未完成的 Delivery MUST保留状态。

#### Scenario: 重启后 Delivery 不丢失
- Given Delivery status="pending"
- When Core 重启
- Then GET /api/push-records/:id 仍返回 pending

### Requirement: REQ-ST-003 WebSocket 连接恢复
Core 重启后 Display 的 WebSocket 连接 MUST 重新建立。

#### Scenario: 重启后 Display 标记离线
- Given Core 重启
- When 所有 Display WebSocket 断开
- Then 所有 Display 标记为 offline
- And Display 重连后恢复为 online
