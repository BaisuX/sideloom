---
change-id: add-persistence-recovery
title: 添加持久化与恢复
status: proposed
created: 2026-05-26
---

# Proposal: add-persistence-recovery

## Summary

实现 SQLite 持久化层，确保 Core 重启与 Display 重连不丢状态。按 `displayId + kanbanId` 维度保存快照。

## Motivation

实现路线图阶段 5：**持久化与恢复**。MVP 内存存储无法满足生产需求，需要持久化 Client/token、Kanban、Delivery、Snapshot。

## Scope

1. **sqlite-schema** — 表结构：clients、displays、kanbans、display_subscriptions、deliveries、snapshots
2. **snapshot-recovery** — 按 `displayId + kanbanId` 保留最近 N 条快照，重连时恢复该 Display 最新内容
3. **state-restore** — Core 重启后恢复所有状态，Display 重连仅恢复自己的最新内容

## Dependencies

- `build-core-service-mvp`（内存数据模型）
- `build-display-mvp`（Display 重连逻辑）

## Related Changes

- `add-multi-kanban-management`（display_subscriptions 表可先行建表）
