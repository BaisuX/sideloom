# 推送笔记内容到手机 — 设计文档

> 日期: 2026-05-30 | 状态: 已实现（2026-06-04 复核）

## 背景

Display 端已具备完整的 Markdown 笔记渲染能力（h3/h4/li/quote/text），Core 的消息路由是通用的。当前缺失的是插件端获取编辑器内容并推送的逻辑。

## 设计

### 新增消息类型

| 方向 | type | payload |
|------|------|---------|
| Plugin → Core | `note:sync` | `{ title: string, content: string }` |
| Core → Display | `note:update` | `{ title: string, content: string }` |

`note:sync` 与 `kanban:sync` 是独立的消息类型，Core 只做类型映射转发（`note:sync` → `note:update`）。

### 插件端改动

**`plugin/src/main.ts`** — 新增 `sendNoteSync()` 方法：
```typescript
sendNoteSync(title: string, content: string) {
  if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
  this.ws.send(JSON.stringify({
    type: "note:sync",
    payload: { title, content },
  }));
}
```

**`plugin/src/view.ts`** — 快捷入口区域新增"推送笔记 📤"按钮：
- 点击时通过 `this.app.workspace.activeEditor?.editor?.getValue()` 获取当前活跃编辑器内容
- 获取当前文件名：`this.app.workspace.activeEditor?.file?.name`
- 若编辑器无内容则通过 Notice 提示"当前无打开的笔记"
- 调用 `this.plugin.sendNoteSync(title, content)`

### Core 端改动

**`core/src/ws-hub.ts`** — `handleMessage()` 新增 case：
```typescript
case "note:sync":
  // 转发为 note:update 到所有 display 客户端
  broadcastToRole("display", {
    type: "note:update",
    payload: { title: msg.payload.title, content: msg.payload.content },
  }, senderClientId);
  break;
```

`broadcastToRole` 是现有 `kanban:sync` 中使用的模式，直接复用。

### Display 端改动

**`display/src/pages/DashboardPage.tsx`** — `onMessage` handler 新增：
```typescript
if (msg.type === "note:update") {
  const { content } = msg.payload as { title?: string; content?: string };
  if (content) {
    setNoteBlocks(parseMarkdown(content));
  }
}
```

已存在的 `parseMarkdown` 函数和 `noteBlocks` 状态直接复用，无需新增代码。

### 不涉及
- 不修改 `kanban:sync` 消息流
- 不改变存储格式
- 不新增依赖
- 不改变现有的消息路由逻辑
