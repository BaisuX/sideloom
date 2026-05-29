# Sideloom - 多端协同工作台系统

## 系统概述

将闲置手机转化为辅助显示器，与 Obsidian 深度集成。插件管理待办清单（存储在 `.md` 文件中），通过本地 Core 服务实时推送到手机展示。

```
Obsidian 插件(读/写 .md) ──WebSocket──> Core(纯中转) ──WebSocket──> 手机(展示)
```

## 核心组件

| 组件 | 定位 | 状态 |
|------|------|------|
| **Obsidian 插件** | 待办清单管理 + 数据源 | ✅ 已完成 |
| **Core 中转服务** | WebSocket 消息路由 + 设备配对 | ✅ 已完成 |
| **手机 Display App** | React SPA 接收并展示待办 | ✅ 已完成 |

## 技术栈

| 模块 | 运行时 | 语言 | 打包 |
|------|--------|------|------|
| Core | Node.js 20+ | TypeScript | tsx / tsc |
| Plugin | Obsidian API | TypeScript | esbuild |
| Display | 浏览器 | React 19 + TypeScript | Vite 6 |

## 设计原则

1. **插件是唯一数据源** — 待办数据存于 Obsidian vault 的 `sideloom-tasks*.md`
2. **Core 不存业务数据** — 只存设备 token（`clients.json`），纯转发
3. **极简协议** — 7 个 WS 消息类型 + 3 个 REST 接口
4. **单用户本地** — 不需要数据库、权限体系、多租户

## 协议

| type | 方向 | 说明 |
|------|------|------|
| `kanban:sync` | Producer → Core | 插件同步待办 |
| `kanban:update` | Core → Display | 推送待办到手机 |
| `kanban:ack` | Display → Core | 手机确认收到 |
| `theme:update` | Producer → Core → Display | Obsidian 主题同步 |
| `device:online` | Core → Producer | 设备上线 |
| `device:offline` | Core → Producer | 设备离线 |
| `sync:status` | Core → Producer | 同步反馈 |

## 文档

| 文档 | 说明 |
|------|------|
| [doc/simplified-design.md](./doc/simplified-design.md) | 核心设计：模型、协议、存储 |
| [doc/core-architecture.md](./doc/core-architecture.md) | Core 架构 |
| [doc/implementation-roadmap.md](./doc/implementation-roadmap.md) | 实现路线图（已完成，含 10 条验证链路） |
| [doc/plugin-development.md](./doc/plugin-development.md) | 插件开发进度 |
| [doc/usage.md](./doc/usage.md) | 使用说明：启动、日常使用、主题设置、故障排查 |

## 项目结构

```
sideloom/
├── core/          # 后端中转服务 (6 个 .ts, ~470 行)
├── plugin/        # Obsidian 插件 (3 个 .ts + 1 个 .css, ~1,340 行)
├── display/       # 手机展示 SPA (8 个 .ts/.tsx + 3 个 .css, ~1,030 行)
├── test-vault/    # Obsidian 测试仓库
└── doc/           # 设计文档 (11 个 .md)
```

## 已验证的消息流

```
插件保存任务 → kanban:sync → Core 转发 → 手机 kanban:update → 手机 ACK → 插件收到 delivered
Obsidian 切主题 → theme:update → Core 转发 → 手机自动切换深色/浅色
```