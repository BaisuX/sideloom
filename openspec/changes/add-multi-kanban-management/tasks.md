---
change-id: add-multi-kanban-management
---

# Tasks: add-multi-kanban-management

## Ordered Tasks

### T1: 实现 DisplaySubscription 领域逻辑
- 定义 Subscription 模型：pinned, rotation, on_demand（Display 侧展示模式）
- CRUD 操作：创建、更新、删除订阅
- 推送路由：查询 Subscription 确定目标 Display 列表
- 事件：`subscription.created`、`subscription.updated`、`subscription.deleted`
- **验证**: 单测：多个 Display 订阅同一个 Kanban，推送时所有目标收到

### T2: 实现 Subscription REST API
- `POST /api/subscriptions` — 创建订阅
- `GET /api/subscriptions?displayId=X` — 查询 Display 的订阅
- `GET /api/subscriptions?kanbanId=Y` — 查询看板的订阅
- `PUT /api/subscriptions/:id` — 更新订阅
- `DELETE /api/subscriptions/:id` — 删除订阅
- **验证**: curl 跑通全部 CRUD

### T3: 重构推送路由逻辑
- 推送时优先查 Subscription 确定目标 Display
- 无 Subscription + 有 target_device → 回退并返回 deprecation warning
- 无 Subscription + 无 target_device → 返回错误
- 支持一个 Kanban 推送到多个 Display
- **验证**: 无 Subscription 时回退正确，有 Subscription 时多目标推送

### T4: 初始化 Web 管理面板项目
- 创建 `web/` 目录，React + Vite + TypeScript
- 安装依赖：react-router, tailwindcss
- 配置 Vite proxy 到 Core API
- **验证**: `npm run dev` 启动前端开发服务器

### T5: 实现设备管理页面
- 设备列表：名称、类型、状态、最后在线时间
- 设备吊销操作
- 实时状态更新（轮询或 WS）
- **验证**: 页面显示设备列表，吊销操作生效

### T6: 实现看板管理页面
- 看板列表：名称、类型、状态、版本
- 创建/编辑/删除看板
- 手动推送操作
- **验证**: 页面 CRUD 操作与 Core API 一致

### T7: 实现订阅管理页面
- Display ↔ Kanban 绑定界面
- 模式选择：pinned / rotation / on_demand
- 优先级排序
- **验证**: 创建订阅后推送正确路由

### T8: 实现投递状态页面
- 推送记录列表：看板、目标 Display、状态、时间
- 状态筛选：pending / delivered / failed
- **验证**: 页面显示投递记录，状态实时更新

### T9: 集成测试
- 完整场景：创建订阅→推送→多 Display 收到→管理面板查看状态
- 验证路由从 Subscription 而非 Kanban.target_device
- **验证**: 集成测试脚本通过

## Parallelization

- T1、T4 可并行（领域逻辑 vs 前端脚手架）
- T2 依赖 T1
- T3 依赖 T2
- T5-T8 依赖 T4（页面开发可并行）
- T9 依赖 T1-T8
