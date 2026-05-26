# Sideloom

多端协同看板系统：将闲置手机或平板变成辅助显示器，与 Obsidian 等工具深度集成，实现「电脑编辑 → 副屏展示」的本地优先工作流。

> **项目状态**：当前仓库以**领域设计、协议规范与 OpenSpec 变更提案**为主，尚未包含可安装的 `package.json` 或业务源码。下文「快速开始」说明如何阅读与参与设计；实现落地后将补充运行与部署步骤。

[English](./README.en.md)

[![TypeScript](https://img.shields.io/badge/TypeScript-first-3178C6?logo=typescript&logoColor=white)](./doc/tech-stack.md) [![Node.js](https://img.shields.io/badge/Node.js-20+-339933?logo=node.js&logoColor=white)](./doc/tech-stack.md) [![pnpm](https://img.shields.io/badge/pnpm-workspace-F69220?logo=pnpm&logoColor=white)](./doc/tech-stack.md) [![Fastify](https://img.shields.io/badge/Fastify-Core-000000?logo=fastify&logoColor=white)](./doc/tech-stack.md) [![WebSocket](https://img.shields.io/badge/WebSocket-ws-010101)](./doc/tech-stack.md) [![SQLite](https://img.shields.io/badge/SQLite-local-003B57?logo=sqlite&logoColor=white)](./doc/tech-stack.md) [![React](https://img.shields.io/badge/React-controller-61DAFB?logo=react&logoColor=black)](./doc/tech-stack.md) [![Vite](https://img.shields.io/badge/Vite-web-646CFF?logo=vite&logoColor=white)](./doc/tech-stack.md) [![Obsidian](https://img.shields.io/badge/Obsidian-Adapter-7C3AED)](./doc/tech-stack.md) [![MCP](https://img.shields.io/badge/MCP-SDK-000000)](./doc/tech-stack.md)

> [!NOTE]
> **设计阶段选型**：MVP 为 TypeScript-first 本地服务；Display 优先 **Web/PWA**，Flutter / CRDT / Socket.IO **暂缓**。
> 完整评估、包结构与暂缓项见 [doc/tech-stack.md](./doc/tech-stack.md)。

## 技术栈

| 层 | 选型 | 说明 |
|---|---|---|
| **Monorepo** | pnpm workspace · `@sideloom/shared` | 领域类型、事件常量、Envelope 运行时 schema |
| **Core** | Node.js · TypeScript · **Fastify**（或 Express） | REST、Client 鉴权、Kanban CRUD、Delivery 状态机 |
| **实时** | 标准 **WebSocket** · **`ws`** | `kanban:update` / `kanban:ack`；MVP 不引入 Socket.IO |
| **存储** | **SQLite** · migrations · Repository | 本地嵌入式；`better-sqlite3` 等实现可替换 |
| **管理端** | **React** · **Vite** | `role = controller`；设备、看板、订阅、投递状态 |
| **Display MVP** | **Web / PWA** | 配对、WS、Markdown 渲染、ACK；Capacitor / Flutter **后置** |
| **Producer** | **Obsidian** API · TypeScript | Adapter → Core，不直连 Display |
| **Agent 接入** | [**MCP**](https://modelcontextprotocol.io/docs/sdk) TypeScript SDK | 仅封装 Core REST（`list_devices`、`push_kanban` 等） |
| **同步 / 冲突** | `version` · **Delivery** · **Snapshot** | CRDT **暂缓** |

```text
@sideloom/shared
       │
       ▼
  core ── Fastify + ws + SQLite
       │
       ├── REST/WS ──► display-web (Display MVP)
       │              web (controller)
       │
       └── Adapter ──► plugin (Obsidian) · mcp-server · cli
```

[→ 技术栈决策全文](./doc/tech-stack.md) · [→ 实现路线图](./doc/implementation-roadmap.md)

---

## 特性（目标）

| 能力 | 说明 |
|------|------|
| 本地 Core 服务 | 运行于用户主电脑，负责设备配对、看板引擎、投递状态机与 API 网关 |
| 统一接入模型 | Obsidian 插件、MCP Server、CLI、Web 管理端均作为 **Adapter**，调用同一套 REST / WebSocket |
| Display 与 Kanban 解耦 | 展示终端（Display）与内容对象（Kanban）多对多绑定，支持多屏、轮播与订阅路由 |
| 领域事件驱动 | 入口无关的事件命名（如 `kanban.updated`、`delivery.succeeded`），来源写入 Envelope `source.type` |
| MVP 闭环 | 配对 → WebSocket 连接 → 推送 → ACK → 送达确认 |

技术选型与分阶段交付见 [`doc/tech-stack.md`](./doc/tech-stack.md)、[`doc/implementation-roadmap.md`](./doc/implementation-roadmap.md)。

---

## 架构概览

```text
                    ┌─────────────────────────────────────┐
                    │         Sideloom Core（本地）          │
                    │  REST · WebSocket · Delivery · SQLite │
                    └──────────────┬──────────────────────┘
           ┌───────────────────────┼───────────────────────┐
           │                       │                       │
    ┌──────▼──────┐         ┌──────▼──────┐         ┌──────▼──────┐
    │  Adapter    │         │  Adapter    │         │   Display   │
    │  Obsidian   │         │  MCP / CLI  │         │  Web / PWA  │
    │  (Producer) │         │             │         │  (展示端)   │
    └─────────────┘         └─────────────┘         └─────────────┘
```

更完整的产品叙述与序列图见 [Sideloom - 多端协同看板系统设计方案.md](./Sideloom%20-%20多端协同看板系统设计方案.md)。

---

## 仓库结构

```text
sideloom/
├── doc/                    # 领域设计、事件模型、协议与实现路线图
├── openspec/               # OpenSpec 变更提案（proposal / design / specs / tasks）
│   ├── project.md          # 项目 OpenSpec 总览
│   └── changes/            # 分阶段能力：契约、Core、Display、Adapter、持久化等
├── Sideloom - 多端协同看板系统设计方案.md   # 产品级方案（与 doc/ 互补）
├── README.md               # 本文件
└── README.en.md            # 英文说明
```

**设计文档入口**：[`doc/README.md`](./doc/README.md)

| 文档 | 内容 |
|------|------|
| [domain-model.md](./doc/domain-model.md) | Display、Kanban、Subscription、Delivery |
| [client-model.md](./doc/client-model.md) | 统一 Client 注册与 `role` |
| [event-model.md](./doc/event-model.md) / [events.md](./doc/events.md) | 领域事件与 Envelope |
| [protocol.md](./doc/protocol.md) | REST、WebSocket、MCP 适配 |
| [implementation-roadmap.md](./doc/implementation-roadmap.md) | 开发顺序与 MVP 验收门 |
| [tech-stack.md](./doc/tech-stack.md) | TypeScript-first、Web Display MVP 等技术决策 |

---

## 快速开始

### 环境要求（规划）

实现阶段预期使用：

- **Node.js** ≥ 20（Core、共享包、Web 管理端、Display Web）
- **pnpm**（Monorepo，`@sideloom/shared` 等包）
- 可选：**Obsidian**（插件 Adapter 开发与联调）

具体版本以首次提交的 `package.json` / `engines` 为准。

### 当前阶段：阅读与规范协作

```bash
git clone https://gitee.com/foenic/sideloom.git
cd sideloom
```

1. 从 [`doc/README.md`](./doc/README.md) 按索引阅读领域与协议文档。
2. 查看 [`openspec/project.md`](./openspec/project.md) 与各 `openspec/changes/*/proposal.md` 了解分阶段实现范围。
3. 若使用 OpenSpec 工作流，可参考 `.claude/skills/openspec-*` 与 `.claude/commands/opsx/` 下的命令说明（实验性）。

### 实现落地后（预告）

Monorepo 目标结构（摘自 [`doc/tech-stack.md`](./doc/tech-stack.md)）：

```text
packages/shared/    # 领域类型、事件常量、Envelope 运行时校验
core/               # Fastify/Express + WebSocket Hub + 领域层
display-web/        # Display MVP（Web/PWA）
web/                # 管理面板（controller）
plugin/             # Obsidian 插件
mcp-server/         # MCP Adapter
cli/                # CLI Adapter（可选）
```

届时将在此补充：`pnpm install`、`pnpm dev`、Core 启动端口、Display 配对方式等命令。

---

## 使用说明（设计期）

在代码尚未就绪前，可按以下方式「使用」本仓库：

1. **对齐领域语言**：实现前确认 Display ≠ Kanban、路由走 `DisplaySubscription` 而非 `Kanban.target_device`（见 [domain-model.md](./doc/domain-model.md)）。
2. **对照 MVP 验收**：阶段 2 用 `curl` + WebSocket 客户端跑通「配对 → 建连 → push → ack」；阶段 3 由 Display 发 `kanban:ack`（见 [implementation-roadmap.md](./doc/implementation-roadmap.md)）。
3. **跟踪 OpenSpec 变更**：例如 `define-shared-contracts`、`build-core-service-mvp`、`build-display-mvp` 等目录下的 `tasks.md` 可作为实现 checklist。

---

## 开发路线图（摘要）

| 阶段 | 目标 |
|------|------|
| 1 | 共享契约层（`@sideloom/shared`） |
| 2 | Core MVP：REST + WebSocket + Delivery 状态机 |
| 3 | Display MVP（Web/PWA 优先） |
| 4 | Adapter MVP（Obsidian / CLI、MCP） |
| 5 | SQLite 持久化与快照恢复 |
| 6 | 多看板订阅与 Web 管理面板 |

完整顺序与验证点见 [`doc/implementation-roadmap.md`](./doc/implementation-roadmap.md)。

---

## 参与贡献

欢迎通过 Issue、讨论与 Pull Request 参与**文档、规范与后续实现**。

1. **Fork** 本仓库并基于 `main`（或当前默认分支）创建功能分支，命名建议：`feat/...`、`docs/...`、`spec/...`。
2. **设计变更**优先更新 `doc/` 或 `openspec/changes/<change-id>/`，保持领域事件与 [protocol.md](./doc/protocol.md) 一致。
3. **提交信息**力求说明「为什么」而不仅是「改了什么」；中英文均可，团队内保持一致即可。
4. 发起 **Pull Request** 时简要说明：变更范围、是否影响既有 spec、如何验证（文档审阅 / 后续单测命令）。

### 贡献时注意

- 领域事件命名**不要**引入 `plugin:`、`mobile:` 等入口前缀；使用 `source.type` / `Client.kind` 区分来源。
- 新增 REST 或 WS 载荷时，同步更新 `doc/protocol.md` 与相关 OpenSpec `specs/`。
- 勿提交密钥、`.env` 或个人 `omc/`、`.specstory/` 等本地会话产物（若已跟踪，请在 PR 中说明）。

---

## 相关链接

| 资源 | 路径 |
|------|------|
| 设计文档索引 | [doc/README.md](./doc/README.md) |
| OpenSpec 项目说明 | [openspec/project.md](./openspec/project.md) |
| 产品方案（根文档） | [Sideloom - 多端协同看板系统设计方案.md](./Sideloom%20-%20多端协同看板系统设计方案.md) |

---

## 许可证

许可证文件尚未添加。贡献前请与仓库维护者确认授权方式；后续将在此补充 `LICENSE` 链接。
