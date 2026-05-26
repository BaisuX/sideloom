---
change-id: build-display-mvp
---

# Tasks: build-display-mvp

## Ordered Tasks

### T1: 初始化 display 包结构
- 创建 `display/` 目录及 `package.json`、`tsconfig.json`
- 安装依赖：markdown-it, ws (browser polyfill)
- 创建最小 HTML 页面 + TypeScript 入口
- **验证**: 浏览器打开页面，显示空白待配对状态

### T2: 实现配对逻辑
- 输入框填写 Core 地址 + pairingToken + 上报 capabilities
- `POST /api/devices/pair` 获取 bearer token
- token 存入 localStorage
- 显示已配对状态
- **验证**: 输入正确 pairingToken 后配对成功，刷新页面保留 token

### T3: 实现 WebSocket 连接管理
- 用 token 连接 `ws://<host>:<port>/ws?token=<bearer>`
- 连接成功后显示在线状态
- 监听 `kanban:update` 事件
- 发送 `kanban:ack` 事件
- 30s 心跳检测
- **验证**: 配对后自动建连，Console 显示在线状态

### T4: 实现 Markdown 渲染
- 收到 `kanban:update` 的 payload 后用 markdown-it 渲染
- 渲染完成后自动发送 `kanban:ack`（含 kanbanId, pushRecordId, receivedAt）
- 显示渲染时间戳
- **验证**: push 内容后在 Display 页面看到渲染结果

### T5: 实现重连与快照恢复
- 前台恢复连接（visibilitychange 事件）
- 指数退避重连：1s → 2s → 4s → 8s → 最大 30s
- 重连后消费 `snapshot:restore` 或最新 `kanban:update`
- 离线时显示最后渲染内容 + 离线标识
- **验证**: 断网后恢复连接，页面自动恢复最新内容

### T6: 端到端手动测试
- 启动 Core，打开 Display 页面，配对→建连→推送→渲染→ACK
- 断开网络后重连
- 多次推送验证内容更新
- **验证**: 完整链路无异常

## Parallelization

- T2-T5 严格顺序执行
- T6 依赖 T1-T5
