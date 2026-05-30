# Sideloom Core 后端架构设计

## 1. 定位

Core 是一个**轻量 WebSocket 消息中转服务**，跑在用户电脑上。它不做数据持久化（数据源头是 Obsidian vault 里的 `.md` 文件），只负责三件事：

1. 设备配对 —— 手机扫码配对，签发 token
2. WebSocket 路由 —— 插件发的消息转发给手机，手机 ACK 转发回插件
3. 在线状态 —— 内存中跟踪设备连接状态

```
插件(读/写 .md) ──WS──> Core(纯转发) ──WS──> 手机(展示)
                              │
                       手机 ACK 回传
```

## 2. 技术选型

| 层 | 技术 | 理由 |
|----|------|------|
| 运行时 | Node.js 20+ / TypeScript | 与插件同语言 |
| HTTP | Node.js 原生 `http` 模块 | 只有 3 个 REST 接口，不需要 Fastify |
| WebSocket | `ws` 库 | 轻量，行业标准 |
| 存储 | JSON 文件 (`~/.sideloom/clients.json`) | 只存设备 token 和名称，单文件足够 |
| 日志 | `console.log` | 本地服务，不需要 pino |

## 3. 目录结构

```
core/
├── package.json
├── tsconfig.json
├── src/
│   ├── index.ts              # 入口：启动 HTTP + WS
│   ├── config.ts             # 配置：端口、配对码、数据目录
│   ├── store.ts              # JSON 文件读写（clients.json）
│   ├── ws-hub.ts             # WebSocket 连接管理 + 消息路由
│   ├── pairing.ts            # 配对码生成、验证
│   └── types.ts              # 类型定义
└── data/                     # 运行时数据（gitignore）
    └── clients.json
```

## 4. 数据模型

### clients.json（唯一持久化文件）

```json
{
  "clients": [
    {
      "id": "cl_abc123",
      "name": "客厅手机",
      "role": "display",
      "token": "sk_xxx",
      "pairedAt": "2026-05-29T10:00:00.000Z"
    },
    {
      "id": "cl_def456",
      "name": "Obsidian",
      "role": "producer",
      "token": "sk_yyy",
      "pairedAt": "2026-05-29T10:01:00.000Z"
    }
  ],
  "pairingToken": "482917"
}
```

### 内存状态

```ts
// ws-hub.ts 中维护
const connections = new Map<string, WebSocket>();  // clientId → WS 连接
const onlineStatus = new Map<string, boolean>();    // clientId → 是否在线
```

不需要看板表、投递记录表、快照表、订阅表。

## 5. REST API

Base URL: `http://localhost:30001/api`

### 5.1 配对

**POST /api/clients/pair**

```json
// Request
{ "pairingToken": "482917", "name": "客厅手机", "role": "display" }

// Response 201
{
  "clientId": "cl_xxx",
  "token": "sk_xxx",
  "wsUrl": "ws://192.168.1.10:30001/ws"
}
```

### 5.2 设备列表

**GET /api/clients**

```json
// Response
{
  "clients": [
    { "id": "cl_xxx", "name": "客厅手机", "role": "display", "online": true },
    { "id": "cl_yyy", "name": "Obsidian", "role": "producer", "online": true }
  ]
}
```

### 5.3 配对码查询

**GET /api/pairing-code**

```json
// Response
{ "code": "482917" }
```

手机端打开配对页面时显示此码，用户在手机上输入后调用配对接口。

## 6. WebSocket 协议

### 6.1 连接

```
ws://localhost:30001/ws?token=sk_xxx
```

连接后 Core 验证 token，记录在线状态，广播设备上线通知。

### 6.2 消息格式

```ts
interface WSMessage {
  type: string;    // 消息类型
  payload: any;    // 业务数据
}
```

### 6.3 核心消息

| type | 方向 | 说明 |
|------|------|------|
| `kanban:sync` | Producer → Core | 同步看板内容 |
| `kanban:update` | Core → Display | 推送看板到手机 |
| `kanban:ack` | Display → Core | 手机确认收到 |
| `theme:update` | Producer → Core → Display | Obsidian 主题同步（代理转发） |
| `device:online` | Core → Producer | 设备上线通知 |
| `device:offline` | Core → Producer | 设备离线通知 |
| `sync:status` | Core → Producer | 同步结果反馈 |

### 6.4 完整交互流

```
1. 插件连接 Core
   → WS: 无特殊消息，token 验证通过即可

2. Core → 插件: device:online
   { "type": "device:online", "payload": { "clientId": "cl_xxx", "name": "客厅手机" } }

3. 用户修改待办 → 插件保存 .md → 插件推送到 Core
   → WS: { "type": "kanban:sync", "payload": {
       "name": "待办清单",
       "content": "- [ ] 任务1 | priority:high | due:2026-05-31\n- [x] 任务2 | priority:medium",
       "targetDisplayId": "cl_xxx"  // 可选，不指定则推给所有在线 display
     }}

4. Core 转发给手机
   → WS: { "type": "kanban:update", "payload": {
       "name": "待办清单",
       "content": "- [ ] 任务1 | priority:high | due:2026-05-31\n- [x] 任务2 | priority:medium"
     }}

5. 手机确认收到
   → WS: { "type": "kanban:ack", "payload": {} }

6. Core 反馈插件
   → WS: { "type": "sync:status", "payload": { "status": "delivered", "displayId": "cl_xxx" }}
```

## 7. 核心代码逻辑

### ws-hub.ts（伪代码）

```ts
const clients = new Map<string, WebSocket>();    // clientId → WS
const producers = new Map<string, WebSocket>();  // clientId → WS (role=producer)
const displays = new Map<string, WebSocket>();   // clientId → WS (role=display)

wss.on("connection", (ws, req) => {
  const client = verifyToken(req.url); // 从 clients.json 查
  clients.set(client.id, ws);
  
  if (client.role === "producer") producers.set(client.id, ws);
  if (client.role === "display") displays.set(client.id, ws);

  // 广播上线
  broadcastToProducers({ type: "device:online", payload: { clientId: client.id, name: client.name } });

  ws.on("message", (data) => {
    const msg = JSON.parse(data);

    switch (msg.type) {
      case "kanban:sync":
        // 转发给目标 display（或所有 display）
        const targetId = msg.payload.targetDisplayId;
        if (targetId) {
          sendTo(targetId, { type: "kanban:update", payload: msg.payload });
        } else {
          broadcastToDisplays({ type: "kanban:update", payload: msg.payload });
        }
        break;

      case "kanban:ack":
        // 转发 ACK 给所有 producer
        broadcastToProducers({ type: "sync:status", payload: { status: "delivered" } });
        break;

      case "theme:update":
        // 转发主题消息给所有 display
        broadcastToDisplays({ type: "theme:update", payload: msg.payload });
        break;
    }
  });

  ws.on("close", () => {
    // 广播离线
    broadcastToProducers({ type: "device:offline", payload: { clientId: client.id } });
  });
});
```

## 8. 插件侧改造

插件现有 `view.ts` 中每次保存 `.md` 文件后，额外通过 WS 发送 `kanban:sync`：

```ts
// 在 saveTasksToFile() 末尾添加
private async pushToCore() {
  if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
  const content = this.tasks.map(t => this.taskToMarkdown(t)).join("\n");
  this.ws.send(JSON.stringify({
    type: "kanban:sync",
    payload: {
      name: this.fileName(this.currentFile),
      content,
    }
  }));
}
```

插件设置中新增 Core 地址配置项（默认 `ws://localhost:30001/ws`），启动时自动连接。

## 9. 配置

```json
// ~/.sideloom/config.json
{
  "port": 30001,
  "host": "0.0.0.0",
  "dataDir": "~/.sideloom"
}
```

Core 首次启动时自动生成配对码和目录结构。

## 10. 启动

```bash
cd core && npm run dev
# Sideloom Core v1.0.0
# HTTP: http://0.0.0.0:30001
# WS:   ws://0.0.0.0:30001/ws
# 配对码: 482917
```
