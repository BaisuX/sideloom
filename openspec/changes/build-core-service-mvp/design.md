---
change-id: build-core-service-mvp
---

# Design: build-core-service-mvp

## Architecture

Core 服务层采用分层架构：

```
core/
├── src/
│   ├── domain/           # 领域逻辑（纯函数/类）
│   │   ├── client.ts     # Client 注册与鉴权
│   │   ├── kanban.ts     # Kanban CRUD + 版本管理
│   │   └── delivery.ts   # Delivery 状态机
│   ├── infra/            # 基础设施
│   │   ├── event-bus.ts  # 内存事件总线
│   │   ├── store.ts      # 内存存储（阶段 5 替换为 SQLite）
│   │   └── logger.ts     # 日志
│   ├── api/              # HTTP 层
│   │   ├── routes/       # REST 路由
│   │   │   ├── devices.ts
│   │   │   ├── kanbans.ts
│   │   │   ├── push.ts
│   │   │   └── push-records.ts
│   │   ├── middleware/    # 鉴权、错误处理
│   │   └── server.ts     # Express 启动
│   ├── ws/               # WebSocket 层
│   │   ├── hub.ts        # 连接管理 + 广播
│   │   └── handlers.ts   # 消息处理
│   └── index.ts          # 入口
├── package.json
└── tsconfig.json
```

## Key Decisions

1. **内存存储先行**：MVP 阶段使用 Map/Object 存储，不引入 SQLite，阶段 5 统一替换。
2. **事件总线解耦**：领域操作完成后通过事件总线发布领域事件，REST/WS 层订阅总线。
3. **Express + ws 库**：REST 用 Express，WS 用 `ws` 库，两者共享同一 HTTP Server。
4. **Bearer Token 鉴权**：配对后签发 token，后续请求通过 `Authorization: Bearer <token>` 鉴权。
5. **Delivery 状态机**：`pending → delivered | failed`，由 Display ACK 驱动状态转换。

## Event Flow

```
Adapter → POST /api/push → Core 创建 Delivery(pending) → WS kanban:update → Display
Display → WS kanban:ack → Core 更新 Delivery(delivered) → 事件总线 delivery.succeeded → Adapter
```

## Validation

- curl + wscat 跑通完整链路
- 一次 push 产生事件链：kanban.push.requested → delivery.started → delivery.succeeded
