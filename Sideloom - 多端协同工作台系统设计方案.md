# Sideloom - 多端协同工作台系统设计方案

## 一、系统概述

将闲置手机转化为智能辅助显示器，与Obsidian深度集成，构建「电脑编辑→手机展示」的无缝工作流。系统采用中心化架构，以本地后台服务为核心，实现三端（电脑后台、Obsidian插件、手机客户端）实时协同。

_注：实际开发中需补充架构示意图_

## 二、Obsidian个性化工作台设计

### 1. 核心设计原则

用 AI 打造 Obsidian 个性化工作台，核心是 "明确需求→给 AI 参考→让 AI 生成并迭代"。

### 2. 工作台模块规划

先想清楚每天打开 Obsidian 最想看到什么，以及最常用的快捷操作有哪些：

| 模块类型 | 功能说明 |
|---------|---------|
| **快捷入口** | 一键创建 "每日笔记""任务""灵感" 等，自动保存到对应文件夹 |
| **信息面板** | 今日待办、本周任务、创作进度、数据统计（如平台数据、视频表现） |
| **工作流按钮** | 把重复操作变成标准化流程，比如 "每日开场""数据分析"，点一下自动填入指令并执行 |
| **个性化展示** | 夜间模式、风格切换、横幅背景、问候语等 |

> **小技巧**：先列一个 "最小可用清单"，比如只放 3 个最常用的入口和 2 个关键信息面板，避免一上来过度复杂。

### 3. 风格参考与AI协作

去设计平台（如 Dribbble、Behance、Pinterest）搜索喜欢的主题关键词（比如 "极简""赛博朋克""暗黑模式"），截图保存。然后把参考图和需求一起交给 AI，让它模仿风格生成 CSS 和布局。

**示例提示词**：
> "请根据这张截图的风格，帮我设计一个 Obsidian 首页。需要卡片式布局、深色模式、按钮带渐变效果，信息面板用进度条和倒计时展示数据。"

### 4. 工作台实现步骤

#### 4.1 安装必要插件

- **HomePage 插件**：设置一个笔记作为启动页，每次打开或关闭标签页时自动回到首页
- **Dataview（含 DataviewJS）**：用于动态展示数据（如任务、统计）
- **Tasks 插件**：管理任务和待办

#### 4.2 让 AI 生成工作台模板

把需求和参考风格一起交给 AI，让它输出一个完整的首页笔记（含 CSS 片段和 Dataview 查询）：

- **卡片式布局**：用 CSS 片段实现卡片、信息框，支持多列排列和拖拽自定义
- **时间管理模块**：自动问候（早上好/下午好）、生命进度条、重要事件倒计时
- **数据统计**：用 Dataview 查询展示今日待办、本周任务、最近修改的笔记、随机推荐笔记等

**示例提示词**：
> "我需要一个 Obsidian 首页，包含：
> - 三个卡片模块：'待办''创作''数据'
> - 待办卡片用 Tasks 插件展示今日任务，数据卡片用 Dataview 统计本周完成率
> - 支持夜间模式切换，按钮点击自动切换 CSS 变量
> - 参考我提供的截图风格，卡片带阴影和圆角，字体用思源黑体"

#### 4.3 导入并微调

- **CSS 片段**：将 AI 生成的 CSS 保存到 `.obsidian/snippets` 文件夹，在 Obsidian 设置中启用
- **首页笔记**：新建一个笔记（如 `00-Dashboard.md`），粘贴 AI 生成的内容，调整模块顺序和数据查询
- **边用边改**：发现问题时直接让 AI 优化

---

## 三、Sideloom 协同工作台系统

### 1. 核心组件设计

#### 1.1 中央后台服务 (Sideloom Core)

**定位**：系统神经中枢，运行于用户主电脑

| 模块 | 功能描述 | 技术实现 |
|------|---------|---------|
| 设备管理 | 自动发现局域网内设备、手机扫码快速配对、多设备连接状态监控 | mDNS + WebSocket |
| 工作台引擎 | 管理多类型工作台模板、动态内容渲染、定时刷新控制 | Node.js + React（网页管理面板） |
| 同步中心 | 清单/文档双向同步、版本历史管理、冲突检测与解决 | CRDT算法 + SQLite |
| API网关 | 统一RESTful接口、权限认证管理、流量监控 | Express.js |

**MVP核心流程**：

```
Obsidian插件 → 后台服务 → 手机APP
     推送内容(POST /push) → WebSocket推送更新 → 确认接收(ACK) → 同步状态
```

#### 1.2 Obsidian插件 (Sideloom Connector)

**定位**：内容生产入口，Obsidian生态扩展

**关键特性**：

- **智能推送**：
  - 当前笔记片段一键推送
  - 任务清单自动同步（Todoist/Reminders集成）
  - 番茄钟状态实时映射（防打断模式优化）

- **工作台配置**：
  ```yaml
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

#### 1.3 手机客户端 (Sideloom Display)

**定位**：专注显示终端，极简交互设计

| 功能类别 | 实现细节 | 用户价值 |
|---------|---------|---------|
| **基础显示** | 永久常亮模式、自适应亮度调节、双屏显示（时间+内容） | 替代现有时间显示 |
| **内容呈现** | Markdown渲染引擎、动态卡片布局、多工作台轮播 | 信息高效获取 |
| **交互设计** | 摇动清屏、双击收藏、手势翻页 | 最小化干扰操作 |
| **连接管理** | 自动局域网发现、二维码快速绑定、离线待机模式 | 无缝接入体验 |

**典型使用场景**：

- [早晨] 7:00 自动显示当日日程
- [工作时段] 10:30 接收Obsidian推送的重点笔记
- [会议间隙] 14:15 显示临时脑暴的思维导图
- [晚间] 20:00 轮播明日待办事项

### 2. 技术实现路线

#### 2.1 开发栈选择

| 组件 | 技术栈 | 选型理由 |
|------|-------|---------|
| 后台服务 | Node.js + TypeScript | 跨平台/高性能/生态完善 |
| Obsidian插件 | Obsidian API + React | 深度集成/热重载开发 |
| 手机APP | H5 + HBuilderX | 轻量级/跨平台/快速打包/降低开发成本 |

#### 2.2 MVP开发里程碑

| 阶段 | 关键交付物 | 预期周期 |
|------|-----------|---------|
| Phase 1 | 后台基础服务、设备发现协议、文本推送通道 | 2周 |
| Phase 2 | Obsidian插件框架、基础推送功能、手机端显示引擎 | 3周 |
| Phase 3 | 多工作台管理系统、内容持久化、离线模式 | 4周 |

#### 2.3 关键难点解决方案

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

---

## 四、差异化优势

1. **场景化设计**：
   - 区别于传统通知中心，专注「非干扰式信息展示」
   - 根据时间/场景自动切换显示内容（工作模式vs生活模式）

2. **硬件再利用**：
   - 无需新购设备，激活闲置手机价值
   - 低功耗运行（实测旧机型待机7天+）

3. **工作流融合**：
   - 传统方案：电脑操作 → 手机查看 → 信息割裂
   - 本方案：电脑创作 ←→ 手机显示 双向增强

---

## 五、后续演进方向

1. **短期迭代**：
   - 支持图片/PDF预览
   - 添加语音控制（"Hey Loom, next page"）

2. **中期规划**：
   - 多房间部署（书房/客厅不同工作台）
   - 与智能家居联动（根据工作台内容调节环境光）

3. **长期愿景**：
   - 构建个人数字孪生系统
   - 基于使用习惯的AI预测显示
   - 开放开发者生态（自定义工作台模板市场）

> **MVP启动建议**：优先实现「文本推送+自动发现」核心链路，用最简功能验证工作流价值，避免过早陷入复杂功能开发。

---

## 六、常见问题与优化

| 问题 | 解决方案 |
|------|---------|
| 卡片布局不生效 | 检查 CSS 片段是否正确启用，路径是否无误，重启 Obsidian |
| 数据查询错误 | 确认 DataviewJS 已开启，检查查询语法（如日期格式、标签过滤） |
| 性能问题 | 只启用必要模块，压缩背景图片，定期清理 Dataview 缓存 |
| 个性化不足 | 让 AI 生成多版风格，或手动调整 CSS 变量（颜色、字体、间距） |

---

## 附录

### A. 核心数据模型

**Workbench（工作台）** — 统一结构，差异通过 content 字段承载：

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
| workbench_id | UUID → Workbench | 关联工作台 |
| content_snapshot | text | 推送时的内容快照 |
| version | int | 版本号 |
| status | enum | pending \| delivered \| failed |
| pushed_at | timestamp | 推送时间 |
| delivered_at | timestamp | 送达时间 |

**SyncSnapshot（断连快照）** — 实现"双缓冲机制"：

| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID | 唯一标识 |
| workbench_id | UUID → Workbench | 关联工作台 |
| content | text | 快照内容 |
| sequence | int | 最近3条序号（0/1/2） |
| created_at | timestamp | 快照时间 |

### B. 后台技术栈

| 组件 | 技术栈 | 说明 |
|------|-------|------|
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
| GET | `/api/workbenches` | 工作台列表 |
| POST | `/api/workbenches` | 创建工作台 |
| PUT | `/api/workbenches/:id` | 更新工作台内容 |
| DELETE | `/api/workbenches/:id` | 删除工作台 |
| POST | `/api/workbenches/:id/push` | 推送工作台到指定设备 |

**WebSocket 事件**：

| 事件 | 方向 | 说明 |
|------|------|------|
| `workbench:update` | 服务→手机 | 工作台内容更新推送 |
| `workbench:ack` | 手机→服务 | 手机确认接收 |
| `device:online` | 服务→插件 | 设备上线通知 |
| `device:offline` | 服务→插件 | 设备离线通知 |

### D. 安全方案

- **配对阶段**：手机扫码获取后台生成的配对 Token
- **鉴权方式**：后续所有 API 请求通过 `Authorization: Bearer <token>` 鉴权
- **设备隔离**：每个设备持有独立 Token，可单独吊销
- **通信加密**：MVP 阶段依赖局域网物理隔离，不强制 TLS

### E. 手机端 MVP 策略

- **技术方案**：采用H5（HTML5 + CSS3 + JavaScript）实现，使用Vue.js或React构建单页应用
- **打包方式**：使用HBuilderX打包为原生APP，支持Android和iOS双平台
- **常亮**：H5方案下通过Web API `screen.keepAwake` 或 HBuilderX原生插件保持屏幕常亮
- **后台**：MVP阶段H5应用在后台时断开WebSocket，回到前台自动重连
- **烧屏防护**：定时微调UI元素位置（像素级偏移），作为后续迭代功能
- **优势**：
  - 开发成本低，前端技术栈统一
  - 热更新便捷，无需重新打包
  - HBuilderX提供丰富的原生插件生态
  - 国内社区支持完善，文档齐全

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
├── h5/                    # 手机端H5应用 (Vue.js/React)
│   ├── package.json
│   └── src/
├── docs/                  # 文档
└── README.md
```

### G. HBuilderX打包说明

**环境准备**：
- 安装 HBuilderX（推荐使用App开发版）
- 注册 DCloud 开发者账号
- 申请iOS/Android证书（如需发布应用商店）

**打包步骤**：
1. 在HBuilderX中创建5+App项目
2. 将H5应用代码复制到项目目录
3. 配置 `manifest.json`（应用名称、图标、权限等）
4. 选择打包方式：
   - **云打包**：提交至DCloud云端，自动构建APK/IPA
   - **本地打包**：使用Android Studio或Xcode本地构建

**常用配置**：
```json
{
  "name": "Sideloom Display",
  "appid": "__UNI__XXXXXXX",
  "versionName": "1.0.0",
  "versionCode": 100,
  "app-plus": {
    "modules": {
      "WebSocket": {},
      "ScreenBrightness": {},
      "VideoPlayer": {}
    },
    "distribute": {
      "android": {
        "permissions": [
          "<uses-permission android:name=\"android.permission.INTERNET\"/>",
          "<uses-permission android:name=\"android.permission.WAKE_LOCK\"/>"
        ]
      }
    }
  }
}
```

---

*最后更新：2026年5月28日*
