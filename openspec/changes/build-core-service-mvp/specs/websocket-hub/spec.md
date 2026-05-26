---
capability: websocket-hub
change-id: build-core-service-mvp
---

# Spec: websocket-hub

## ADDED Requirements

### Requirement: REQ-WH-001 WebSocket 连接管理
Display MUST通过 device token 建立 WebSocket 连接。

#### Scenario: Display 建连成功
- Given 已配对的 Display 持有 bearer token
- When 连接 ws://<host>:<port>/ws?token=<bearer>
- Then 连接成功
- And 发出 device.connected 事件

### Requirement: REQ-WH-002 kanban:update 下发
推送时 Core MUST向目标 Display 发送 kanban:update。

#### Scenario: 推送触发 WS 下发
- Given Display 在线
- When Core 收到推送请求
- Then 向目标 Display 发送 { event: "kanban:update", payload: { kanbanId, content, version } }

### Requirement: REQ-WH-003 kanban:ack 回收
Display 渲染完成后MUST发送 kanban:ack。

#### Scenario: Display 确认接收
- Given Display 收到 kanban:update
- When 渲染完成
- Then 发送 { event: "kanban:ack", payload: { kanbanId, pushRecordId, receivedAt } }

### Requirement: REQ-WH-004 心跳与重连
WebSocket MUST支持 30s 心跳检测和重连恢复。

#### Scenario: 心跳超时
- Given Display 连接后无响应超过 30s
- Then 标记 device.disconnected
- And status 更新为 offline

#### Scenario: 重连恢复
- Given Display 重连成功
- When 存在快照
- Then 发送 snapshot:restore 或最新 kanban:update
