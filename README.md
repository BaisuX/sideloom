# Sideloom

将闲置手机/平板转化为 Obsidian 的第二块屏幕，实时展示待办清单、笔记内容和番茄钟。

```
Obsidian 插件(读/写 .md) ──WebSocket──> Core(纯中转) ──WebSocket──> 手机/平板(展示)
```

---

## 功能

> 当前插件小版本：`v1.1.0`。本版本聚焦 Obsidian Plugin 本地体验：PARA 演示仓库、知识库首页精简、二层子任务、关联文档短标签与待办点击行为优化。

| 功能 | 说明 |
|------|------|
| 待办清单管理 | 多任务清单、二层子任务、关联文档短标签、筛选（全部/未完成/今天/明天/最近7天）、排序、拖拽排序 |
| 手机端同步展示 | WebSocket 实时推送，双向同步——手机点击完成任务自动写回 Obsidian |
| 笔记推送 | 推送当前编辑器或搜索选择任意 .md 笔记到手机端，完整 Markdown 渲染 |
| 时间卡片 | 模拟时钟 + 数字钟（含秒数）+ 公历/农历日期 |
| 番茄钟 | 专注/休息自动切换，自定义时长，完成通知+震动，进度环 SVG |
| 主题同步 | 自动跟随 Obsidian 深色/浅色主题，CSS 变量同步 |
| 扫码连接 | 插件生成配对 QR 码，手机相机扫码或 Display 内摄像头扫码即连 |
| PWA 支持 | 可安装到手机桌面，离线缓存 |
| APK 稳定性 | HBuilderX 环境内置调试控制台、ErrorBoundary、扫码 fallback、当前网段 Core 扫描 |

---

## 技术栈

| 模块 | 运行时 | 语言 | 框架/打包 |
|------|--------|------|-----------|
| Core | Node.js 20+ | TypeScript 5.5 | ws 8.18 / tsx |
| Plugin | Obsidian API 1.7 | TypeScript 5.5 | esbuild |
| Display | 浏览器 | TypeScript 5.8 | React 19 + Vite 6 |

---

## 项目结构

```
sideloom/
├── core/              # 后端中转服务
├── plugin/            # Obsidian 插件
├── display/           # 手机/平板 SPA (PWA)
├── test-vault/        # Obsidian 测试仓库（含预装插件）
├── doc/               # 设计文档与开发记录
└── docs/superpowers/  # 功能规格文档
```

---

## 快速开始

### 1. 启动 Core

```bash
cd core
npm install
npm run dev          # 开发模式，端口 30001
# 或
npm run build        # 编译 TypeScript
node dist/index.js   # 生产运行
```

Core 启动后数据保存在 `~/.sideloom/`（配对 token、配置）。

### 2. 安装插件

```bash
cd plugin
npm install
npm run build        # 编译插件
# 将 main.js / manifest.json / styles.css 复制到 Obsidian plugins 目录
cp main.js manifest.json styles.css <你的vault>/.obsidian/plugins/sideloom/
```

在 Obsidian 设置中启用插件。**默认进入本地模式**，所有协同功能（推送/扫码/设备管理）严格隐藏。如需启用：

- **本地模式（默认）**：仅在 Obsidian 内使用待办/快捷入口/笔记，无需启动 Core
- **协同模式**：在 Sideloom 设置页打开「协同模式」开关，启用多端同步，需 Core 后端配合

如选协同模式，可填写 Core 二进制路径让插件自动启动 Core，或保持手动启动方式。

### 协同模式：Core 启动方式

| 方式 | 说明 |
|------|------|
| 手动启动 | 自行用命令行启动 Core（`cd core && npm run dev`） |
| 插件管理 | 在设置页填写 Core 二进制路径，插件 spawn 子进程；可勾选「加载时自动启动」 |

### 3. 打开手机 Display

启动 Display 开发服务器：

```bash
cd display
npm install
npm run dev          # 端口 30002
```

也可以用 `npm run build` 构建后部署到本地或局域网 Web 服务器。

Display 配对页支持：

- 扫码连接：页面内摄像头预览优先，失败后 fallback 到 HBuilderX 原生扫码/拍照/手动输入
- 局域网扫描：只扫描当前手机 IP 所在网段，例如 `192.168.10.123` 只扫 `192.168.10.*`
- 内置调试控制台：长按配对页 logo 或仪表盘状态圆点 3 秒打开，可导出 Console/网络/WS/错误日志

**扫码连接：** 在 Obsidian 侧边栏打开 Sideloom 面板 → 快捷入口点击「扫码连接」→ 弹出 QR 码 → 手机相机扫码或在 Display 页面点击「扫码连接」扫描。

**手动连接：** 在 Display 页面输入 Core 地址（如 `192.168.1.100:30001`）和配对码（显示在插件面板），点击"连接 Core"。

---

## 使用说明

### 待办清单

- **新增待办**：输入文字，可选择关联文档，选择优先级和截止日期，点击"新增"
- **关联文档**：新增时选择文档会写入 `[[路径]]` 短标签；点击短标签打开对应 Obsidian 文档
- **完成任务**：点击任务名称或复选框切换完成/未完成
- **子任务**：父任务行点击 `＋` 新增二层子任务，子任务可独立完成
- **筛选**：全部 / 未完成 / 今天 / 明天 / 最近7天
- **排序**：默认 / 优先级 / 截止日期（点击排序按钮切换）
- **多清单**：下拉选择不同清单（默认存放在 `40-输入输出/40-日常记录/待办清单/`，可在插件设置中调整）
- **编辑**：悬停任务行，点击 ✎ 按钮修改文字/优先级/日期
- **归档**：已完成任务行尾出现 📦 按钮，点击立即归档到 `-archive.md` 文件；加载清单时仍会自动归档「已完成且超 30 天」的任务作为兜底
- **推送**：点击"📲 推送"将全部清单推送到手机端

### 笔记推送

- 有编辑器打开 → 推送当前笔记内容
- 无编辑器 → 弹出文件搜索选择框，选择任意 .md 笔记推送

### 手机端操作

- 点击任务名称可切换完成/未完成，自动同步回 Obsidian
- 番茄钟控制：开始/暂停/重置/设置，专注结束自动切休息模式
- 底部 Dock：重新连接 / 重新配对 / 常亮 / 烧屏防护 / 布局模式 / 设置

---

## 消息协议

| 消息类型 | 方向 | 说明 |
|----------|------|------|
| `kanban:sync` | Plugin → Core | 待办数据推送 |
| `kanban:update` | Core → Display | 待办推送到手机 |
| `kanban:task-update` | Display → Core → Plugin | 手机完成任务同步回 Obsidian |
| `kanban:ack` | Display → Core | 手机确认收到 |
| `note:sync` | Plugin → Core | 笔记推送 |
| `note:update` | Core → Display | 笔记推送到手机 |
| `theme:update` | Plugin → Core → Display | 主题颜色同步 |
| `device:online` | Core → Plugin | 设备上线通知 |
| `device:offline` | Core → Plugin | 设备离线通知 |
| `sync:status` | Core → Plugin | 推送状态反馈 |

---

## 设计原则

1. **插件是唯一数据源** — 所有数据存于 Obsidian vault 的 `.md` 文件
2. **Core 不存业务数据** — 只存设备 token，纯消息转发
3. **极简协议** — 10 个 WS 消息类型 + 3 个 REST 接口
4. **单用户本地** — 无需数据库、权限、多租户

---

## 文档

| 文档 | 说明 |
|------|------|
| [系统设计方案](./Sideloom%20-%20多端协同工作台系统设计方案.md) | 架构概述、协议、组件 |
| [doc/simplified-design.md](./doc/simplified-design.md) | 核心设计：模型、协议、存储 |
| [doc/core-architecture.md](./doc/core-architecture.md) | Core 内部架构 |
| [doc/implementation-roadmap.md](./doc/implementation-roadmap.md) | 实现路线图与验证链路 |
| [doc/plugin-development.md](./doc/plugin-development.md) | 插件开发进度与变更记录 |
| [doc/usage.md](./doc/usage.md) | 详细使用说明与故障排查 |

---

## 参与贡献

1. Fork 本仓库
2. 新建 `feat_xxx` 分支
3. 提交代码
4. 新建 Pull Request

修改插件源码后需执行：

```bash
cd plugin && npm run build
cp main.js manifest.json styles.css ../test-vault/.obsidian/plugins/sideloom/
```
