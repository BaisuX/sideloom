## 项目结构

三个独立包，无 monorepo 工具（各自 `npm install` 和 `npm run build`）：

| 包 | 入口 | 端口 | 模块系统 |
|----|------|------|----------|
| `core/` | `src/index.ts` → `dist/index.js` | 30001 (HTTP+WS) | CommonJS |
| `plugin/` | `src/main.ts` → `main.js` (esbuild bundle) | — | CommonJS (Obsidian) |
| `display/` | `src/main.tsx` → `dist/` (Vite SPA) | 30002 (dev) | ESNext |

数据流：Plugin (读/写 .md) → WebSocket → Core (纯中转) → WebSocket → Display (展示)
双向：Display 的 kanban:task-update 经 Core 回到 Plugin 写入 Obsidian vault。

## 开发命令

```bash
# Core
cd core && npm run dev        # tsx watch src/index.ts，端口 30001

# Plugin（无 dev server，编译即完成）
cd plugin && npm run build    # tsc 类型检查 → esbuild bundle → main.js
# 部署到测试仓库：
cp main.js manifest.json styles.css ../test-vault/.obsidian/plugins/sideloom/

# Display
cd display && npm run dev     # Vite dev server，端口 30002
cd display && npm run build   # tsc -b && vite build
```

**注意**：Plugin 没有 dev/watch 模式。`npm run dev` 只是 esbuild 单次构建。修改 Plugin 源码后需手动 `npm run build` + 复制文件。

## display/dist/ 构建产物版本管理

`display/dist/` 纳入 Git 供 HBuilderX 打包 APK。修改 Display 源码后：

1. `cd display && npm run build`
2. `git add -f display/dist/`  （`.gitignore` 忽略 `dist/`，需 `-f`）
3. 同 commit 提交 dist 变更

`display/public/manifest.json` 是 HBuilderX 5+ App 配置，Vite 构建时自动复制到 `dist/`。
`vite.config.ts` 已配置 `base: './'`，确保 APK 资源路径为相对路径。

## Core 运行时数据

- 数据目录：`~/.sideloom/`（`clients.json` + `config.json`）
- Core 不存业务数据，只存配对 token 和设备信息
- 配对码为 6 位数字，每 30 分钟自动刷新

## WebSocket 认证

Core WebSocket 使用 `?token=` query param 认证（非 header）。Display 和 Plugin 配对后获得 token 并存下，Core 重启后 token 不变。

## Plugin 连接策略

Plugin 启动时**自动尝试连接 Core 一次**，失败后**不重试**，由用户手动点击「连接 Core」按钮重新触发：

- 状态字段：`coreConnected`、`connectionFailed`（`plugin/src/main.ts:12-13`）
- 连接按钮复用「扫码连接」位置（`plugin/src/view.ts` 的 `#sl-qr-btn`），未连接时显示「连接 Core」/「连接失败 重试」，已连接时恢复为「扫码连接」
- `onLayoutReady` 不再自动 `activateView()`，避免启用/禁用插件时关闭设置面板

## 使用模式（Phase 1）

引入「本地模式 / 协同模式」两层：

- **Local（默认）**：仅本地待办/快捷入口/笔记，所有协同 UI 严格隐藏（`syncMode === false`）
- **Sync**：启用后显示推送/扫码/设备管理等协同 UI，需要 Core 后端

关键文件：
- `plugin/src/core-launcher.ts` — 插件 spawn Core 子进程（基于 `child_process`），支持 manual / managed 两种启动方式；移动端 `Platform.isMobile` 不支持
- `settings.coreLaunch`：`{ mode, binaryPath, autoStart, keepAlive }` — 启动方式 / 二进制路径 / 加载时自启 / 退出时保留
- `main.ts:initSyncIfEnabled()` — Sync 开启时执行：managed+autoStart 模式下 spawn Core 然后**轮询 `/api/pairing-code`** 直到可用再连接（10s 超时），否则直接连接

首次启用插件默认进入 Local 模式（无弹窗引导），用户需主动在设置页开启「协同模式」开关。
切换模式：设置页「协同模式」开关 → `onModeChanged()` → 重渲染所有 DashboardView。
设置页订阅 `coreLauncher.onChange` 在 Core 状态变化（启动中/运行/失败）时自动刷新。
设置页顺序：每日笔记 → 新笔记 → 灵感 → 待办清单 → **使用模式** → Core 启动 → Core 连接（开关之后向下展开，便于阅读）。

## 消息协议

10 个 WS 消息类型：`kanban:sync` / `kanban:update` / `kanban:task-update` / `kanban:ack` / `note:sync` / `note:update` / `theme:update` / `device:online` / `device:offline` / `sync:status`
REST 接口：`GET /api/pairing-code`、`POST /api/pairing-code/regenerate`、`POST /api/clients/pair`、`GET /api/clients`、`DELETE /api/clients/:id`

## 待办任务存盘格式

Plugin 将任务写入 Obsidian vault 的 .md 文件，格式：
```
- [ ] 任务描述 | priority:high | due:2026-05-31
- [x] 已完成任务 | priority:medium | due:2026-05-28 | completed:2026-05-28
```
文件命名：`sideloom-tasks.md`（主清单）/ `sideloom-tasks-工作.md`（子清单）/ `xxx-archive.md`（归档）

归档机制：
- 已完成任务行尾出现 📦 按钮，点击立即归档单条
- 加载清单时仍会自动归档「已完成且超 30 天」的任务作为兜底

## Display 架构要点

- 全局 WebSocket 单例（`src/hooks/useWebSocket.ts` 模块级变量），多个 React 组件共享同一个连接
- 路由：`/` (配对页) → `/dashboard` (仪表盘)
- 客户端存储：`localStorage` key `"sideloom"`
- 自主实现 Markdown 解析（非第三方库），位于 `src/utils/parse.ts`
- 静态资源路径使用相对路径（`./icon.png`），因 APK 通过 `file://` 协议加载
- 二维码配对 URL 格式：`displayUrl/#/?pair=1&core=<host>&code=<6位>`（`#/` 因 HashRouter）
- 扫码：优先 `qr-scanner`（inline 摄像头预览），失败回退 HBuilderX 原生 `plus.barcode`
- `network-scan.ts` 对 `AbortSignal.any()` 做了 polyfill（低版本 Android WebView 不支持）
- 插件生成的 QR URL 中 `core` 参数来自 `settings.coreUrl`（去掉 `ws://` 和 `/ws` 后缀）