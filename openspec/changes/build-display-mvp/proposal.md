---
change-id: build-display-mvp
title: 构建展示层 MVP
status: proposed
created: 2026-05-26
---

# Proposal: build-display-mvp

## Summary

实现最小 Display 客户端，能配对、连接 WebSocket、渲染内容、返回 ACK、重连恢复。不急于完整 Flutter 产品体验。

## Motivation

实现路线图阶段 3：**展示层 MVP**。需要验证 Core→Display 的推送链路端到端可用。

## Scope

1. **display-pairing** — 手动输入/扫码 pairing token，保存 bearer token
2. **display-websocket** — 连接 Core WebSocket，接收 `kanban:update`
3. **display-rendering** — Markdown 或纯文本渲染，成功后发 `kanban:ack`
4. **display-reconnect** — 前台恢复连接，消费 `snapshot:restore` 或最新 `kanban:update`

## Dependencies

- `build-core-service-mvp`（Core REST/WS 接口）

## Related Changes

- `add-persistence-recovery`（断连恢复依赖快照持久化）
