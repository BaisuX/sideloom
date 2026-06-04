# 推送笔记内容到手机 — 实施计划

> **状态：已完成（2026-06-04 复核）**

| Task | 内容 | 状态 |
|------|------|------|
| 1 | Core 新增 note:sync 消息路由 | ✅ 完成 |
| 2 | Plugin 新增推送笔记按钮 | ⚠️ 完成（4 列 grid 未实现，功能完整） |
| 3 | Display 处理 note:update | ✅ 完成 |

> **备注**：Task 2 实际实现比计划更丰富——增加了 `NotePushModal`（FuzzySuggestModal 搜索选择文件推送），但 4 列 grid 布局未实现（quick actions 使用 flexbox）。

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 插件端新增手动推送当前笔记到手机的功能，通过新增 `note:sync`/`note:update` 消息类型实现。

**Architecture:** 三个模块各自独立改动：Core 加消息路由（1 行 case）、Plugin 加按钮+发送方法、Display 加消息处理。无交叉依赖。

**Tech Stack:** TypeScript, Node.js (ws), Obsidian API, React 19 + Vite

---

### Task 1: Core 端新增 note:sync 消息路由

**Files:**
- Modify: `core/src/ws-hub.ts:129-134`

- [x] **Step 1: 在 handleMessage 中新增 note:sync case**

在 `core/src/ws-hub.ts` 的 `handleMessage` 函数中，在 `case "theme:update":` 之后（约第 135 行 `default:` 之前）插入：

```typescript
    case "note:sync": {
      broadcastToDisplays({
        type: "note:update",
        payload: {
          title: msg.payload.title,
          content: msg.payload.content,
        },
      });
      break;
    }
```

- [x] **Step 2: 验证编译**

```bash
cd core && npx tsc --noEmit
```
Expected: 无类型错误。

- [x] **Step 3: 提交**

```bash
git add core/src/ws-hub.ts
git commit -m "feat(core): add note:sync to note:update message routing"
```

---

### Task 2: Plugin 端新增 sendNoteSync 方法 + 推送笔记按钮

**Files:**
- Modify: `plugin/src/main.ts` (在 sendKanbanSync 之后新增方法)
- Modify: `plugin/src/view.ts` (快捷入口区域新增按钮 + 事件处理)

- [x] **Step 1: main.ts 新增 sendNoteSync 方法**

在 `plugin/src/main.ts` 的 `sendKanbanSync` 方法之后（约第 232 行）添加：

```typescript
  sendNoteSync(title: string, content: string) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({
      type: "note:sync",
      payload: { title, content },
    }));
  }
```

- [x] **Step 2: view.ts 快捷入口区域新增"推送笔记"按钮**

在 `plugin/src/view.ts` 的 `buildHTML()` 方法中，找到快捷入口的 HTML（约第 349-362 行，`<div class="sl-quick-actions">`）。将当前 3 个按钮的 grid 改为 4 列并新增第 4 个按钮：

当前快捷入口区域：
```html
          <div class="sl-quick-actions">
            <button class="sl-action-btn" data-action="daily-note">
              <span class="sl-icon daily">📝</span>
              每日笔记
            </button>
            <button class="sl-action-btn" data-action="new-file">
              <span class="sl-icon task">📄</span>
              新笔记
            </button>
            <button class="sl-action-btn" data-action="capture-idea">
              <span class="sl-icon idea">💡</span>
              灵感
            </button>
          </div>
```

改为：
```html
          <div class="sl-quick-actions">
            <button class="sl-action-btn" data-action="daily-note">
              <span class="sl-icon daily">📝</span>
              每日笔记
            </button>
            <button class="sl-action-btn" data-action="new-file">
              <span class="sl-icon task">📄</span>
              新笔记
            </button>
            <button class="sl-action-btn" data-action="capture-idea">
              <span class="sl-icon idea">💡</span>
              灵感
            </button>
            <button class="sl-action-btn" data-action="push-note">
              <span class="sl-icon push-note">📤</span>
              推送笔记
            </button>
          </div>
```

- [x] **Step 3: view.ts 快捷入口 CSS 改为 4 列**

在 `plugin/styles.css` 中找到 `.sideloom-dashboard .sl-quick-actions`（约第 466 行），将 `grid-template-columns: repeat(3, 1fr)` 改为 `repeat(4, 1fr)`：

```css
.sideloom-dashboard .sl-quick-actions {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
}
```

并新增推送笔记图标颜色样式：

```css
.sideloom-dashboard .sl-icon.push-note { color: var(--color-cyan, #00bcd4); }
```

- [x] **Step 4: view.ts 添加 push-note 事件处理**

在 `plugin/src/view.ts` 的 `attachListeners()` 方法中，找到 `.sl-action-btn` 的 switch-case（约第 691-696 行）。在 `case "capture-idea":` 之后新增：

```typescript
          case "push-note": await this.pushCurrentNote(); break;
```

然后新增 `pushCurrentNote` 方法，添加到类中（如放在 `createQuickFile` 方法之后）：

```typescript
  private async pushCurrentNote() {
    const editor = this.app.workspace.activeEditor?.editor;
    const file = this.app.workspace.activeEditor?.file;
    if (!editor || !file) {
      new Notice("Sideloom: 当前无打开的笔记");
      return;
    }
    const content = editor.getValue();
    if (!content.trim()) {
      new Notice("Sideloom: 当前笔记无内容");
      return;
    }
    this.plugin.sendNoteSync(file.name, content);
    new Notice(`Sideloom: 已推送「${file.name}」`);
  }
```

需要在文件顶部导入 Notice（已导入，确认即可）。

- [x] **Step 5: 重新构建插件并同步到 test-vault**

```bash
cd plugin && npm run build
cp main.js manifest.json styles.css ../test-vault/.obsidian/plugins/sideloom/
```

- [x] **Step 6: 验证编译**

```bash
cd plugin && npx tsc --noEmit
```
Expected: 无类型错误。

- [x] **Step 7: 提交**

```bash
git add plugin/src/main.ts plugin/src/view.ts plugin/styles.css plugin/main.js
git commit -m "feat(plugin): add push current note to phone feature"
```

---

### Task 3: Display 端新增 note:update 消息处理

**Files:**
- Modify: `display/src/pages/DashboardPage.tsx:99-112`

- [x] **Step 1: onMessage handler 新增 note:update 处理**

在 `display/src/pages/DashboardPage.tsx` 的 `onMessage` handler 中，在 `kanban:update` 的 if 块之后（约第 112 行，`if (msg.type === "theme:update" ...` 之前）新增：

```typescript
      if (msg.type === "note:update") {
        const { content } = msg.payload as { title?: string; content?: string };
        if (content) {
          setNoteBlocks(parseMarkdown(content));
        }
        setLastSync(new Date().toLocaleTimeString("zh-CN", { hour12: false }));
      }
```

- [x] **Step 2: 验证编译和构建**

```bash
cd display && npx tsc --noEmit && npx vite build
```
Expected: 无类型错误，构建成功。

- [x] **Step 3: 提交**

```bash
git add display/src/pages/DashboardPage.tsx
git commit -m "feat(display): handle note:update message for note push"
```

---

### Task 4: 最终验证

- [x] **Step 1: 验证全部编译**

```bash
cd core && npx tsc --noEmit
cd ../plugin && npx tsc --noEmit
cd ../display && npx tsc --noEmit && npx vite build
```
Expected: 所有三个模块无类型错误，Display 构建成功。

- [x] **Step 2: 提交**

```bash
git add -A
git commit -m "chore: final verification for note push feature"
```
