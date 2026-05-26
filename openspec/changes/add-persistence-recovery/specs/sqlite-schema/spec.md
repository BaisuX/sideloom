---
capability: sqlite-schema
change-id: add-persistence-recovery
---

# Spec: sqlite-schema

## ADDED Requirements

### Requirement: REQ-SS-001 数据库表结构
The system MUST创建以下 SQLite 表。

#### Scenario: 表列表
- clients — 注册与 token
- displays — Display 视图 + currentKanbanId
- kanbans — 内容与版本
- display_subscriptions — 多对多绑定
- deliveries — 投递记录
- snapshots — 按 displayId + kanbanId 的最近 N 条快照

### Requirement: REQ-SS-002 自动迁移
Core 启动时MUST自动执行 Schema 迁移。

#### Scenario: 首次启动创建表
- Given 不存在数据库文件
- When Core 启动
- Then 创建数据库文件和所有表

### Requirement: REQ-SS-003 数据文件路径可配置
数据库文件路径MUST可通过配置指定。

#### Scenario: 自定义数据路径
- Given 配置 dataDir="/custom/path"
- When Core 启动
- Then 数据库文件创建在 /custom/path/sideloom.db
