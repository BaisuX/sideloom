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
- 使用 `utils/qr-scanner.ts` 的统一扫码管线：**页面内 `getUserMedia + jsQR` 预览优先**，失败后自动降级到 HBuilderX `plus.barcode`，再降级到 `plus.camera` 拍照识别，最后提示手动输入
- 扫码成功后弹出确认弹窗：显示 Core 地址 + 配对码 + **双音"嘀-嗒"提示音 + 振动**
- **多条 Core 地址换行显示**：Plugin 生成的 QR 中 `core` 参数为多个 LAN IP 时（逗号分隔），确认弹窗逐条换行展示
- 确认后进入配对流程：**并发探测** 所有候选地址（3s 超时），首个 `GET /api/pairing-code` 200 的地址胜出，全部失败时提示"无法连接到 Core，请检查电脑与手机是否在同一网络"
- 扫码启动时记录协议、`isSecureContext`、`getUserMedia`、`plus.barcode`、`plus.camera`、UA 等能力信息到调试控制台
- `PairingPage` 在扫描期间始终挂载 `<video>`，避免 HBuilderX WebView 冷启动时 `videoRef.current` 为空；非 webcam 策略下隐藏 video，只显示对应提示文案

### 手动输入
- 顶部提示卡片：「💡 在 Obsidian → Sideloom 面板，点击「扫码连接」查看 Core 地址与配对码」
- **配对码**：6 位数字，提示"Obsidian 插件「扫码连接」弹窗中显示"
- **Core 地址**：自定义下拉 + 🔍 局域网扫描 + 手动输入
  - **自定义下拉**（`.pair-core-dropdown`）：`button + ul` 取代原 `<select>`，避免 Android WebView 弹原生选择器
  - 下拉候选：历史成功 IP + 扫描结果（标注 `· 历史` / `· 新发现`），底部固定"手动输入..."项可清空 host/port
  - 点击外部区域通过 `mousedown` + ref 比对自动关闭
  - **IP / 端口分两输入框**（`.pair-ip-input` + `.pair-port-input`），中间固定 `:` 分隔符；默认端口 30001，port 与默认相同时 join 简化展示
  - 扫描逻辑：仅扫描当前手机 IP 所在的 `/24` 网段。例如手机 IP 为 `192.168.10.123` 时，只探测 `192.168.10.1-254`
  - 历史地址只在同一网段内优先检查，不再扫描常见私有网段（避免慢扫描和误扫）
  - APK 环境使用 `plus.networkinfo.getCurrentIp()` 获取本机 IP；获取失败时提示手动输入 Core 地址
- **设备名称**：自动识别（见下方设备名说明），用户可修改
- 错误信息友好化：`Failed to fetch` / `NetworkError` → "无法连接到 Core，请检查地址是否正确、Core 是否已启动"
- 历史成功 Core 地址写入 `localStorage.knownCores`（最近 5 个，去重）

## 设备名自动识别

实现文件：`utils/device-info.ts`，三层兜底：

| 优先级 | 数据源 | 示例 |
|--------|--------|------|
| 1 | APK 原生 API（`plus.device.model/vendor`）| `Xiaomi MI 10` |
| 2 | UA 解析（设备型号 + 浏览器名）| `iPhone · Safari`、`Windows PC · Chrome` |
| 3 | 兜底字符串 | `我的设备` |

UA 浏览器识别覆盖：微信 / QQ / UC / Samsung / 小米 / 华为 / Edge / Opera / Vivaldi / Brave / Firefox / Chrome / Safari。

**APK 异步等待**：`onDeviceNameReady(callback)` 导出函数，若 `window.plus` 存在但 `plus.device.model` 尚未就绪时，监听 `plusready` 事件一次性回调；非 APK 环境下同步直接回调。**首次扫码配对时** `autoPair` 改为 `await resolveDeviceName()`，确保 APK 环境拿到真实设备型号再发送 `POST /api/clients/pair`。

**WebView 机型过滤**：`WEBVIEW_PATTERNS` 黑名单排除 `wv / WebView / K / KONA / android / Android` 等 UA 占位机型，避免 WebView 容器被识别为"设备"。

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
- **APK 通知兼容**：`notifyPomo()` 辅助函数包裹 `new Notification(...)`，通过 `typeof Notification !== "undefined"` 守卫；HBuilderX 5+ WebView 缺 `Notification` 全局时静默跳过而非抛 `Notification is not defined`
- 番茄钟设置 Modal（专注时长 / 休息时长）

### 笔记
- 接收 `kanban:update`（无任务时）和 `note:update` 消息；同时也兼容 `kanban:sync` / `note:sync`（防御性写法，Core 正常会改写为 `update` 类型）
- 渲染 H1-H6 / 有序无序列表 / 引用 / 代码块 / 分隔符 / **Markdown 表格** / 内联格式
- **Markdown 表格支持**（`parse.ts` `tryParseTable`）：
  - 识别条件：行首行尾均为 `|`，下一行为标准分隔行 `:?-+:?( + ...)`
  - 解析三态字段：`tableHeader: string[]` / `tableRows: string[][]` / `tableAligns: ("left"|"center"|"right")[]`
  - 渲染为原生 `<table>`；列对齐通过 `text-align` 反映 `:---:` / `---:` / `:---`
  - 竖屏模式表格加 `data-portrait` 标记，行高 32px，字体 13px
- 空状态提示

### 待办
- 接收 `kanban:update` 消息
- 空清单推送会清空 Display 端旧任务，避免显示过期数据
- 多清单 Tab 切换（工作/生活/学习）
- 已完成/总数徽标
- 排序：默认 / 优先级 / 截止日期；排序模式使用 React state + localStorage 持久化，点击立即生效
- 点击勾选 → `kanban:task-update` 推回 Obsidian，payload 带 `taskId` + `label`，Plugin 优先按 `taskId` 匹配，找不到再按 `label` 兼容旧消息

## Dock 栏按钮

按从左到右顺序，共 6 个按钮（最后 1 个按需出现）：

| # | 图标 | 名称 | 函数 | 行为 | 状态 |
|---|------|------|------|------|------|
| 1 | 🔄 双向箭头 | 重新连接 | `reconnect()` | 弹 Toast 后 `window.location.reload()` 整页刷新 | — |
| 2 | 📱 手机 | 重新配对 | `goPair()` | 跳转 `/`，`useWebSocket` 卸载时关闭旧 WS 连接 | — |
| 3 | ☀️ 太阳 | 常亮模式 | `toggleWake()` | `navigator.wakeLock.request("screen")` 防锁屏；保存并释放 `WakeLockSentinel` | accent 色填充 |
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
| 横屏模式 | `landscape` | 三栏 grid 并排（**0.85fr 1.55fr 1.45fr**）|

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

- WebSocket 单例：`hooks/useWebSocket.ts` 模块级变量；Dashboard 卸载/返回配对页时会调用 `wsClose()` 停止旧连接与重连计时器
- 客户端持久化：`localStorage["sideloom"]`
- 历史 Core 地址：`knownCores` 数组，最多 5 个
- 设备名 / 主题 / 布局 / 番茄钟时长均存 localStorage

## 老旧 WebView 兼容

针对 HBuilderX 5+ / Android Chrome < 111 等老内核 WebView 做的几处规避：

| 问题 | 旧实现 | 新实现 |
|------|--------|--------|
| 卡片描边渲染异常 | `border: 1px solid color-mix(in srgb, var(--border) 55%, transparent)` | `border: 1px solid var(--border)`（`color-mix()` 旧版不支持） |
| 页面纵向溢出 | `html, body, #root { overflow: hidden }` | 仅保留 `width: 100%; height: 100%`，避免番茄钟设置 Modal 等内部滚动被裁 |
| 缺 `Notification` 全局 | `new Notification(...)` 抛 `ReferenceError` | `notifyPomo()` 辅助函数 + `typeof Notification !== "undefined"` 守卫 |
| 摄像头启动失败 | 黑屏或卡住 | `getUserMedia + jsQR` 失败后自动 fallback `plus.barcode` / `plus.camera` / 手动输入 |
| `AbortSignal.any()` 低版本 Android WebView 不支持 | — | `utils/network-scan.ts` 自带 polyfill |
| 冷启动扫码 `videoRef.current` 首次为 null | 扫码组件未就绪 | 扫描期间始终挂载 video，启动逻辑延迟到下一 tick 后取 ref |
| vite-plugin-pwa `registerSW.js` 在 `file://` 触发 unhandledrejection | 自动注入 | `injectRegister: false` + `index.html` 手写协议判断 + `.catch()`。详见 `known-issues.md` 当前状态表 |

## 调试控制台（内置）

无 USB / 无 Chrome DevTools 环境下也能排查 silent error。设计详见 [specs/2026-06-02-debug-panel-design.md](./specs/2026-06-02-debug-panel-design.md)。

### 唤起方式

| 入口 | 操作 | 触发场景 |
|------|------|----------|
| 配对页 logo（`PairingPage.tsx:487`）| 长按 3 秒 | 新用户首次打开 |
| 仪表盘状态栏圆点（`DashboardPage.tsx:456`）| 长按 3 秒 | 日常使用中 |

触发时调用 `navigator.vibrate?.(50)` 触觉反馈，避免误触。

### 拦截范围

- `console.log / info / warn / error` —— 调用时**先打原始 console 再记录**，避免内部 throw 影响业务
- `window.fetch` —— 记录 URL/方法/状态/耗时/响应前 200 字；只对 `content-type: json/text/xml` 读 body 防大响应撑内存
- WebSocket —— 不全局 patch 构造函数，改在 `hooks/useWebSocket.ts` 5 处显式埋点（`onopen` / `onclose` / `onerror` / `onmessage` 解析后 / `send`）
- `window.onerror` + `unhandledrejection` —— 静默异常兜底

### 面板功能

- 5 个 tab：**全部 / Console / 网络 / WS / 错误**，每 tab 显示条目数
- 点击行展开 meta 详情（stack / 完整 URL / 完整 payload）
- 「导出」按钮：复制 JSON 到剪贴板，APK 兜底 `mailto:` 链接
- 「清空」按钮
- 「×」关闭

### 错误 Toast

新错误自动弹 3 秒浮窗（右下角，最多 3 个堆叠），点击跳转错误 tab。普通用户感知不到，需要时才有用。

### 存储策略

- 主队列：200 条 FIFO 环形缓冲
- 错误队列：50 条额外缓冲，独立淘汰
- `localStorage["__sideloom_debug__"]` 持久化最近 100 条精简日志，刷新/闪退后仍可查看启动阶段与错误上下文

### 体积

| 模块 | 实际 gzipped | 预算 |
|------|-------------|------|
| store + patchers + index + Toast | 首屏 chunk ~2.5 KB | < 2 KB ⚠️ 略超 |
| DebugPanel (懒加载 chunk) | 1.46 KB | ≤ 5 KB |
| debug.css | 1.10 KB | ≤ 5 KB |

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
