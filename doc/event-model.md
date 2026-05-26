# Sideloom 事件模型

## 1. 概述

Sideloom 将交互划分为三层职责，但**领域事件**必须独立于接入层命名：

| 层 | 职责 | 接入形态（示例） |
|----|------|------------------|
| 内容/意图层 | 内容生产、推送意图、配置变更 | Obsidian 插件、MCP、Web、CLI、后端 SDK |
| 服务层 | 设备、看板、同步状态编排 | Sideloom Core |
| 展示层 | 展示、确认、轻交互反馈 | 手机/平板 Display App |

**结论**：现有「插件 / 手机」前缀事件足以支撑 **Obsidian → Core → 手机** 的 MVP，但不足以作为 MCP / SDK / 网站 / 后端 / CLI 的长期统一接入层。须提升为 **Sideloom Core 领域事件**，插件仅为 `source.type = obsidian` 的 Adapter。

---

## 2. 统一领域事件（推荐）

### 2.1 事件分组

| 分组 | 事件 | 说明 |
|------|------|------|
| **source.*** / **client.*** | `source.registered` / `client.registered` | 接入方注册（推荐统一为 Client，见 [client-model.md](./client-model.md)） |
| | `source.authenticated` / `client.authenticated` | 鉴权成功 |
| | `source.permission.denied` / `producer.permission.denied` | 权限不足（如不能推送到某 display） |
| **content.*** | `content.submitted` | 外部提交内容（不关心来源） |
| | `content.normalized` | Markdown / JSON / 图片 / 任务清单统一转换 |
| **kanban.*** | `kanban.created` | 创建看板 |
| | `kanban.updated` | 更新看板 |
| | `kanban.deleted` | 删除看板 |
| | `kanban.push.requested` | 请求推送 |
| | `kanban.push.accepted` | 服务接受推送请求 |
| | `kanban.push.rejected` | 参数、权限、设备状态不满足 |
| **delivery.*** | `delivery.started` | 开始向设备投递 |
| | `delivery.succeeded` | 手机 ACK 后确认送达 |
| | `delivery.failed` | 投递失败 |
| | `delivery.retry.scheduled` | 安排重试 |
| **device.*** | `device.connected` | 设备连接（WebSocket 建连） |
| | `device.disconnected` | 设备断开 |
| | `device.paired` | 设备配对成功 |
| | `device.revoked` | 设备 token 被吊销 |
| **snapshot.*** | `snapshot.saved` | 保存断连快照 |
| | `snapshot.restored` | 重连恢复 |
| **resource.*** | `resource.changed` | 供 MCP resource subscription / SDK watch |
| **operation.*** | `operation.progressed` | 长任务进度（批量推送、AI 摘要） |
| | `operation.cancelled` | 外部取消任务 |

### 2.2 MVP 第一批核心事件

以下事件足以支撑第一批 MVP 与 MCP 最小工具集：

```text
device.paired
device.connected
device.disconnected
kanban.created
kanban.updated
kanban.push.requested
kanban.push.accepted        # 可选，与 requested 合并处理亦可
delivery.started
delivery.succeeded
delivery.failed
snapshot.saved
snapshot.restored
resource.changed            # MCP/SDK 订阅时使用
```

### 2.3 传输层别名（MVP 兼容）

主方案附录 C 中的 WebSocket 名可在 MVP 保留，由 Core 映射到领域事件：

| 传输层（WebSocket） | 领域事件 |
|---------------------|----------|
| `kanban:update` | `kanban.updated` + `delivery.started` |
| `kanban:ack` | `delivery.succeeded` |
| `device:online` | `device.connected` |
| `device:offline` | `device.disconnected` |
| `push:delivered`（插件侧） | `delivery.succeeded` |
| `push:failed` | `delivery.failed` |

---

## 3. 分层事件对照（历史 / Adapter 映射）

以下为各 Adapter 在实现时可触发的**逻辑事件**；写入总线或日志时须转换为第 2 节领域名，并填充 `source`。

### 3.1 内容/意图层（原「插件层」）

| 逻辑场景 | 建议领域事件 | 原草案名 | 方向 |
|----------|--------------|----------|------|
| 一键推送当前片段 | `content.submitted` → `kanban.push.requested` | `plugin:push-content` | Adapter → Core |
| 自动同步（daily notes、任务、番茄钟） | `source.sync.triggered` → `kanban.updated` | `plugin:auto-push` | Adapter → Core |
| 内容更新后同步看板 | `kanban.updated` | `plugin:update-kanban` | Adapter → Core |
| 从笔记/任务/日程创建看板 | `kanban.created` | `plugin:create-kanban` | Adapter → Core |
| 选择目标设备 | `kanban.updated`（`target_device`） | `plugin:select-target-device` | Adapter → Core |
| 同步状态回显 | `delivery.succeeded` / `delivery.failed` | `plugin:sync-status-received` | Core → Adapter |
| 设备上线/离线通知 | `device.connected` / `device.disconnected` | `device:online` / `device:offline` | Core → Adapter |
| 断连本地缓存 | （Adapter 本地，不入 Core 总线） | `plugin:cache-push` | 本地 |
| 恢复后补推 | `content.submitted` + `delivery.retry.scheduled` | `plugin:retry-push` | Adapter → Core |
| AI 摘要 | `operation.progressed` → `content.normalized` | `plugin:ai-summarize-request` | 后续 |

**MCP / SDK / Web / CLI** 推送内容与 Obsidian 相同，均产生 `content.submitted`，仅 `source.type` 不同。

### 3.2 服务层

| 逻辑场景 | 建议领域事件 | 原草案名 |
|----------|--------------|----------|
| mDNS 广播 | （基础设施，可选 `service.mdns.broadcast` 内部指标） | `service:mdns-broadcast` |
| 发现局域网设备 | 内部状态 | `service:device-discovered` |
| 扫码配对请求 | `device.paired`（前置请求无独立领域事件） | `device:pair-request` |
| 配对成功 | `device.paired` | `device:paired` |
| 鉴权失败 | `source.permission.denied` | `device:auth-failed` |
| WebSocket 建连 | `device.connected` | `device:connected` |
| WebSocket 断开 | `device.disconnected` | `device:disconnected` |
| 创建/更新/删除看板 | `kanban.created` / `updated` / `deleted` | `kanban:created` 等 |
| 推送请求 | `kanban.push.requested` | `kanban:push-requested` |
| 向手机下发内容 | `delivery.started` + WS `kanban:update` | `kanban:update` |
| 手机 ACK | `delivery.succeeded` | `kanban:ack` / `push:delivered` |
| 推送失败 | `delivery.failed` | `push:failed` |
| 保存快照 | `snapshot.saved` | `snapshot:saved` |
| 重连恢复 | `snapshot.restored` | `snapshot:restore` |
| 版本冲突 | `sync.conflict.detected`（后续） | `sync:conflict-detected` |
| 冲突解决 | `sync.conflict.resolved`（后续） | `sync:conflict-resolved` |
| 轮播 tick | `kanban.display.rotation`（后续） | `kanban:rotation-tick` |
| 显示模式切换 | `kanban.display.mode.changed` | `display-mode:changed` |

### 3.3 展示层（原「移动端」）

| 逻辑场景 | 建议领域事件 | 原草案名 |
|----------|--------------|----------|
| 发现服务 | Adapter 本地 | `mobile:discover-service` |
| 扫码配对 | → `device.paired` | `mobile:scan-qr` / `mobile:pair` |
| WS 连接/重连/断开 | `device.connected` / `disconnected` | `mobile:ws-*` |
| 收到看板更新 | `delivery.started`（消费侧） | `kanban:update` |
| 确认送达 | `delivery.succeeded` | `kanban:ack` |
| 本地渲染 | Adapter 本地 | `mobile:render-kanban` |
| 轮播/手势/摇一摇/亮度/常亮/烧屏偏移 | Adapter 本地或 `kanban.action.*`（后续） | `mobile:*` |
| 离线待机 | Adapter 本地 | `mobile:offline-standby` |
| 恢复快照 | `snapshot.restored` | `mobile:restore-latest` |
| 双击收藏 | `kanban.action.favorited`（后续） | `mobile:double-tap-favorite` |

---

## 4. MVP 事件闭环

```mermaid
sequenceDiagram
    participant Adapter as 接入方 (Obsidian/MCP/…)
    participant Core as Sideloom Core
    participant Display as 手机看板

    Display->>Core: POST /api/devices/pair
    Core-->>Display: device.paired
    Display->>Core: WebSocket 连接
    Note over Core: device.connected
    Adapter->>Core: content.submitted / kanban.push.requested
    Core->>Core: snapshot.saved
    Core->>Display: kanban:update (传输层)
    Display-->>Core: kanban:ack
    Note over Core: delivery.succeeded
    Core-->>Adapter: delivery.succeeded (或 push 状态查询)
```

---

## 5. 反模式（禁止）

每增加一种接入方就复制一套事件名：

```text
# 错误
plugin:push-content
mcp:push-content
cli:push-content
web:push-content
sdk:push-content
```

应统一为：

```text
content.submitted
kanban.push.requested
delivery.succeeded
```

来源仅通过 Envelope 表达，见 [protocol.md](./protocol.md)。

---

## 6. MCP 工具与事件对应

| MCP Tool | Core 命令 | 主要领域事件 |
|----------|-----------|--------------|
| `list_devices` | 查询设备 | — 或 `device.list.requested` |
| `list_kanbans` | 查询看板 | — 或 `kanban.list.requested` |
| `create_kanban` | 创建看板 | `kanban.created` |
| `update_kanban` | 更新看板 | `kanban.updated` |
| `push_kanban` | 推送看板 | `kanban.push.requested` |
| `push_content` | 临时内容推送 | `content.submitted` → `kanban.push.requested` |
| `get_delivery_status` | 查询投递 | — |
| `cancel_operation` | 取消长任务 | `operation.cancelled` |

MCP **Resources**（第一批）：

```text
sideloom://devices
sideloom://devices/{deviceId}
sideloom://kanbans
sideloom://kanbans/{kanbanId}
sideloom://push-records/{pushRecordId}
sideloom://snapshots/{kanbanId}/latest
```

看板或投递状态变化时，向 MCP Client 发送 `notifications/resources/updated`（与 [MCP Specification](https://modelcontextprotocol.io/specification/2025-11-25) 资源订阅模型一致）。

---

## 7. 扩展路线

| 阶段 | 事件 |
|------|------|
| MVP | 第 2.2 节核心列表 + 传输层别名 |
| v1.1 | `kanban.action.favorited`、手势、显示模式 |
| v1.2 | `sync.conflict.*`、`operation.progressed`（AI 摘要） |
| 生态 | `source.registered`、细粒度 `source.permission.*` |
