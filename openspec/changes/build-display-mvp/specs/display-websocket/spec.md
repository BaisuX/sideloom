---
capability: display-websocket
change-id: build-display-mvp
---

# Spec: display-websocket

## ADDED Requirements

### Requirement: REQ-DW-001 WebSocket 自动连接
配对成功后MUST自动建立 WebSocket 连接。

#### Scenario: 配对后自动建连
- Given 配对成功获得 token
- When 页面加载
- Then 自动用 token 连接 WebSocket
- And 显示在线状态

### Requirement: REQ-DW-002 接收 kanban:update
Display MUST监听并处理 kanban:update 事件。

#### Scenario: 收到看板更新
- Given Display WebSocket 在线
- When 收到 { event: "kanban:update", payload: {...} }
- Then 触发渲染流程
