---
capability: cli-adapter
change-id: build-adapter-mvp
---

# Spec: cli-adapter

## ADDED Requirements

### Requirement: REQ-CLA-001 push 命令
CLI MUST支持 `sideloom push <content>` 推送内容。

#### Scenario: CLI 推送
- Given Core 运行中
- When 执行 `sideloom push "## 今日重点"`
- Then 调用 POST /api/push { content, format: "markdown" }
- And source.type 为 "cli"

### Requirement: REQ-CLA-002 查询命令
CLI MUST支持 list 命令查看设备和看板。

#### Scenario: 列出设备
- Given Core 运行中
- When 执行 `sideloom devices list`
- Then 显示已配对设备列表

### Requirement: REQ-CLA-003 Core 地址配置
CLI MUST支持配置 Core 服务地址。

#### Scenario: 配置 Core 地址
- Given 用户执行 `sideloom config --core-url http://localhost:3000`
- When 后续命令执行
- Then 使用配置的地址
