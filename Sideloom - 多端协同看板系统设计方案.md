# Sideloom - 多端协同看板系统设计方案

## 一、系统概述

将闲置手机转化为智能辅助显示器，与Obsidian深度集成，构建「电脑编辑→手机展示」的无缝工作流。系统采用中心化架构，以本地后台服务为核心，实现三端（电脑后台、Obsidian插件、手机客户端）实时协同。

![系统架构图](Sideloom_Architecture.png)
*注：实际开发中需补充架构示意图*

## 二、核心组件设计

### 1. 中央后台服务 (Sideloom Core)

**定位**：系统神经中枢，运行于用户主电脑

**核心功能**：

| 模块 | 功能描述 | 技术实现 |
|------|----------|----------|
| 设备管理 | • 自动发现局域网内设备<br>• 手机扫码快速配对<br>• 多设备连接状态监控 | mDNS + WebSocket |
| 看板引擎 | • 管理多类型看板模板<br>• 动态内容渲染<br>• 定时刷新控制 | Node.js + React（网页管理面板） |
| 同步中心 | • 清单/文档双向同步<br>• 版本历史管理<br>• 冲突检测与解决 | CRDT算法 + SQLite |
| API网关 | • 统一RESTful接口<br>• 权限认证管理<br>• 流量监控 | Express.js |

**MVP核心流程**：

```mermaid
sequenceDiagram
    participant Obsidian插件
    participant 后台服务
    participant 手机APP

    Obsidian插件->>后台服务: 推送内容(POST /push)
    后台服务->>手机APP: WebSocket推送更新
    手机APP-->>后台服务: 确认接收(ACK)
    后台服务-->>Obsidian插件: 同步状态
```


### 2. Obsidian插件 (Sideloom Connector)

**定位**：内容生产入口，Obsidian生态扩展

**关键特性**：
- **智能推送**：
  - 当前笔记片段一键推送
  - 任务清单自动同步（Todoist/Reminders集成）
  - 番茄钟状态实时映射（防打断模式优化）
  
- **看板配置**：

   ```yaml
   # 示例配置文件
   sideloom:
     target_device: "LivingRoom_Display"
     auto_push:
       daily_notes: true
       task_list: priority_high
     display_mode:
       time: always
       content: focus_mode
   ```


- **特色功能**：
  - AI内容提炼（长文→关键点摘要）
  - 上下文感知推送（根据当前工作场景）
  - 断连缓存机制（网络恢复后自动补推）

### 3. 手机客户端 (Sideloom Display)

**定位**：专注显示终端，极简交互设计

**核心功能**：

| 功能类别 | 实现细节 | 用户价值 |
|----------|----------|----------|
| **基础显示** | • 永久常亮模式<br>• 自适应亮度调节<br>• 双屏显示（时间+内容） | 替代现有时间显示 |
| **内容呈现** | • Markdown渲染引擎<br>• 动态卡片布局<br>• 多看板轮播 | 信息高效获取 |
| **交互设计** | • 摇动清屏<br>• 双击收藏<br>• 手势翻页 | 最小化干扰操作 |
| **连接管理** | • 自动局域网发现<br>• 二维码快速绑定<br>• 离线待机模式 | 无缝接入体验 |

**典型使用场景**：

[早晨]       7:00  自动显示当日日程
[工作时段]   10:30 接收Obsidian推送的重点笔记
[会议间隙]   14:15 显示临时脑暴的思维导图
[晚间]       20:00 轮播明日待办事项


## 三、技术实现路线

### 1. 开发栈选择
| 组件 | 技术栈 | 选型理由 |
|------|--------|----------|
| 后台服务 | Node.js + TypeScript | 跨平台/高性能/生态完善 |
| Obsidian插件 | Obsidian API + React | 深度集成/热重载开发 |
| 手机APP | Flutter | 单代码库/跨Android/iOS |

### 2. MVP开发里程碑
| 阶段 | 关键交付物 | 预期周期 |
|------|------------|----------|
| Phase 1 | • 后台基础服务<br>• 设备发现协议<br>• 文本推送通道 | 2周 |
| Phase 2 | • Obsidian插件框架<br>• 基础推送功能<br>• 手机端显示引擎 | 3周 |
| Phase 3 | • 多看板管理系统<br>• 内容持久化<br>• 离线模式 | 4周 |

### 3. 关键难点解决方案
- **设备发现优化**：

   ```javascript
   // 伪代码：混合发现策略
   function discoverDevices() {
     startMDNSDiscovery(); // 主动广播
     scanCommonPorts([3000, 8080]); // 端口扫描
     showQRCodeForManualPairing(); // 降级方案
   }
   ```


- **断连处理**：
  > 采用双缓冲机制：后台保存最后3次推送快照，设备重连后智能恢复最新状态，避免信息丢失

## 四、差异化优势

1. **场景化设计**：
   - 区别于传统通知中心，专注「非干扰式信息展示」
   - 根据时间/场景自动切换显示内容（工作模式vs生活模式）

2. **硬件再利用**：
   - 无需新购设备，激活闲置手机价值
   - 低功耗运行（实测旧机型待机7天+）

3. **工作流融合**：

   ```diff
   - 传统方案：电脑操作 → 手机查看 → 信息割裂
   + 本方案：  电脑创作 ←→ 手机显示  双向增强
   ```


## 五、后续演进方向

1. **短期迭代**：
   - 支持图片/PDF预览
   - 添加语音控制（"Hey Loom, next page"）
   
2. **中期规划**：
   - 多房间部署（书房/客厅不同看板）
   - 与智能家居联动（根据看板内容调节环境光）

3. **长期愿景**：
   - 构建个人数字孪生系统
   - 基于使用习惯的AI预测显示
   - 开放开发者生态（自定义看板模板市场）

> **MVP启动建议**：优先实现「文本推送+自动发现」核心链路，用最简功能验证工作流价值，避免过早陷入复杂功能开发。

## 附录：详细设计补充

### A. 核心数据模型

**Kanban（看板）** — 统一结构，差异通过 content 字段承载：

| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID | 唯一标识 |
| name | string | 显示名称（如"今日待办"） |
| type | enum | schedule \| task \| note \| custom |
| content | text | Markdown/JSON，承载具体内容 |
| config | json | 显示配置（刷新间隔、布局等） |
| target_device | string? | 目标设备ID，空则推送所有设备 |
| status | enum | active \| paused \| archived |
| created_at | timestamp | 创建时间 |
| updated_at | timestamp | 更新时间 |

**Device（设备）**：

| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID | 唯一标识 |
| name | string | 设备别名（如"客厅显示器"） |
| type | enum | phone \| tablet |
| token | string | 配对凭证，后续请求鉴权 |
| ip | string | 局域网 IP |
| status | enum | online \| offline |
| last_seen | timestamp | 最后在线时间 |
| paired_at | timestamp | 配对时间 |

**PushRecord（推送记录）**：

| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID | 唯一标识 |
| kanban_id | UUID → Kanban | 关联看板 |
| content_snapshot | text | 推送时的内容快照 |
| version | int | 版本号 |
| status | enum | pending \| delivered \| failed |
| pushed_at | timestamp | 推送时间 |
| delivered_at | timestamp | 送达时间 |

**SyncSnapshot（断连快照）** — 实现"双缓冲机制"：

| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID | 唯一标识 |
| kanban_id | UUID → Kanban | 关联看板 |
| content | text | 快照内容 |
| sequence | int | 最近3条序号（0/1/2） |
| created_at | timestamp | 快照时间 |

### B. 后台技术栈

| 组件 | 技术栈 | 说明 |
|------|--------|------|
| 核心服务 | Node.js + TypeScript | 纯后台进程，无 GUI |
| 管理面板 | React（SPA） | 内嵌于后台服务的网页管理界面 |
| 数据库 | SQLite | 本地持久化 |
| 实时通信 | WebSocket（ws库） | 手机端推送通道 |
| 设备发现 | mDNS（multicast-dns） | 局域网自动发现 |

### C. MVP API 定义

**REST 接口**：

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/devices/pair` | 扫码配对设备 |
| GET | `/api/devices` | 已配对设备列表 |
| GET | `/api/kanbans` | 看板列表 |
| POST | `/api/kanbans` | 创建看板 |
| PUT | `/api/kanbans/:id` | 更新看板内容 |
| DELETE | `/api/kanbans/:id` | 删除看板 |
| POST | `/api/kanbans/:id/push` | 推送看板到指定设备 |

**WebSocket 事件**：

| 事件 | 方向 | 说明 |
|------|------|------|
| `kanban:update` | 服务→手机 | 看板内容更新推送 |
| `kanban:ack` | 手机→服务 | 手机确认接收 |
| `device:online` | 服务→插件 | 设备上线通知 |
| `device:offline` | 服务→插件 | 设备离线通知 |

### D. 安全方案

- **配对阶段**：手机扫码获取后台生成的配对 Token
- **鉴权方式**：后续所有 API 请求通过 `Authorization: Bearer <token>` 鉴权
- **设备隔离**：每个设备持有独立 Token，可单独吊销
- **通信加密**：MVP 阶段依赖局域网物理隔离，不强制 TLS

### E. 手机端 MVP 策略

- **常亮**：App 在前台时通过 Flutter `wakelock` 插件保持屏幕常亮
- **后台**：MVP 阶段不处理系统级保活，App 退到后台即断开 WebSocket，回到前台自动重连
- **烧屏防护**：定时微调 UI 元素位置（像素级偏移），作为后续迭代功能

### F. 代码仓库结构（Monorepo）

```
sideloom/
├── core/                  # 后台服务 (Node.js + TypeScript)
│   ├── package.json
│   └── src/
├── web/                   # 网页管理面板 (React)
│   ├── package.json
│   └── src/
├── plugin/                # Obsidian 插件
│   ├── package.json
│   └── src/
├── mobile/                # 手机客户端 (Flutter)
│   ├── pubspec.yaml
│   └── lib/
├── docs/                  # 文档
└── README.md
```