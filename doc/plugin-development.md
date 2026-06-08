# Sideloom Obsidian 插件开发文档

## 概述

Sideloom Obsidian 插件是整个 Sideloom 系统中 **Producer Adapter** 的第一个实现，作为 Obsidian 的侧边栏面板提供仪表盘视图。当前阶段聚焦于独立可用的仪表盘功能，后续将对接 Sideloom Core 实现跨端推送与协同。

- **插件 ID**：`sideloom`
- **当前插件版本**：`1.1.0`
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
│   ├── main.ts            # 插件入口：注册视图、ribbon、命令、设置页、模式调度、连接生命周期
│   ├── view.ts            # DashboardView：仪表盘视图，按 syncMode 条件渲染协同 UI
│   ├── settings.ts        # 设置页：数据模型、SettingTab、文件/文件夹选择器
│   └── core-launcher.ts   # Core 子进程启动器：spawn/kill/状态/日志（基于 child_process）
└── dashboard.html         # 早期 HTML 原型（已不再同步维护，仅供参考）
```

## 技术栈

| 层 | 技术 |
|----|------|
| 运行时 | Obsidian Plugin API (`ItemView`, `WorkspaceLeaf`) + Node 内置模块（`os.networkInterfaces()`） |
| 语言 | TypeScript (ES2020, strict) |
| 打包 | esbuild (bundle → CJS, external `obsidian`, **`platform: "node"`** 允许 `os` 等 Node 模块) |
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
- [ ] 父任务 [[10-项目执行/示例项目]] | priority:high | due:2026-06-08
  - [ ] 二层子任务 | priority:medium
  - [x] 已完成子任务 | priority:low | completed:2026-06-08
```

格式规则：
- `- [ ]` 未完成，`- [x]` 已完成
- 父任务使用无缩进行；子任务使用两个空格缩进，目前仅支持二层结构
- `priority:high|medium|low` 优先级
- `due:YYYY-MM-DD` 截止日期
- `completed:YYYY-MM-DD` 完成日期，勾选完成时自动写入，取消完成时清空
- 任务描述中可使用 `[[路径/文档名]]` 或 `[[路径/文档名|别名]]` 作为短标签入口
- 首次运行自动写入默认数据

解析规则（`TASK_LINE_RE`）：
```
/^(\s*)- \[(.)\] (.+?)( \| priority:(high|medium|low))?( \| due:(\d{4}-\d{2}-\d{2}))?( \| completed:(\d{4}-\d{2}-\d{2}))?\s*$/
```

#### 3.2 多清单管理

- 卡片标题右侧下拉选择器切换清单
- `+` 按钮弹出 Obsidian 原生 Modal 新建清单
- 每个清单独立存储为 `sideloom-tasks-<名称>.md`
- 归档文件自动排除在下拉列表外

#### 3.3 归档机制

**手动归档（主要方式）**：
- 已完成任务（`done === true`）的行尾出现 📦 按钮
- 点击立即归档单条任务到对应 `xxx-archive.md` 文件（不检查完成时间）

**自动归档（兜底）**：
- 已完成且 `completedAt` 距今超过 30 天的任务自动移入对应归档文件
- 在 `loadTasks()` 时检查，作为长期未清理的兜底
- 归档文件格式与主清单一致，保持可读性

- 输入框（文本） + 关联文档下拉（可选，写入 `[[路径]]` 短标签） + 优先级下拉（高/中/低，默认中） + 日期选择器（默认今天） + 新增按钮
- 支持 Enter 键快捷添加
- 添加后自动保存到 `sideloom-tasks.md`

#### 3.3 任务操作

| 操作 | 行为 |
|------|------|
| 点击任务复选框 | 切换完成/未完成状态，立即持久化；父任务和子任务互不自动联动 |
| 点击任务名称 | 切换完成/未完成状态，立即持久化 |
| 点击任务短标签 | 打开对应 Obsidian 文档，支持缺省 `.md` 后缀自动补全；多个短标签可分别点击 |
| 悬停任务行 | 显示编辑 ✎ / 新增子任务 ＋ / 归档 📦（仅已完成）/ 删除 ✕ 按钮 |
| 点击编辑 ✎ | 内联修改文字/优先级/日期 |
| 点击新增子任务 ＋ | 在父任务下新增二层子任务，默认中优先级、无截止日期 |
| 点击归档 📦 | 立即将该任务及其子任务移入 `xxx-archive.md`（仅已完成父任务可见） |
| 点击删除 ✕ | 弹出确认弹窗后删除 |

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
| 每日笔记 📝 | 调用 Daily Notes 插件（若启用）或按配置创建文件 |
| 新笔记 📄 | 按配置创建文件并在编辑区打开 |
| 灵感 💡 | 按配置创建文件并在编辑区打开 |

文件如已存在则直接打开，不重复创建。每个快捷入口可通过设置页配置模板文件、输出目录和文件名格式。

### 5. 设置页

在 Obsidian 设置 → Sideloom 中提供完整的插件配置，按使用动线排序：

| 顺序 | 区域 | 配置项 | 说明 |
|------|------|--------|------|
| 1 | 每日笔记 | 模板文件 / 输出目录 / 文件名格式 | `{{date}}` → YYYYMMDD，`{{datetime}}` → YYYYMMDDHHmmss；详见下方「文件名格式」 |
| 1.5 | 每日笔记（仅当核心「日记」插件已启用时显示）| 「导入日记设置」按钮 | 一键从 `internalPlugins.getPluginById("daily-notes")` 读取 `folder / template / format` 覆盖上方三项 |
| 2 | 新笔记 | 同上 | — |
| 3 | 灵感 | 同上 | — |
| 4 | 待办清单 | 输出目录 | 待办清单文件（sideloom-tasks*.md）存放目录 |
| 5 | 使用模式 | 协同模式开关 | 默认 false；开启后才显示后续 Core 相关区域 |
| 6 | Core 启动（仅 Sync）| 启动方式 / 二进制路径 / 自动启动 / 退出保留 / 状态 / 日志 | 启动方式：手动 / 插件管理；移动端不支持插件管理 |
| 7 | Core 连接（仅 Sync）| Core 地址 / Display 地址 / Token / 连接断开按钮 | 状态变化时设置页自动刷新 |

- 模板文件和输出目录均支持文本输入 + "浏览"按钮（FuzzySuggestModal 选择器）
- 新建文件时自动复制模板内容，输出目录不存在时自动递归创建
- 设置通过 `obsidian` 原生 `loadData()` / `saveData()` 持久化
- 「使用模式」开关位于待办清单之后，开启后向下展开 Core 配置，符合视觉动线

#### 5.1 文件名格式

`buildFileNameFormatSetting` 改为 **预设下拉 + 自定义文本框** 组合：

| 类型 | 选项 |
|------|------|
| 预设（10 个） | `YYYY-MM-DD` / `YYYY-MM-DD-dddd` / `YYYY/MM/DD` / `YYYYMMDD` / `YY-MM-DD` / `YYYY年MM月DD日` / `YYYY-MM-DD-HHmm` / `{{date}}` / `{{datetime}}` / `note-{{date}}` / `idea-{{date}}` |
| 自定义 | 选「自定义…」后显示文本输入框，可手填任意格式 |

`resolveFileName` 支持的占位符（在 `{{date}}` / `{{datetime}}` 之外）：

| 占位符 | 输出 | 示例 |
|--------|------|------|
| `YYYY` | 4 位年 | 2026 |
| `YY` | 2 位年 | 26 |
| `MM` | 2 位月 | 06 |
| `DD` | 2 位日 | 01 |
| `HH` | 24 小时 | 09 |
| `mm` | 分钟 | 07 |
| `ss` | 秒 | 30 |
| `dddd` | 中文星期 | 星期一 |

下拉切换预设时立即 `saveSettings()` 并 `display()` 重渲染设置页；选「自定义…」保留当前值不覆盖。

### 6. 样式主题适配

- 所有颜色使用 Obsidian CSS 变量（`--background-secondary`、`--text-normal`、`--interactive-accent`、`--color-green` 等）
- 亮色/暗色主题自动切换，无需插件额外处理
- 卡片 hover 渐变光效使用 `color-mix()` 动态混合主题色

### 7. 布局

```
┌──────────┬──────────────────────┐
│ 时间日期  │      快捷入口          │  row 1
├──────────┴──────────────────────┤
│          待办清单                │  row 2+
│  [输入] [优先级▼] [日期📅] [新增] │
│  全部 N  未完成 N  ... | 排序 ↕  │
│  ⠿ ☐ 任务标签        日期 优先级 📦 ✎ ✕  │
└────────────────────────────────┘
```

任务行采用 CSS Grid 9 列布局：`16px 18px 1fr 84px 36px 24px 24px 24px 24px`（拖把/复选框/标签/日期/优先级/归档/编辑/新增子任务/删除）。📦 仅在已完成时可点，未完成时 `visibility: hidden` 占位以保证列对齐。

CSS Grid 3 列布局。时间卡片占 1 列，快捷入口占 2 列，两者宽度之和与待办清单一致。列表区域 `max-height: 360px` 可滚动。

## Core 集成（已实现）

| 功能 | 说明 |
|------|------|
| WS 连接 | 插件启动时自动尝试连接 Core 一次，失败不重试，由用户点击「连接 Core」按钮手动重连 |
| 自动注册 | 首次连接自动调用 POST /api/clients/pair 注册为 producer |
| 自动推送 | 每次 saveTasksToFile() 后自动发送 kanban:sync 到 Core |
| 手动推送 | 待办清单标题栏 📲 推送按钮，点击后推送当前清单 |
| 设备状态 | 快捷入口卡片右侧内联显示手机在线/离线状态 |
| 连接按钮 | 「扫码连接」按钮复用：未连接显示「连接 Core」/失败时「连接失败 重试」/已连接恢复「扫码连接」 |
| 推送笔记 | 快捷入口"推送笔记 📤"：有编辑器时推送当前笔记，无编辑器时弹出 NotePushModal 搜索选择任意 .md 文件推送 |
| 多任务列表推送 | "推送全部"按钮 + 连接时自动推送所有清单 |
| 指定设备推送 | 设备选择器下拉框 + targetDisplayId 参数传递 |
| 设备管理 | 设备管理按钮 + DeviceManagerModal（查看/移除已配对设备） |
| 拖拽排序 | HTML5 Drag API + drag handle + reorder 保存 |
| 推送反馈 | `sendKanbanSync / sendNoteSync` 返回 `boolean`；未连接 Core 时弹 Notice「未连接 Core，无法推送」；无清单时弹「暂无待办清单可推送」；成功推送弹「已推送 N 份清单」；不再用按钮假动画显示成功 |
| 设置页 | Core 地址配置 + 连接/断开按钮 + 实时状态文字 |
| 主题同步 | MutationObserver 监听 Obsidian 主题变化，发送 theme:update 到 Core（含 CSS 变量） |
| QR 多 LAN IP | 扫码弹窗中 `core` 参数为多个 IP（逗号分隔）时，Display 端并发探测首个可达地址（3s 超时） |

### WS 消息流

```
插件 -> Core:  kanban:sync    (保存任务时自动发送)
插件 -> Core:  note:sync      (推送笔记时发送)
插件 -> Core:  theme:update   (Obsidian 主题切换时自动发送)
Core -> 插件:  device:online  (手机上线通知)
Core -> 插件:  device:offline (手机离线通知)
Core -> 插件:  sync:status    (推送送达/失败反馈)
```

### QR 多 LAN IP 自动扫描

实现位置：`view.ts` `QRModal._renderQR()` + `getLanIPs()`。

- 默认 `core` 参数 = `settings.coreUrl` 去前缀 `ws://` 和后缀 `/ws`
- **localhost 特殊处理**：当 `coreHost` 匹配 `localhost / 127.0.0.1 / 0.0.0.0` 时，通过 `os.networkInterfaces()` 枚举所有 IPv4 非 internal 地址
- 多 IP 时 `coreParam = ip1:30001,ip2:30001,...`（保留端口），Display 端 `probeBestCore` 并发 `GET /api/pairing-code` 探测，首个 200 的胜出
- 单 IP / 非 localhost 时保持原样：仅传一个地址，避免无谓的并发探测
- 这样在开发环境（Plugin 跑在电脑上、Display 跑在手机上）无需手动查 IP，扫码即配对

## 待实现功能

| 功能 | 优先级 |
|------|--------|
| Display 子任务展示与回写 | 见 `doc/implementation-roadmap.md` Issue #7 |

> Plugin 端已支持二层 Markdown 子任务；跨端 Display 展示、协议字段和回写联动仍在待开发路线中。

## 构建与部署

```bash
# 安装依赖
cd plugin && npm install

# 开发模式（监听文件变化）
npm run dev

# 生产构建（minify）
npm run build

# 复制到 Obsidian 测试仓库（源码修改后必须执行）
cp main.js manifest.json styles.css ../test-vault/.obsidian/plugins/sideloom/
```

构建输出：
- `main.js` — esbuild 打包的插件代码（CJS 格式，`obsidian` 为 external）
- 源映射（dev 模式 inline，prod 模式关闭）

> **重要**：修改插件源码后，必须重新执行 `npm run build` 并同步产物到 `test-vault/` 中，否则 Obsidian 加载的仍是旧版插件。命令：
> ```
> cp main.js manifest.json styles.css ../test-vault/.obsidian/plugins/sideloom/
> ```
> 注意 `data.json` 无需覆盖，它存储用户配置。如果 `manifest.json` 未修改也可跳过。

## 测试仓库

项目根目录下 `test-vault/` 为测试用 Obsidian 仓库，按 PARA 思路预置了可演示目录和文档：

```
test-vault/
├── 00-收件箱/
│   └── 00-快速记录/              # 临时收集、待整理记录
├── 10-项目执行/                  # 当前项目与项目文档
├── 20-能力领域/                  # 长期维护的能力地图
├── 30-知识资源/                  # 资料、教程、参考文档
├── 40-输入输出/
│   └── 40-日常记录/
│       ├── 每日日志/
│       ├── 工作日志/
│       └── 待办清单/
│           ├── sideloom-tasks.md
│           └── sideloom-tasks-工作.md
├── 90-系统管理/
│   ├── 10-模板/                  # 每日笔记、新笔记、灵感模板
│   └── 20-模板规范/
└── .obsidian/
    ├── community-plugins.json    # ["sideloom"] 已启用
    └── plugins/
        └── sideloom/
            ├── main.js           # 构建产物
            ├── manifest.json     # 插件元数据
            ├── styles.css        # 样式文件
            └── data.json         # 设置数据（已配置四个目录路径）
```

用 Obsidian 打开 `test-vault/` 目录即可加载插件进行调试。

### 测试仓库预配置

`data.json` 中已配置的默认值：

| 模块 | 模板文件 | 输出目录 | 文件名格式 |
|------|---------|---------|-----------|
| 每日笔记 | `90-系统管理/10-模板/daily-template.md` | `40-输入输出/40-日常记录/每日日志` | `daily-{{date}}` |
| 新笔记 | `90-系统管理/10-模板/note-template.md` | `30-知识资源` | `note-{{date}}` |
| 灵感 | `90-系统管理/10-模板/idea-template.md` | `00-收件箱/00-快速记录` | `idea-{{date}}` |
| 待办清单 | — | `40-输入输出/40-日常记录/待办清单` | — |

### 模板文件格式

所有模板均使用 `{{date}}` 占位符，新建时自动替换为当前日期（YYYYMMDD）：

- **每日笔记模板**：含 frontmatter（date）和"今日待办"区域
- **新笔记模板**：含 frontmatter（date + tags）
- **灵感模板**：含 frontmatter（date + idea 标签）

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
| 2026-05-29 | 快捷入口支持设置页：可配置模板文件、输出目录、文件名格式 |
| 2026-05-29 | 设置页新增待办清单输出目录配置 |
| 2026-05-29 | test-vault 重构：按 daily/note/idea/task 分类存放模板和文件 |
| 2026-05-29 | 下拉清单名称显示优化：剥离目录前缀和后缀，仅显示清单名称 |
| 2026-05-29 | 对接 Core：WS 连接、自动配对注册、保存自动推送、设备状态显示 |
| 2026-05-29 | 新增 📲 推送按钮，手动推送当前清单；设备状态移至快捷入口右侧内联 |
| 2026-05-29 | 主题同步：MutationObserver 监听 Obsidian 主题切换，发送 theme:update（含 CSS 变量） |
| 2026-05-30 | 静默异常日志：所有空 catch 块添加 console.error 输出（main.ts 3处, view.ts 3处） |
| 2026-05-30 | 删除确认弹窗：ConfirmDeleteModal（Obsidian Modal API），取消/确认删除按钮 |
| 2026-05-30 | 键盘导航：任务项 tabindex+role+aria-label，筛选按钮 role=tablist/tab，Enter/Space/Delete/方向键支持 |
| 2026-05-30 | 构建说明更新：源码修改后必须同步产物到 test-vault |
| 2026-05-30 | 推送笔记到手机：sendNoteSync + 快捷入口"推送笔记"按钮 + note:sync 消息 |
| 2026-05-30 | 推送笔记智能回退：无编辑器时弹出 NotePushModal（FuzzySuggestModal）搜索选择 Vault 中任意 .md 文件推送 |
| 2026-05-30 | Display：Markdown 解析器重写，支持全级别标题/列表/代码块/引用/内联格式 |
| 2026-05-30 | Display：移除"同步任务"标签页，笔记面板独立展示 |
| 2026-05-30 | Display：番茄钟改造——图标按钮/设置弹窗/专注休息自动切换/自定义时长 |
| 2026-05-30 | Display：时间卡片对齐插件格式——HH:MM:SS秒数/YYYY年M月D日/模拟时钟左数字右 |
| 2026-05-30 | 插件筛选按钮数量格式改为括号：全部(N)、未完成(N)、今天(N) |
| 2026-05-30 | 推送按钮改为全量推送（合并"推送"/"全部"按钮，删除设备选择器） |
| 2026-05-30 | 修复编辑任务时点击优先级/日期立即保存的 bug（排除编辑表单元素） |
| 2026-05-30 | Display：点击完成同步回 Obsidian——三端双向任务同步链（kanban:task-update） |
| 2026-05-30 | 归档按完成时间：TaskItem 新增 completedAt 字段，完成满30天归档 |
| 2026-05-30 | Display：移除右上角时间，修复 parseTasks 正则兼容 completed: 字段 |
| 2026-05-30 | 扫码连接：Plugin 生成 QR 弹窗 + Display URL 自动配对 + 摄像头扫码 |
| 2026-05-30 | Plugin：待办清单新增 "📦 归档" 按钮，手动触发归档 |
| 2026-05-30 | Display：待办清单新增排序功能（默认/优先级/截止日期） |
| 2026-05-30 | 快捷入口改为 flex 布局一行显示（5 个按钮均分宽度） |
| 2026-05-30 | 扫码连接按钮移至快捷入口卡片内（与每日笔记/新笔记/灵感/推送笔记并列） |
| 2026-05-30 | README 重写：功能列表/技术栈/快速开始/使用说明/消息协议/文档索引 |
| 2026-05-30 | 毛玻璃质感：Plugin 卡片/按钮/模态框 + Display 卡片/任务项/按钮/弹窗 backdrop-filter |
| 2026-05-30 | Display 添加渐变背景，@supports 降级纯色以兼容不支持 blur 的浏览器 |
| 2026-05-31 | 连接策略改造：启动时自动连接一次，失败不重试，复用「扫码连接」按钮作为手动连接入口 |
| 2026-05-31 | onLayoutReady 不再自动 activateView，修复启用/禁用插件时关闭设置面板的问题 |
| 2026-05-31 | 归档改造：移除筛选栏全局「📦 归档」按钮，改为已完成任务行尾的单条归档按钮（不限完成时间），保留 30 天自动归档作为兜底 |
| 2026-05-31 | 任务行布局升级：flex 改 CSS Grid 8 列固定宽度，解决优先级/日期/操作图标列对齐问题，📦 始终占位 |
| 2026-05-31 | 使用模式分层（Phase 1）：默认 Local 模式，Local 模式严格隐藏推送/扫码/设备 UI；用户在设置页主动切换 Sync |
| 2026-05-31 | Core 启动器：新增 core-launcher.ts，支持手动/插件管理两种 Core 启动方式，spawn 子进程 + 实时日志 + 移动端禁用 |
| 2026-05-31 | Sync 启动逻辑：managed+autoStart 模式下 spawn Core 后轮询 /api/pairing-code（10s 超时）再连接，取代固定 2s 延迟 |
| 2026-05-31 | 设置页订阅 coreLauncher 状态变化自动刷新，避免用户手动 reload |
| 2026-05-31 | 设置页「使用模式」开关移至待办清单之后，开启后向下展开 Core 配置（视觉动线） |
| 2026-06-01 | 推送反馈重写：`sendKanbanSync / sendNoteSync` 返回 `boolean`，`pushAllFiles` 弹"未连接 / 暂无清单 / 已推送 N 份"三态 Notice；移除「📲 推送」按钮假成功动画 |
| 2026-06-01 | QR 多 LAN IP 扫描：localhost 环境下 `os.networkInterfaces()` 枚举所有 IPv4，逗号拼接后让 Display 并发探测；esbuild 加 `platform: "node"` 允许引入 Node 内置模块 |
| 2026-06-01 | 文件名格式改下拉预设（10 个常见格式）+ 自定义文本框，`resolveFileName` 新增 YYYY/YY/MM/DD/HH/mm/ss/ddddd 占位符 |
| 2026-06-01 | 每日笔记下方新增「导入日记设置」按钮：核心「日记」插件启用时显示，一键读取 `folder / template / format` 覆盖 Sideloom 同名设置 |
| 2026-06-08 | Plugin 待办清单支持二层 Markdown 子任务；复选框独立完成，短标签打开文档，父任务可新增子任务，归档时保留子任务 |
| 2026-06-08 | 原「今日概览」改为「当前上下文」：实时跟踪打开文档，显示当前文档与关联任务筛选；任务正文点击打开首个关联文档 |
| 2026-06-08 | 移除「当前上下文」首页卡片和关联任务筛选 |
| 2026-06-08 | 待办点击行为调整：任务名称切换完成，短标签跳转文档；新增待办表单支持选择关联文档 |
| 2026-06-08 | 移除知识库首页「当前项目」卡片，首页保留收件箱、知识地图、复盘维护和常用入口 |
| 2026-06-08 | 发布 Plugin `1.1.0` 小版本：知识库首页精简、PARA 演示仓库、二层子任务、关联文档短标签与文档同步 |
