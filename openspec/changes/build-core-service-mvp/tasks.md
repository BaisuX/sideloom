---
change-id: build-core-service-mvp
---

# Tasks: build-core-service-mvp

## Ordered Tasks

### T1: 初始化 core 包结构与基础框架
- 创建 `core/` 目录及 `package.json`、`tsconfig.json`
- 安装依赖：express, ws, uuid, @sideloom/shared
- 创建 Express server 入口、基础中间件（JSON 解析、错误处理、CORS）
- **验证**: `npm run dev` 启动 HTTP 服务器，`curl localhost:3000/api/health` 返回 200

### T2: 实现内存事件总线
- `EventBus` 类：`publish(event)`、`subscribe(type, handler)`、`unsubscribe`
- 发布的 event 符合 `SideloomEvent` Envelope
- **验证**: 单测：发布事件后订阅者收到

### T3: 实现 Client 注册与鉴权（内存存储）
- 内存 `Map<string, SideloomClient>` 存储
- 配对逻辑：生成 pairingToken → 验证 → 签发 bearer token → 注册 Client(role=display)
- API token 注册：Producer/Controller 注册获取 bearer token
- Bearer token 鉴权中间件
- 事件：`client.registered`、`client.connected`、`client.authenticated`
- **验证**: `curl POST /api/devices/pair` 返回 token，后续请求带 token 通过鉴权

### T4: 实现 Kanban CRUD（内存存储）
- 内存 `Map<string, Kanban>` 存储
- 创建看板：`POST /api/kanbans`，版本从 1 起
- 更新看板：`PUT /api/kanbans/:id`，版本递增
- 删除看板：`DELETE /api/kanbans/:id`
- 查询看板：`GET /api/kanbans`、`GET /api/kanbans/:id`
- 状态管理：`active | paused | archived`
- 事件：`kanban.created`、`kanban.updated`、`kanban.deleted`
- **验证**: curl 跑通全部 CRUD，版本递增正确

### T5: 实现 Delivery 状态机（内存存储）
- 内存 `Map<string, Delivery>` 存储
- 创建 Delivery：push 时创建，status=pending，发出 delivery.started
- 状态转换：`pending → delivering（delivery.started）→ delivered | failed`
- 事件：`delivery.started`（投递开始）、`delivery.succeeded`（ACK 后）、`delivery.failed`（超时后）
- **验证**: 单测状态机转换正确

### T6: 实现 REST 推送接口
- `POST /api/kanbans/:id/push`：创建 Delivery，触发 WebSocket 下发
- `POST /api/push`：快捷推送（临时内容），Core 创建临时 Kanban 或 inline 投递
- `GET /api/push-records/:id`：查询投递状态
- `GET /api/devices`：已配对设备列表
- 事件：`kanban.push.requested`、`kanban.push.accepted`、`kanban.push.rejected`
- **验证**: curl 推送后 Delivery 状态为 pending，WS 客户端收到 kanban:update

### T7: 实现 WebSocket Hub
- Display token 建连，验证后注册到 Hub
- 在线状态管理：连接/断开触发 `device.connected` / `device.disconnected`
- `kanban:update` 下发：push 时向目标 Display 发送
- `kanban:ack` 回收：收到 ACK 后更新 Delivery 为 delivered
- `snapshot:restore`：重连时恢复最新内容
- 心跳：30s ping/pong
- **验证**: wscat 连接 WS，收到 kanban:update，发送 kanban:ack

### T8: 端到端集成测试
- curl + wscat 跑通完整链路：配对→建连→push→ack
- 验证事件链：`kanban.push.requested` → `delivery.started` → `delivery.succeeded`
- 验证离线 Display push → delivery.failed 或 pending
- **验证**: 集成测试脚本全部通过

## Parallelization

- T3、T4 可并行（独立领域模块）
- T5 依赖 T4（Delivery 引用 Kanban）
- T6 依赖 T3、T4、T5
- T7 依赖 T3
- T8 依赖 T3-T7
