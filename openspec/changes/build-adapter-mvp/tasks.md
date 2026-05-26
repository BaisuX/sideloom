---
change-id: build-adapter-mvp
---

# Tasks: build-adapter-mvp

## Ordered Tasks

### T1: 实现 Core API 客户端封装
- 封装 fetch：baseUrl 配置、Bearer token、错误处理
- 方法：pair, listDevices, listKanbans, createKanban, updateKanban, pushKanban, pushContent, getDeliveryStatus
- 类型安全：请求/响应使用 @sideloom/shared 类型
- **验证**: 单测 mock API 全部通过

### T2: 实现 CLI Adapter
- `sideloom push <content>` — 调用 `POST /api/push`
- `sideloom kanbans list` — 调用 `GET /api/kanbans`
- `sideloom devices list` — 调用 `GET /api/devices`
- source.type = "cli"，source.id = hostname
- **验证**: CLI 推送内容后 Display 收到

### T3: 实现 MCP Server 基础框架
- 使用 `@modelcontextprotocol/sdk` 创建 MCP Server
- 实现 stdio transport
- **验证**: MCP Server 可启动，响应 initialize

### T4: 实现 MCP Tools
- `list_devices`、`list_kanbans`、`create_kanban`、`update_kanban`
- `push_kanban`、`push_content`、`get_delivery_status`、`cancel_operation`
- 每个 Tool input schema 包含可选 correlationId
- source.type = "mcp"
- **验证**: Claude Desktop 调用 push_content 后 Display 收到

### T5: 实现 MCP Resources
- `sideloom://devices`、`sideloom://devices/{deviceId}`
- `sideloom://kanbans`、`sideloom://kanbans/{kanbanId}`
- `sideloom://push-records/{pushRecordId}`
- `sideloom://snapshots/{displayId}/{kanbanId}/latest`
- 状态变更时发送 `notifications/resources/updated`
- **验证**: MCP Client 读取 resource 返回正确数据

### T6: 实现 Obsidian 插件最小 MVP
- 插件入口：注册命令 `Sideloom: Push current note`
- 读取当前活跃笔记内容 → 调用 `POST /api/push`
- source.type = "obsidian"
- 配置项：Core 地址
- **验证**: Obsidian 中执行命令后 Display 收到内容

### T7: 跨来源一致性验证
- 分别用 Obsidian、CLI、MCP 推送同类内容
- 验证领域事件类型均为 `kanban.push.requested`，仅 source.type 不同
- **验证**: 日志中三种来源的事件 type 字段一致

## Parallelization

- T2、T3、T6 可并行（三个独立 Adapter）
- T4、T5 依赖 T3
- T7 依赖 T2、T4、T6
