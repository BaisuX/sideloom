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

## Display 架构要点

- 全局 WebSocket 单例（`src/hooks/useWebSocket.ts` 模块级变量），多个 React 组件共享同一个连接
- 路由：`/` (配对页) → `/dashboard` (仪表盘)
- 客户端存储：`localStorage` key `"sideloom"`
- 自主实现 Markdown 解析（非第三方库），位于 `src/utils/parse.ts`