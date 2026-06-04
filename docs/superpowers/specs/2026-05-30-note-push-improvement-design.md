# 推送笔记改进设计：智能回退模式

> 日期: 2026-05-30 | 状态: 已实现（2026-06-04 复核）

## 问题

点击"推送笔记"按钮时，若 Sideloom 仪表盘视图处于焦点（没有打开其他编辑器），`activeEditor` 为 null，导致提示"当前无打开的笔记"。用户无法从 Vault 中选择任意笔记推送。

## 方案：智能回退

点击"推送笔记"按钮时：
- **有打开的编辑器** → 直接推送当前编辑器内容（保持原逻辑）
- **没有打开的编辑器** → 弹出 `NotePushModal`（基于 Obsidian `FuzzySuggestModal`），用户搜索选择 Vault 中任意 `.md` 文件推送

## 改动范围

### 1. `plugin/src/view.ts`

**修改 `pushCurrentNote()`**：
- 先检查 `activeEditor`，有内容则直接推送（原逻辑不变）
- 无编辑器时，弹出 `NotePushModal`

**新增 `NotePushModal` 类**：
- 继承 `FuzzySuggestModal<string>`
- 列出 Vault 中所有 `.md` 文件路径
- 选中后读取文件内容，调用 `plugin.sendNoteSync(path, content)` 推送
- 空内容时提示"Sideloom: 该笔记无内容"

### 2. `plugin/src/settings.ts`

**export `FileSuggestModal`**：
- 当前 `FileSuggestModal` 是 `settings.ts` 内部私有类
- 改为 export，以便 `view.ts` 复用（或 `view.ts` 新建独立 `NotePushModal`）

实际选择：在 `view.ts` 中新建独立的 `NotePushModal`，不复用 `settings.ts` 的 `FileSuggestModal`。原因：`NotePushModal` 的行为不同（选中后推送而非返回路径给回调），保持职责分离。

## 代码设计

### NotePushModal（view.ts 新增）

```typescript
class NotePushModal extends FuzzySuggestModal<string> {
  private plugin: SideloomPlugin;

  constructor(app: App, plugin: SideloomPlugin) {
    super(app);
    this.plugin = plugin;
    this.setPlaceholder("搜索笔记推送到手机...");
  }

  getItems(): string[] {
    return this.app.vault.getFiles()
      .filter(f => f.extension === "md")
      .map(f => f.path);
  }

  getItemText(item: string): string {
    return item;
  }

  async onChooseItem(item: string): void {
    const content = await this.app.vault.adapter.read(item);
    if (!content.trim()) {
      new Notice("Sideloom: 该笔记无内容");
      return;
    }
    this.plugin.sendNoteSync(item, content);
    new Notice(`Sideloom: 已推送「${item}」`);
  }
}
```

### pushCurrentNote 修改（view.ts）

```typescript
private async pushCurrentNote() {
  const editor = this.app.workspace.activeEditor?.editor;
  const file = this.app.workspace.activeEditor?.file;
  if (editor && file) {
    const content = editor.getValue();
    if (!content.trim()) {
      new Notice("Sideloom: 当前笔记无内容");
      return;
    }
    this.plugin.sendNoteSync(file.name, content);
    new Notice(`Sideloom: 已推送「${file.name}」`);
    return;
  }
  new NotePushModal(this.app, this.plugin).open();
}
```

## 不改动的部分

- Core 端：`note:sync` → `note:update` 路由不变
- Display 端：`note:update` 处理不变
- 协议格式：`{ title, content }` 不变（title 从 `file.name` 变为完整 `path`，但 Display 只做展示，不影响）
- 快捷入口按钮 UI：不变，仍然是"推送笔记 📤"