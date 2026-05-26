# Sideloom 技术栈决策

## 1. 一句话决策

> **Sideloom MVP 是 TypeScript-first 本地服务：Core 先验证 REST / WebSocket / Delivery 链路，Display 先用 Web 客户端，Flutter、CRDT、云同步均后置。**

**保留主线**：`Node.js + TypeScript + SQLite + WebSocket + React/Vite + Obsidian API + MCP TypeScript SDK`

**暂缓或替换**：Flutter MVP、过早 CRDT、在 `Kanban` 上写 `target_device` 的旧路由模型

---

## 2. 评估背景

基于 `doc/` 全套设计文档、根目录 [主方案](../Sideloom%20-%20多端协同看板系统设计方案.md) 及 `openspec/` 路线草案。截至设计阶段，仓库尚无 `package.json` / `pubspec.yaml` / 业务源码，本文为**设计阶段技术评估**，可在首次脚手架落地时微调具体包名。

**架构轴心**（与 [implementation-roadmap.md](./implementation-roadmap.md) 一致）：共享契约 → Core REST/WS → 最小 Display → Adapter → 持久化 → 管理面板 / MCP。

---

## 3. 核心判断

| 维度 | 结论 |
|------|------|
| 能否支撑 MVP / 本地优先 v1 | **能**；需收敛复杂度顺序 |
| 主要风险 | 不在语言，而在 **Flutter、CRDT、旧 Kanban 路由** 过早进入 |
| 架构文档 | 已将 Core 为轴心、`Display`/`Kanban` 解耦、领域事件、Client 注册写清 |

当前栈可覆盖：本地 Core、REST、WS 推送、ACK、SQLite 持久化、Obsidian 接入、MCP/CLI/SDK 扩展。OpenSpec [build-display-mvp](../openspec/changes/build-display-mvp/design.md) 已倾向 **Web Display 先验证链路**，再视需要引入原生壳。

---

## 4. 推荐技术栈（保守升级版）

| 层 | 选型 | 说明 |
|----|------|------|
| Monorepo | `pnpm workspace` | 多包共享 `@sideloom/shared` |
| 共享契约 | `@sideloom/shared` | 领域类型、事件常量、Envelope **运行时 schema**（非仅 TS 类型） |
| Core 运行时 | **Node.js + TypeScript** | 与 Obsidian / MCP / 本地生态一致 |
| HTTP 框架 | **Fastify**（首选）或 Express | 契约先行时 Fastify 的 schema/序列化更贴合；Express 可接受、文档多 |
| 实时通道 | 标准 **WebSocket** + **`ws`** | MVP 不引入 Socket.IO |
| 存储 | **SQLite** + migrations + Repository | MVP 可用 `better-sqlite3`；嵌入式、零运维、本地优先 |
| Web 管理端 | **React + Vite** | `role = controller` |
| Display MVP | **Web / PWA Display 优先** | 验证配对、WS、渲染、ACK；后续 **Capacitor** 或 Flutter |
| Obsidian | Obsidian API + TypeScript | React 仅用于复杂设置 UI |
| MCP | 官方 [`@modelcontextprotocol/sdk`](https://modelcontextprotocol.io/docs/sdk) | 仅作 Core REST 的 Adapter |
| 冲突 / 同步 | **`version` + `Delivery` + `Snapshot`** | **CRDT 暂缓** |

### 4.1 包结构建议

```text
sideloom/
├── packages/
│   └── shared/          # @sideloom/shared
├── core/                # Fastify/Express + 领域层 + ws hub
├── web/                 # React + Vite 管理面板
├── display-web/         # Display MVP（可与 web 复用部分 UI）
├── plugin/              # Obsidian
├── mcp-server/          # MCP Adapter（可选独立包）
└── cli/                 # 最小 CLI Adapter（可选）
```

**依赖规则**

- Core **领域层**只依赖 `@sideloom/shared`，不依赖 Fastify/Express/`ws` 实现细节。
- Obsidian、CLI、MCP **只调 Core API**，不直连 Display。
- DB：**Repository 接口先行**，SQLite 实现可替换。

与 [define-shared-contracts](../openspec/changes/define-shared-contracts/design.md) OpenSpec 草案一致。

---

## 5. 分项说明

### 5.1 Node.js + TypeScript

- Obsidian 插件、Web 管理面板、MCP Server、CLI/SDK 可**共享类型与事件常量**。
- MCP 官方 Tier 1 TypeScript SDK，适合将 MCP 做成 Core 的 Adapter，而非独立业务系统。

### 5.2 REST + WebSocket

- 覆盖配对、推送、ACK、状态查询。
- [protocol.md](./protocol.md) 中 Envelope、`correlationId`、传输别名（`kanban:update` / `kanban:ack`）已为多入口扩展预留。

### 5.3 SQLite

- 嵌入式、无独立 DB 进程，符合「运行在用户主电脑」的 [serverless 定位](https://sqlite.org/serverless.html)。
- MVP 负载：单 Core、少量 Display/Adapter、文本/Markdown → **足够**。

### 5.4 WebSocket：`ws` vs Socket.IO

| | `ws` | Socket.IO |
|---|------|-----------|
| 协议 | 标准 WebSocket | 自有协议 + 可选 fallback |
| 适用 | MVP 推送/ACK、Display 常亮前台连接 | 需要房间、封装重连、长轮询 fallback 时 |
| MVP | **采用** | **暂不引入** |

参考：[ws on npm](https://www.npmjs.com/package/ws)

### 5.5 Fastify vs Express

| | Fastify | Express |
|---|---------|---------|
| 优势 | Schema validation/serialization、性能基准明确 | 简单、生态大、上手快 |
| 建议 | **未写代码时首选** | 可接受，与主方案附录 B 一致时少改文档 |

参考：[Fastify Benchmarks](https://fastify.dev/benchmarks/)、[Express](https://expressjs.com/)

### 5.6 Display：Web 优先，Flutter 后置

| 阶段 | Display |
|------|---------|
| MVP | Web/PWA：扫码/输入 token、`localStorage`、WS、Markdown 渲染、`kanban:ack` |
| v1+ 可选 | [Capacitor](https://capacitorjs.com/) 包装同一 Web Display，接入常亮等原生能力 |
| 长期 | Flutter：已确认要做完整原生 App、复杂动效、App Store 长期分发时再上 |

OpenSpec：[build-display-mvp/design.md](../openspec/changes/build-display-mvp/design.md)

### 5.7 可维护性：`@sideloom/shared`

仅靠 TypeScript 类型**无法**保护 REST/WS/MCP 边界。`shared` 须包含：

- 领域类型（`Display`、`Kanban`、`Delivery` 等）
- 事件常量与 Envelope **运行时校验**（如 Zod / TypeBox，与 Fastify schema 可对齐）
- 传输层事件 ↔ 领域事件映射表

---

## 6. 与领域模型的对齐（必须坚持）

1. **内部 ID**：`clientId` / `displayId`；REST `/api/devices/*` 仅作 MVP **兼容别名**（见 [client-model.md](./client-model.md)）。
2. **路由**：从 `Kanban.target_device` 迁到 **`DisplaySubscription`**，否则多屏、多房间、轮播会被旧字段卡住（见 [domain-model.md](./domain-model.md)）。
3. **事件**：领域层不用 `plugin:` / `mobile:` 前缀；来源在 Envelope `source.type`（见 [event-model.md](./event-model.md)）。

---

## 7. 不建议现在采用

| 技术 | 原因 |
|------|------|
| **Bun / Deno 作 Core 主运行时** | Obsidian/MCP/Node 本地生态与 SQLite/`ws` 兼容以 Node 为稳；Bun 对 Node API 仍表述为持续接近 100% → 本地工具风险不划算 |
| **Socket.IO（MVP）** | 非原生 WS，锁定双端生态；当前不需要房间/fallback |
| **Postgres / Redis / NATS** | 仅当目标变为多用户云、远程同步、海量事件、云端账号时再考虑 |
| **CRDT（MVP）** | 先用 `version + Delivery + Snapshot`；双向编辑冲突后续再议 |
| **Flutter（MVP）** | 阻塞链路验证；与 Web Display 路线重复投入 |

---

## 8. 与根方案差异（需知悉）

根方案 [附录 B](../Sideloom%20-%20多端协同看板系统设计方案.md) 仍写 **Flutter 手机端**、**CRDT + SQLite**、**Express**。以本文为准的收敛如下：

| 根方案 | 本文决策 |
|--------|----------|
| Flutter 手机 APP | Display MVP：**Web/PWA**；Flutter **后置** |
| CRDT 冲突解决 | MVP：**version + Delivery + Snapshot**；CRDT **暂缓** |
| Express | Fastify **首选**，Express 可接受 |
| `Kanban.target_device` | 迁到 **DisplaySubscription** |
| `Device` 表 | 收敛为 **Client（role=display）** + **Display** 视图 |

主方案可作为产品叙述保留；实现与 OpenSpec 以 `doc/` + 本文为准。

---

## 9. 扩展性何时升级栈

| 触发条件 | 可能演进 |
|----------|----------|
| 多用户云服务 | Postgres、账号体系 |
| 跨地域实时 | Redis / NATS 作事件分发 |
| 复杂离线合并 | CRDT 或明确冲突 UI + 操作日志 |
| 应用商店级原生 Display | Flutter 或 Capacitor 深度原生 |

---

## 10. 相关文档

| 文档 | 关联 |
|------|------|
| [implementation-roadmap.md](./implementation-roadmap.md) | 分阶段交付与验收门 |
| [protocol.md](./protocol.md) | REST/WS/MCP |
| [domain-model.md](./domain-model.md) | 实体与 Subscription |
| [client-model.md](./client-model.md) | Client / role |
| [openspec/project.md](../openspec/project.md) | OpenSpec 总览 |
