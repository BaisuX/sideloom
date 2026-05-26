---
capability: display-rendering
change-id: build-display-mvp
---

# Spec: display-rendering

## ADDED Requirements

### Requirement: REQ-DR-001 Markdown 渲染
Display MUST将收到的 Markdown 内容渲染为 HTML。

#### Scenario: 渲染 Markdown 内容
- Given 收到 kanban:update payload.content = "## 标题\n- 列表项"
- When 渲染
- Then 页面显示 h2 标题和列表

### Requirement: REQ-DR-002 渲染后发送 ACK
渲染完成后MUST自动发送 kanban:ack。

#### Scenario: 渲染完成 ACK
- Given 内容渲染完成
- When 渲染成功
- Then 发送 { event: "kanban:ack", payload: { kanbanId, pushRecordId, receivedAt } }
