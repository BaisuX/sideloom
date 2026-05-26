---
capability: display-reconnect
change-id: build-display-mvp
---

# Spec: display-reconnect

## ADDED Requirements

### Requirement: REQ-DRC-001 前台恢复连接
Display 回到前台时MUST立即重连 WebSocket。

#### Scenario: 前台重连
- Given Display 在后台（WS 断开）
- When 页面回到前台（visibilitychange）
- Then 立即尝试重连

### Requirement: REQ-DRC-002 指数退避重连
重连失败时MUST使用指数退避策略。

#### Scenario: 重连退避
- Given 重连失败
- When 第 1 次重试间隔 1s，第 2 次 2s，第 3 次 4s
- Then 最大间隔不超过 30s

### Requirement: REQ-DRC-003 快照恢复
重连成功后MUST恢复该 Display 最新内容。

#### Scenario: 重连后恢复
- Given Display 重连成功
- And Core 存在该 Display 的快照
- When 收到 snapshot:restore
- Then 渲染恢复的内容
