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
