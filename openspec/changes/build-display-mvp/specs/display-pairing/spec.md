---
capability: display-pairing
change-id: build-display-mvp
---

# Spec: display-pairing

## ADDED Requirements

### Requirement: REQ-DP-001 配对输入
Display 客户端MUST支持输入 Core 地址和 pairingToken 完成配对。

#### Scenario: 手动输入配对
- Given Core 运行中并显示 pairingToken
- When Display 输入 Core URL 和 pairingToken
- Then POST /api/devices/pair 成功
- And bearer token 保存到 localStorage

### Requirement: REQ-DP-002 Token 持久化
配对 token MUST持久化，刷新页面不丢失。

#### Scenario: 刷新后保持配对
- Given 已配对的 Display
- When 刷新浏览器页面
- Then 自动使用 localStorage 中的 token
- And 不需要重新配对

### Requirement: REQ-DP-003 Capabilities 上报
Display 配对/重连时MUST上报 capabilities（支持的渲染格式、屏幕尺寸等）。

#### Scenario: 配对时上报 capabilities
- Given Display 客户端
- When 配对请求 POST /api/devices/pair
- Then 请求体包含 capabilities 字段
- And Core 存储 capabilities 用于后续推送能力协商

#### Scenario: 不支持格式时拒绝推送
- Given Display capabilities 不支持视频渲染
- When 推送视频内容到该 Display
- Then Core 发出 kanban.push.rejected 事件
- And Delivery 状态为 failed
