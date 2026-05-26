---
change-id: define-shared-contracts
---

# Design: define-shared-contracts

## Architecture

共享契约层作为独立 npm 包 `@sideloom/shared`（或 monorepo `packages/shared`），被 Core、Display、所有 Adapter 共同引用。

```
packages/shared/
├── src/
│   ├── types/          # 领域类型定义
│   │   ├── client.ts   # SideloomClient, ClientRole
│   │   ├── display.ts  # Display, DisplayRuntimeState
│   │   ├── kanban.ts   # Kanban
│   │   ├── subscription.ts  # DisplaySubscription
│   │   └── delivery.ts # Delivery
│   ├── events/         # 事件常量与 Envelope
│   │   ├── envelope.ts # SideloomEvent
│   │   ├── device.ts   # device.* 常量
│   │   ├── content.ts  # content.* 常量
│   │   ├── kanban.ts   # kanban.* 常量
│   │   ├── delivery.ts # delivery.* 常量
│   │   ├── snapshot.ts # snapshot.* 常量
│   │   ├── resource.ts # resource.* 常量
│   │   └── operation.ts# operation.* 常量
│   └── index.ts        # 统一导出
├── package.json
└── tsconfig.json
```

## Key Decisions

1. **TypeScript 类型而非 class**：使用 `type` / `interface`，不引入运行时类继承，保持轻量。
2. **事件常量为字符串枚举**：`const enum` 或 `as const` 对象，编译时内联，零运行时开销。
3. **禁止在公开 API 中暴露入口前缀**：`plugin:*`、`mobile:*` 等不出现在事件常量中。
4. **MVP 兼容别名**：内部统一使用 `clientId`/`displayId`，REST/WS 路径可保留 `/devices/*` 传输别名。

## Compatibility Mapping

| MVP 传输名 | 领域事件常量 |
|-----------|-------------|
| `kanban:update` | `KANBAN_UPDATED` / `kanban.updated` |
| `kanban:ack` | `KANBAN_ACKNOWLEDGED` / `kanban.acknowledged` |
| `device:online` | `DEVICE_CONNECTED` / `device.connected` |
| `device:offline` | `DEVICE_DISCONNECTED` / `device.disconnected` |

## Validation

- Schema 单测：所有类型可实例化
- 事件样例 JSON 校验通过
- lint 规则：禁止导出含 `plugin:` / `mobile:` / `mcp:` 的事件常量
