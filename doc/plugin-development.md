# Sideloom Obsidian 插件开发文档

## 概述

Sideloom Obsidian 插件是整个 Sideloom 系统中 **Producer Adapter** 的第一个实现，作为 Obsidian 的侧边栏面板提供仪表盘视图。当前阶段聚焦于独立可用的仪表盘功能，后续将对接 Sideloom Core 实现跨端推送与协同。

- **插件 ID**：`sideloom`
- **最低 Obsidian 版本**：1.5.0
- **视图类型**：`sideloom-dashboard-view`（`ItemView`，右侧面板）
- **构建方式**：esbuild 打包为单文件 `main.js`

## 目录结构

```
plugin/
├── manifest.json          # 插件元数据
├── package.json           # 依赖与构建脚本（npm run build / npm run dev）
├── tsconfig.json          # TypeScript 编译配置
├── esbuild.config.mjs     # esbuild 构建配置
├── styles.css             # 仪表盘样式（.sideloom-dashboard 作用域，sl- 前缀）
├── main.js                # 构建产物（esbuild bundle）
├── src/
│   ├── main.ts            # 插件入口：注册视图、ribbon、命令
│   └── view.ts            # DashboardView：仪表盘视图逻辑
└── dashboard.html         # 早期 HTML 原型（已不再同步维护，仅供参考）
```

## 技术栈

| 层 | 技术 |
|----|------|
| 运行时 | Obsidian Plugin API (`ItemView`, `WorkspaceLeaf`) |
| 语言 | TypeScript (ES2020, strict) |
| 打包 | esbuild (bundle → CJS, external `obsidian`) |
| 样式 | CSS（使用 Obsidian CSS 变量，跟随主题自动切换） |
| 数据持久化 | Markdown 文件（`sideloom-tasks.md`，复选框格式） |

## 已实现功能

### 1. 视图生命周期

| 功能 | 实现 |
|------|------|
| 插件加载时自动打开右侧面板 | `app.workspace.onLayoutReady()` → `activateView()` |
| Ribbon 图标手动打开 | `addRibbonIcon("layout-dashboard", ...)` |
| 命令面板打开 | `sideloom:open-sideloom-dashboard` |
| 面板关闭时清理定时器 | `onClose()` 中 `clearInterval()` |

### 2. 时间卡片

- 实时时钟（时:分:秒），每秒更新
- 中文日期显示（年月日 + 星期）
- 使用 Obsidian `--font-monospace` 变量跟随主题字体

### 3. 待办清单

#### 3.1 数据存储

待办数据以 Markdown 复选框格式存储在仓库中。支持多清单分文件管理：

- **主清单**：`sideloom-tasks.md`
- **自定义清单**：`sideloom-tasks-<名称>.md`（通过界面新建）
- **归档**：`sideloom-tasks-archive.md` 或 `sideloom-tasks-<名称>-archive.md`

```markdown
# Sideloom 待办清单

- [ ] 任务描述 | priority:high | due:2026-05-31
- [x] 已完成任务 | priority:medium | due:2026-05-28
```

格式规则：
- `- [ ]` 未完成，`- [x]` 已完成
- `priority:high|medium|low` 优先级
- `due:YYYY-MM-DD` 截止日期
- 首次运行自动写入默认数据

解析规则（`TASK_LINE_RE`）：
```
/^- \[(.)\] (.+?)( \| priority:(high|medium|low))?( \| due:(\d{4}-\d{2}-\d{2}))?\s*$/
```

#### 3.2 多清单管理

- 卡片标题右侧下拉选择器切换清单
- `+` 按钮弹出 Obsidian 原生 Modal 新建清单
- 每个清单独立存储为 `sideloom-tasks-<名称>.md`
- 归档文件自动排除在下拉列表外

#### 3.3 自动归档

- 已完成且截止日期距今超过 30 天的任务自动移入对应归档文件
- 每次加载任务时检查，勾选完成时也触发检查
- 归档文件格式与主清单一致，保持可读性

- 输入框（文本） + 优先级下拉（高/中/低，默认中） + 日期选择器（默认今天） + 新增按钮
- 支持 Enter 键快捷添加
- 添加后自动保存到 `sideloom-tasks.md`

#### 3.3 任务操作

| 操作 | 行为 |
|------|------|
| 点击任务行 | 切换完成/未完成状态，立即持久化 |
| 悬停任务行 | 显示删除按钮 ✕ |
| 点击删除 ✕ | 删除任务，立即持久化 |

#### 3.4 筛选功能

| 筛选 | 逻辑 |
|------|------|
| 全部 | 显示所有任务 |
| 未完成 | `done === false` |
| 今天 | `due === 今天日期` |
| 明天 | `due === 明天日期` |
| 最近7天 | `today <= due <= today+7` |

每个筛选按钮显示对应的任务数量（实时更新）。筛选后对任务的操作（完成/删除）立即反映到数据和计数中。

### 4. 快捷入口

| 按钮 | 行为 |
|------|------|
| 每日笔记 📝 | 调用 Daily Notes 插件（若启用）或创建 `daily-YYYYMMDD.md` |
| 新笔记 📄 | 创建 `note-YYYYMMDD.md` 并在编辑区打开 |
| 灵感 💡 | 创建 `idea-YYYYMMDD.md` 并在编辑区打开 |

文件如已存在则直接打开，不重复创建。

### 5. 样式主题适配

- 所有颜色使用 Obsidian CSS 变量（`--background-secondary`、`--text-normal`、`--interactive-accent`、`--color-green` 等）
- 亮色/暗色主题自动切换，无需插件额外处理
- 卡片 hover 渐变光效使用 `color-mix()` 动态混合主题色

### 6. 布局

```
┌──────────┬──────────────────────┐
│ 时间日期  │      快捷入口          │  row 1
├──────────┴──────────────────────┤
│          待办清单                │  row 2+
│  [输入] [优先级▼] [日期📅] [新增] │
│  全部 N  未完成 N  ... | 排序 ↕  │
│  ☐ 任务  📅日期  优先级 ✎ ✕     │
└────────────────────────────────┘
```

CSS Grid 3 列布局。时间卡片占 1 列，快捷入口占 2 列，两者宽度之和与待办清单一致。列表区域 `max-height: 360px` 可滚动。

## 待实现功能

| 功能 | 优先级 | 依赖 |
|------|--------|------|
| 与 Sideloom Core WebSocket 连接 | 高 | Core 服务就绪 |
| 推送当前笔记到手机看板 | 高 | Core + Display App |
| 自动同步 Obsidian 任务到看板 | 中 | Core 事件流 |
| 拖拽排序待办事项 | 低 | — |
| 待办编辑（双击修改文字/日期） | 低 | — |
| 番茄钟/专注计时器 | 低 | — |
| 从 MD 文件反向导入已有任务 | 低 | — |

## 构建与部署

```bash
# 安装依赖
cd plugin && npm install

# 开发模式（监听文件变化）
npm run dev

# 生产构建（minify）
npm run build

# 复制到 Obsidian 测试仓库
cp main.js manifest.json styles.css ../test-vault/.obsidian/plugins/sideloom/
```

构建输出：
- `main.js` — esbuild 打包的插件代码（CJS 格式，`obsidian` 为 external）
- 源映射（dev 模式 inline，prod 模式关闭）

## 测试仓库

项目根目录下 `test-vault/` 为测试用 Obsidian 仓库：

```
test-vault/
└── .obsidian/
    ├── community-plugins.json    # ["sideloom"] 已启用
    └── plugins/
        └── sideloom/
            ├── main.js
            ├── manifest.json
            └── styles.css
```

用 Obsidian 打开 `test-vault/` 目录即可加载插件进行调试。插件首次运行时会自动创建 `sideloom-tasks.md`。

## 文件变更记录

| 日期 | 变更 |
|------|------|
| 2026-05-29 | 初始创建插件骨架（manifest, main.ts, view.ts, styles.css） |
| 2026-05-29 | 移除创作进度、数据面板、最近修改卡片 |
| 2026-05-29 | 添加终端模拟卡片（后移除） |
| 2026-05-29 | 时间日期改为卡片显示，移除问候语 |
| 2026-05-29 | 添加右侧面板 ItemView、ribbon、命令注册 |
| 2026-05-29 | 样式切换为 Obsidian CSS 变量（主题跟随） |
| 2026-05-29 | 待办数据持久化（JSON → YAML frontmatter → Markdown 复选框） |
| 2026-05-29 | 添加新增待办表单（优先级 + 截止日期） |
| 2026-05-29 | 今日待办与本周任务合并为统一待办清单 |
| 2026-05-29 | 添加筛选功能（全部/未完成/今天/明天/最近7天） |
| 2026-05-29 | 调整布局：快捷入口移至一行二列，待办清单占据第二行起全宽 |
| 2026-05-29 | 视图从右侧面板改为中间编辑区标签页 |
| 2026-05-29 | 添加编辑按钮 ✎，支持内联修改文字/优先级/日期 |
| 2026-05-29 | 数据存储改为 Markdown 复选框格式 |
| 2026-05-29 | 自动归档：已完成超过 30 天的任务移入 archive 文件 |
| 2026-05-29 | 多清单管理：下拉切换 + Modal 新建 |
| 2026-05-29 | 添加排序功能（默认/优先级/截止日期） |
| 2026-05-29 | 全局放大字体（13px 基准） |
| 2026-05-29 | 时间 + 快捷入口宽度与待办清单对齐（1+2=3列） |