---
change-id: build-core-service-mvp
title: 构建核心服务层 MVP
status: proposed
created: 2026-05-26
---

# Proposal: build-core-service-mvp

## Summary

实现 Sideloom Core 服务层 MVP，不依赖 Obsidian/Flutter 即可用 curl + WS 客户端跑通主链路：配对→建连→推送→ACK→送达。

## Motivation

实现路线图阶段 2：**核心服务层 MVP**。Core 是系统中枢，所有 Adapter 和 Display 都通过 Core 通信。

## Scope

1. **client-registration** — Client 注册与鉴权：配对 token、Display 注册、Producer/API token
2. **kanban-crud** — Kanban CRUD：创建、更新、版本递增、状态管理
3. **delivery-state-machine** — Delivery 状态机：`pending → delivered | failed`，记录 contentSnapshot、kanbanVersion、displayId
4. **rest-api** — MVP REST 接口：配对、设备列表、看板 CRUD、推送、投递状态
5. **websocket-hub** — WebSocket Hub：Display token 建连、在线状态、kanban:update 下发、kanban:ack 回收

## Dependencies

- `define-shared-contracts`（类型与事件常量）

## Related Changes

- `build-display-mvp`（消费 Core 的 REST/WS）
- `build-adapter-mvp`（调用 Core REST）
