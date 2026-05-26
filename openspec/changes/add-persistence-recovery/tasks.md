---
change-id: add-persistence-recovery
---

# Tasks: add-persistence-recovery

## Ordered Tasks

### T1: 定义存储接口（Repository Pattern）
- `IClientStore`：create, getById, getByToken, updateStatus, list
- `IKanbanStore`：create, getById, update, delete, list
- `IDeliveryStore`：create, getById, updateStatus, listByDisplay
- `ISnapshotStore`：save, getLatest, listByDisplayAndKanban
- 内存实现已有，适配接口
- **验证**: 接口定义与内存实现兼容

### T2: 引入 SQLite 与 Schema 迁移
- 安装 better-sqlite3 及类型定义
- 创建 `database.ts`：连接初始化、迁移执行
- 创建 `001_init.sql`：clients, displays, kanbans, display_subscriptions, deliveries, snapshots
- 数据文件路径：`~/.sideloom/sideloom.db`（可配置）
- **验证**: Core 启动时自动创建数据库文件和表

### T3: 实现 SQLite Store — Client 与 Display
- `SqliteClientStore` 实现 `IClientStore`
- `SqliteDisplayStore`（如需独立）
- 配对、鉴权、状态更新均写 SQLite
- **验证**: 配对后重启 Core，token 仍有效

### T4: 实现 SQLite Store — Kanban
- `SqliteKanbanStore` 实现 `IKanbanStore`
- CRUD 操作均写 SQLite
- 版本递增使用 SQL 更新
- **验证**: 创建看板后重启 Core，GET /api/kanbans 仍返回数据

### T5: 实现 SQLite Store — Delivery
- `SqliteDeliveryStore` 实现 `IDeliveryStore`
- 状态更新写 SQLite
- **验证**: push 后重启 Core，GET /api/push-records/:id 仍返回数据

### T6: 实现快照保存与恢复
- `SqliteSnapshotStore` 实现 `ISnapshotStore`
- push 或 kanban.update 时保存快照（按 displayId + kanbanId）
- 保留最近 3 条快照，超出删除旧记录
- 重连时查询该 Display 最新快照 → `snapshot:restore`
- **验证**: Display 断连期间 push 内容，重连后恢复最新内容

### T7: Core 重启状态恢复
- Core 启动时从 SQLite 加载所有 Client 状态
- Display WebSocket 连接未恢复时标记为 offline
- Kanban、Delivery 状态从 SQLite 恢复
- **验证**: push 后杀掉 Core 进程再启动，Delivery 状态保留

### T8: 集成测试
- 完整场景：配对→push→重启 Core→Display 重连→恢复
- 验证所有持久化数据不丢失
- 验证 Display 重连仅恢复自己的内容
- **验证**: 集成测试脚本通过

## Parallelization

- T3、T4、T5 可并行（独立 Store 实现）
- T6 依赖 T5（快照引用 Delivery 数据）
- T7 依赖 T3-T6
- T8 依赖 T1-T7
