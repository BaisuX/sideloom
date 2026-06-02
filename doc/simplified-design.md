# Sideloom 简化设计

> 替代原有的 domain-model.md、client-model.md、event-model.md、events.md、protocol.md。
> 原则：单用户、本地中转、插件是唯一数据源。

## 1. 核心模型

### 1.1 参与者

只有两种角色：

```
Producer（插件）  ──WebSocket──>  Core（中转）  ──WebSocket──>  Display（手机）
                                       │
                                  JSON 文件存设备信息
```

| 角色 | 是什么 | 数据来源 |
|------|--------|----------|
| Producer | Obsidian 插件，读写 vault 中的 `.md` 文件 | 插件本地 |
| Core | WebSocket 消息中转，不存业务数据 | 仅存 `clients.json`（设备 token） |
| Display | React 19 + Vite SPA，接收并展示待办 | localStorage 存 token + 主题偏好 |

### 1.2 数据所有权

```
待办清单数据 → 唯一归属 Obsidian vault 中的 sideloom-tasks*.md
Core 不存副本，只转发。
手机不存副本，展示即丢弃。
```

## 2. 协议

### 2.1 WebSocket 消息格式

```ts
interface WSMessage {
  type: string;    // 见下表
  payload: any;
}
```

不需要 `id`、`version`、`correlationId`、`occurredAt`、`source`、`actor`、`target`、`auth` 等字段。

### 2.2 消息类型（全部 10 个）

| type | 方向 | 说明 |
|------|------|------|
| `kanban:sync` | Producer → Core | 插件同步待办内容（Markdown 文本） |
| `kanban:update` | Core → Display | 推送待办内容到手机 |
| `kanban:ack` | Display → Core | 手机确认收到 |
| `kanban:task-update` | Display → Core → Producer | 手机勾选/取消/修改单条任务后回传，Plugin 写回 `.md` |
| `note:sync` | Producer → Core | 插件同步非待办笔记内容（Markdown 文本） |
| `note:update` | Core → Display | 推送笔记内容到手机（待办以外） |
| `theme:update` | Producer → Core → Display | Obsidian 主题变化（含 CSS 变量） |
| `device:online` | Core → Producer | 设备上线 |
| `device:offline` | Core → Producer | 设备离线 |
| `sync:status` | Core → Producer | 同步结果（delivered/failed） |

> Display 对 `kanban:sync` 和 `kanban:update`、`note:sync` 和 `note:update` 一视同仁处理（`DashboardPage.tsx:206, 225`），因为 Core 总是在转发前/收单时变换 type；Plugin 只发 `sync`，Display 只发 `update/ack/task-update`。

### 2.3 REST（6 个接口）

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/clients/pair` | 手机配对，获取 token + wsUrl |
| GET | `/api/clients` | 已配对设备列表 + 在线状态 |
| DELETE | `/api/clients/:id` | 吊销指定设备（从 `clients.json` 移除） |
| POST | `/api/clients/cleanup` | 清理离线设备，body `{ olderThanDays?: number \| null }`，`null` = 全部离线 |
| GET | `/api/pairing-code` | 获取当前配对码 |
| POST | `/api/pairing-code/regenerate` | 手动刷新配对码（运行中也可触发） |

> 配对码默认每 30 分钟自动刷新（`core/src/index.ts:212`），REST 刷新只是手动入口。配对接口自带 IP 限流（5 次/分钟，`core/src/index.ts:43-60`）。所有接口返回 `Access-Control-Allow-Origin: *`，CORS 预检直接 204。

### 2.4 完整交互流

```
1. 手机配对
   用户打开 Display App → 看到配对码 "482917" → 输入 → 调用 POST /api/clients/pair
   → 获得 token，建立 WebSocket

2. Core 通知插件
   → WS device:online { clientId: "cl_xxx", name: "客厅手机" }

3. 用户修改待办
   插件保存 sideloom-tasks.md → 通过 WS 发送
   → WS kanban:sync {
        name: "待办清单",
        content: "- [ ] 任务1 | priority:high | due:2026-05-31\n..."
      }

4. Core 转发到手机
   → WS kanban:update { name: "待办清单", content: "..." }

5. 手机确认
   → WS kanban:ack {}

6. Core 反馈插件
   → WS sync:status { status: "delivered" }
```

### 2.5 断线处理

手机断线 → Core 标记离线 → 通知插件 `device:offline` → 插件 UI 显示设备离线状态。

手机重连 → Core 通知插件 `device:online` → **插件主动重新推送一次当前内容**。

不需要快照表、不需要 Delivery 状态机。

## 3. 存储

### clients.json

```json
{
  "clients": [
    { "id": "cl_abc", "name": "客厅手机", "role": "display", "token": "sk_xxx", "pairedAt": "..." },
    { "id": "cl_def", "name": "Obsidian", "role": "producer", "token": "sk_yyy", "pairedAt": "..." }
  ],
  "pairingToken": "482917"
}
```

唯一持久化文件。不需要数据库。

## 4. 配对流程

1. Core 启动时自动生成 6 位数字配对码（或配置固定值）
2. 手机端显示配对码输入框
3. 用户输入配对码 → `POST /api/clients/pair`
4. Core 验证 → 创建 client 记录 → 返回 token + wsUrl
5. 手机用 token 建立 WebSocket

不需要 mDNS、不需要扫码（MVP 阶段手动输入更简单可靠）。

## 5. 安全

- 局域网明文传输（家庭网络环境下足够）
- 配对码防止陌生设备接入
- 每个设备独立 token，可从 clients.json 中删除来吊销

## 6. 插件改造点

现有插件需新增：

1. **设置页**：Core 地址配置（默认 `ws://localhost:30001/ws`）
2. **WebSocket 连接**：插件启动时连接 Core，断线自动重连
3. **推送触发**：`saveTasksToFile()` 后自动调用 `ws.send(kanban:sync)`
4. **状态显示**：仪表盘显示设备在线/离线状态

不需要改动现有数据模型，不需要新增看板概念。

## 7. 不做的事情（明确边界）

| 不做 | 原因 |
|------|------|
| 数据库 | 数据源在 `.md`，不需要双写 |
| 看板 CRUD API | 插件直接操作文件，不需要 Core 管理 |
| 投递记录 / 状态机 | 送达即 ACK，不送达即超时 |
| 断连快照 | 重连后插件重新推送 |
| 多对多订阅 | 当前一对一 |
| Web 管理后台 | 手机直接输入配对码 |
| MCP/SDK/CLI | 无此需求 |
| mDNS 自动发现 | 手动输入更可靠 |
| capabilities 协商 | 手机端本地决定渲染能力 |
