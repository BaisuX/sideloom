---
change-id: define-shared-contracts
title: 定义共享契约层
status: proposed
created: 2026-05-26
---

# Proposal: define-shared-contracts

## Summary

建立全仓库唯一的类型与事件常量真相源，为后续 Core 服务层、Display 客户端、Adapter 层提供统一的领域模型、事件类型和 Envelope Schema。

## Motivation

实现路线图阶段 1：**契约层先行**。所有后续开发依赖此共享契约，没有它就无法保证跨模块事件名和类型的一致性。

设计文档明确要求：
- 领域事件不带 `plugin:`、`mobile:`、`mcp:` 前缀
- 来源写入 `source.type` / `Client.kind`
- 内部使用 `clientId` / `displayId`，MVP REST/WS 可保留传输别名

## Scope

1. **domain-types** — `SideloomClient`、`Display`、`Kanban`、`DisplaySubscription`、`Delivery`、`DisplayRuntimeState` 类型定义
2. **event-constants** — `client.*`、`content.*`、`kanban.*`、`delivery.*`、`snapshot.*`、`resource.*`、`operation.*`、`device.*` 事件常量
3. **envelope-schema** — `SideloomEvent` Envelope 结构与校验

## Dependencies

- 无（这是第一个变更）

## Related Changes

- `build-core-service-mvp`（依赖本变更的类型和事件常量）
