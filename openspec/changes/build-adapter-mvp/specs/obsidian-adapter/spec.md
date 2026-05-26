---
capability: obsidian-adapter
change-id: build-adapter-mvp
---

# Spec: obsidian-adapter

## ADDED Requirements

### Requirement: REQ-OA-001 一键推送
Obsidian 插件MUST支持一键推送当前笔记片段。

#### Scenario: 推送当前笔记
- Given 用户在 Obsidian 中打开笔记
- When 执行 Sideloom: Push current note 命令
- Then 调用 POST /api/push { content, format: "markdown" }
- And source.type 为 "obsidian"

### Requirement: REQ-OA-002 Core 地址配置
插件MUST支持配置 Core 服务地址。

#### Scenario: 配置 Core 地址
- Given 用户在插件设置中输入 Core URL
- When 保存设置
- Then 后续 API 调用使用该地址
