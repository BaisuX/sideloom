# Display 功能盘点

记录 Display（手机/平板端）当前已实现的功能、布局与 Dock 栏按钮设计。

## 路由

| 路由 | 文件 | 功能 |
|------|------|------|
| `/` | `pages/PairingPage.tsx` | 配对页（见下方配对页说明）|
| `/dashboard` | `pages/DashboardPage.tsx` | 主仪表盘 |

## 配对页

### 入口方式
- 首页三大按钮纵向排列：**扫码连接** / **手动输入** / **跳过配对·查看演示**
- 点击「手动输入」→ 隐藏按钮组，仅显示表单；顶部有「← 返回」按钮可返回

### 扫码连接
- 使用 **qr-scanner** 纯 JS 库（替代原 BarcodeDetector API），跨平台可用
- 扫码成功后弹出确认弹窗：显示 Core 地址 + 配对码 + **双音"嘀-嗒"提示音 + 振动**
- 确认后进入配对流程，取消重新扫码

### 手动输入
- 顶部提示卡片：「💡 在 Obsidian → Sideloom 面板，点击「扫码连接」查看 Core 地址与配对码」
- **配对码**：6 位数字，提示"Obsidian 插件「扫码连接」弹窗中显示"
- **Core 地址**：下拉选择 + 🔍 局域网扫描 + 手动输入
  - 下拉候选：历史成功 IP + 扫描结果（标注来源）
  - 扫描逻辑：历史 → 本机网段（APK）→ 常见网段（192.168.x / 10.x），并发 40 请求 / 400ms 超时
  - APK 环境使用 `plus.networkinfo.getCurrentIp()` 精确定位本网段
- **设备名称**：自动识别（见下方设备名说明），用户可修改
- 历史成功 Core 地址写入 `localStorage.knownCores`（最近 5 个，去重）

## 设备名自动识别

实现文件：`utils/device-info.ts`，三层兜底：

| 优先级 | 数据源 | 示例 |
|--------|--------|------|
| 1 | APK 原生 API（`plus.device.model/vendor`）| `Xiaomi MI 10` |
| 2 | UA 解析（设备型号 + 浏览器名）| `iPhone · Safari`、`Windows PC · Chrome` |
| 3 | 兜底字符串 | `我的设备` |

UA 浏览器识别覆盖：微信 / QQ / UC / Samsung / 小米 / 华为 / Edge / Opera / Vivaldi / Brave / Firefox / Chrome / Safari。

APK 环境不附加浏览器名（已是真实设备型号）。不再沿用 localStorage 的旧名字（防止上次配对的「客厅手机」覆盖自动检测）。

## 仪表盘三大面板

面板已提取为独立子组件：
- `ClockPomoPanel` — 时间 + 番茄钟
- `NotesPanel` — 笔记
- `TodosPanel` — 待办

### 时间 + 番茄钟
- 模拟时钟（hour/min/sec hands）+ 数字钟（含秒）
- 公历日期 + 农历日期
- 番茄钟：进度环、专注/休息切换、完成自动切下一阶段、桌面通知 + 震动
- 番茄钟设置 Modal（专注时长 / 休息时长）

### 笔记
- 接收 `kanban:update`（无任务时）和 `note:update` 消息
- 渲染 H1-H6 / 有序无序列表 / 引用 / 代码块 / 分隔符 / 内联格式
- 空状态提示

### 待办
- 接收 `kanban:update` 消息
- 多清单 Tab 切换（工作/生活/学习）
- 已完成/总数徽标
- 排序：默认 / 优先级 / 截止日期
- 点击勾选 → `kanban:task-update` 推回 Obsidian

## Dock 栏按钮

按从左到右顺序，共 6 个按钮（最后 1 个按需出现）：

| # | 图标 | 名称 | 函数 | 行为 | 状态 |
|---|------|------|------|------|------|
| 1 | 🔄 双向箭头 | 重新连接 | `reconnect()` | 弹 Toast 后 `window.location.reload()` 整页刷新 | — |
| 2 | 📱 手机 | 重新配对 | `goPair()` | 跳转 `/`（不清 token，可能保留旧会话）| — |
| 3 | ☀️ 太阳 | 常亮模式 | `toggleWake()` | `navigator.wakeLock.request("screen")` 防锁屏 | accent 色填充 |
| 4 | 🛡️ 盾牌 | 烧屏防护 | `toggleBurn()` | 每 60s 随机微移容器 ±2px（OLED 屏保护）| accent 色描边 |
| 5 | ⚙️ 齿轮 | 设置 | `setShowSettings()` | 浮动菜单（主题 + 布局）| 菜单展开时高亮 |
| 6 | ⬇️ 下载 | 安装应用 | `doInstall()` | PWA `beforeinstallprompt` 触发；APK 内不出现 | 仅触发后显示 |

## 状态栏 + 浮层

- 顶部状态栏：连接状态指示灯（绿/橙重连/灰离线）+ 重连倒计时
- Toast 提示
- 数据陈旧提示遮罩（`isStale`）
- 番茄钟设置 Modal

## 设置菜单内容

| 区 | 选项 |
|----|------|
| 主题 | 浅色 / 深色 / 跟随 Obsidian |
| 布局 | 跟随系统 / 竖屏模式 / 横屏模式 |

主题"跟随" 时不强制本地变量，由 `theme:update` 消息驱动 CSS 变量。

## 布局切换系统（重构后）

### 模式定义

| 模式 | 代码值 | 行为 |
|------|--------|------|
| 跟随系统 | `auto` | 监听 `matchMedia("(orientation: portrait)")` 自动切换 |
| 竖屏模式 | `portrait` | Tab 条已移除，仅保留底部圆点指示器 + embla 左右循环滑动 |
| 横屏模式 | `landscape` | 三栏 grid 并排（1fr 1.15fr 1.8fr）|

### APK 方向控制
- `manifest.json` 解锁双方向（portrait-primary + landscape-primary + landscape-secondary）
- 用户选择竖屏/横屏模式时，通过 `plus.screen.lockOrientation()` 锁定（仅 APK 有效）
- 跟随系统模式调用 `plus.screen.unlockOrientation()` 解锁

### embla-carousel-react 滑动
- `useEmblaCarousel({ loop: true })` 循环滑动
- 仅面板区域响应触摸（不含状态栏、底部 Dock）
- 滑动 ↔ `mobilePanel` state ↔ 底部圆点联动
- 点圆点 → `scrollTo(idx)` 触发滑动
- 笔记/待办列表纵向滚动与左右滑动不冲突（embla 默认纵向优先级）

### 竖屏 mode 下 backdrop-filter 处理
- embla slide 使用 `transform` 做滑动动画，多层嵌套 `backdrop-filter: blur()` 叠加导致文字模糊
- 在 `.embla__slide` 后代上禁用所有 `backdrop-filter`，改用纯色背景
- 横屏模式不受影响（无 transform 动画）

## 数据存储

- WebSocket 单例：`hooks/useWebSocket.ts` 模块级变量
- 客户端持久化：`localStorage["sideloom"]`
- 历史 Core 地址：`knownCores` 数组，最多 5 个
- 设备名 / 主题 / 布局 / 番茄钟时长均存 localStorage

## Dock 按钮已知问题与改进建议

| 优先级 | 问题 | 建议改进 |
|--------|------|----------|
| P0 | 重新连接 = 整页 reload，丢失运行时状态 | 改为 `ws.close()` + 重新建立，保留番茄钟等状态 |
| P0 | 重新配对不清 token，跳回首页后可能自动用旧 token 连接 | 先 `clearStore()` 再跳转 |
| P1 | 没有"暂时离线"或断开按钮 | 加 dock 按钮 |
| P1 | Install 在 APK 内永远不显示 | 检测 `window.plus` 跳过逻辑 |
| P2 | 设置菜单太薄（只有主题 + 布局）| 增加番茄钟时长、通知开关、连接信息、退出登录 |
| P2 | 没有全屏 / 亮度调节快捷方式 | 加 dock 按钮（全屏可调 `document.requestFullscreen()`）|
| P3 | dock 按钮固定无法自定义 | 用户可隐藏/排序 |
