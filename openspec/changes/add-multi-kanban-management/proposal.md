---
change-id: add-multi-kanban-management
title: 添加多看板与管理能力
status: proposed
created: 2026-05-26
---

# Proposal: add-multi-kanban-management

## Summary

实现 DisplaySubscription 多对多绑定和 Web 管理面板，路由从 Kanban 字段迁到 Subscription。

## Motivation

实现路线图阶段 6：**多看板与管理能力**。MVP 的 `target_device` 写死在 Kanban 上无法支持多 Display 场景，需要 Subscription 路由。

## Scope

1. **display-subscription** — `DisplaySubscription` 模型：pinned、rotation、on_demand 模式，多对多绑定
2. **web-admin-panel** — Web 管理面板：`role = controller`，设备管理、看板管理、订阅管理、投递状态
3. **kanban-routing** — 路由从 Kanban 字段迁到 Subscription，一个 Kanban 可推送到多个 Display

## Dependencies

- `add-persistence-recovery`（display_subscriptions 表）
- `build-adapter-mvp`（MCP 管理能力扩展）

## Related Changes

- 无（最终阶段）
