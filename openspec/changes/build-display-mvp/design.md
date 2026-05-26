---
change-id: build-display-mvp
---

# Design: build-display-mvp

## Architecture

Display MVP 采用最小 Web 客户端方案（非 Flutter），先用 HTML+JS 验证链路，后续再替换为 Flutter 产品。

```
display/
├── src/
│   ├── pairing.ts       # 配对逻辑
│   ├── connection.ts    # WebSocket 管理
│   ├── renderer.ts      # Markdown 渲染
│   └── main.ts          # 入口
├── index.html           # 最小 UI
├── package.json
└── tsconfig.json
```

## Key Decisions

1. **Web 技术先行**：MVP 用浏览器页面代替 Flutter，减少构建复杂度，聚焦链路验证。
2. **localStorage 持久化**：bearer token 存 localStorage，刷新页面不丢失。
3. **Markdown-it 渲染**：轻量 Markdown 渲染，MVP 够用。
4. **重连策略**：指数退避重连，回前台立即重连。

## Validation

- Display 配对成功，注册为 role=display
- 收到 kanban:update 后渲染 Markdown
- 渲染完成后发送 kanban:ack
- 重连后恢复该 Display 最新内容
