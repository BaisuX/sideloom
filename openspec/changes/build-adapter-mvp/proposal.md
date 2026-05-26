---
change-id: build-adapter-mvp
title: 构建接入层 MVP
status: proposed
created: 2026-05-26
---

# Proposal: build-adapter-mvp

## Summary

实现所有内容入口经 Core 的 Adapter 层：最小 Obsidian Adapter、CLI、MCP Server。确保不同来源推送同类内容时领域事件一致，仅 source.type 不同。

## Motivation

实现路线图阶段 4：**接入层 MVP**。验证「入口无关」原则——Obsidian、CLI、MCP 推送同类内容，领域事件类型一致。

## Scope

1. **obsidian-adapter** — 一键推送当前片段 → `content.submitted` → `kanban.push.requested`
2. **cli-adapter** — 命令行推送内容，`source.type = cli`
3. **mcp-adapter** — MCP Server 实现：`list_devices`、`list_kanbans`、`create_kanban`、`update_kanban`、`push_kanban`、`push_content`、`get_delivery_status`

## Dependencies

- `build-core-service-mvp`（Core REST 接口）

## Related Changes

- `add-multi-kanban-management`（MCP 管理能力扩展）
