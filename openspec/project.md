---
name: sideloom
version: 0.1.0
---

# Sideloom

多端协同看板系统：将闲置手机转化为智能辅助显示器，与 Obsidian 深度集成，构建「电脑编辑→手机展示」的无缝工作流。

## Architecture

- **Core 服务层**：Node.js + TypeScript，设备管理、看板引擎、同步中心、API 网关
- **Display 展示层**：手机/平板客户端，接收并渲染内容
- **Adapter 接入层**：Obsidian 插件、MCP Server、CLI、SDK

## Key Documents

- `doc/` — 领域设计文档（domain-model, client-model, event-model, events, protocol）
- `doc/implementation-roadmap.md` — 开发路线图
- `Sideloom - 多端协同看板系统设计方案.md` — 产品方案

## Development Phases

1. 共享契约层（types + 事件常量）
2. Core 服务层 MVP（REST + WS + Delivery）
3. Display MVP（最小展示客户端）
4. Adapter MVP（Obsidian/CLI + MCP）
5. 持久化与恢复（SQLite）
6. 多看板与管理能力（Subscription + Web 管理面板）
