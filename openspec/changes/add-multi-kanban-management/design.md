---
change-id: add-multi-kanban-management
---

# Design: add-multi-kanban-management

## Architecture

引入 DisplaySubscription 模型实现多对多路由，新增 Web 管理面板作为 `role=controller` 的 Client。

```
core/src/
├── domain/
│   └── subscription.ts  # DisplaySubscription 领域逻辑
├── api/
│   └── routes/
│       └── subscriptions.ts  # 订阅管理 API
web/
├── src/
│   ├── App.tsx
│   ├── pages/
│   │   ├── Devices.tsx
│   │   ├── Kanbans.tsx
│   │   ├── Subscriptions.tsx
│   │   └── Deliveries.tsx
│   └── api.ts           # Core API 客户端
├── package.json
└── vite.config.ts
```

## Key Decisions

1. **Subscription 路由替代 Kanban.target_device**：推送时查询 Subscription 确定目标 Display，而非看板字段。迁移期间无 Subscription + 有 target_device 回退并返回 deprecation warning，无 Subscription + 无 target_device 返回错误。
2. **Web 管理面板使用 React + Vite**：轻量 SPA，嵌入 Core 服务。
3. **管理面板鉴权**：使用 Controller API token，`role=controller`。
4. **向后兼容（迁移期）**：Kanban 上的 `target_device` 字段在迁移期间仍可使用（返回 deprecation warning），推送时优先查 Subscription。无路由目标时返回错误。

## Validation

- 一个 Kanban 可推送到多个 Display
- 一个 Display 可轮播多个 Kanban
- target_device 不再写死在 Kanban 本体
