# Sideloom 使用说明

## 系统概览

```
Obsidian 插件 ──WebSocket──> Core 中转服务 ──WebSocket──> 手机 Display
 (管理待办)                     (配对+路由)                   (展示)
```

三端运行在同一局域网内。插件是唯一数据源（待办存储在 Obsidian vault 的 `.md` 文件中），Core 纯转发不存数据，手机只展示。

---

## 环境要求

| 端 | 运行环境 |
|----|----------|
| Core | Node.js 20+, npm |
| Plugin | Obsidian v1.5.0+ |
| Display | 现代浏览器（Chrome/Safari）或手机 |

---

## 启动步骤

### 1. 启动 Core

```bash
cd core
npm install
npm run dev
```

输出示例：
```
Sideloom Core v1.0.0
─────────────────────
HTTP  http://0.0.0.0:30001
WS    ws://0.0.0.0:30001/ws
       ws://192.168.1.10:30001/ws
配对码  482917
```

Core 启动后终端会显示 6 位配对码，手机配对时需要输入。

> **生产模式**：`npm run build && npm start`
> **自定义端口**：编辑 `~/.sideloom/config.json`

---

### 2. 加载插件

```bash
cd plugin
npm install
npm run build
cp main.js manifest.json styles.css ../test-vault/.obsidian/plugins/sideloom/
```

用 Obsidian 打开 `test-vault/` 目录。**默认进入本地模式**，仅显示本地功能，不连接 Core。需要协同时，在设置页打开「协同模式」开关。

**插件设置**（Obsidian → 设置 → Sideloom）：
- **协同模式**：开关，控制是否启用协同（Sync）
- **Core 启动**（仅 Sync 启用时显示）：
  - 启动方式：`手动启动` / `插件管理`
  - 插件管理模式：填 Core 二进制路径 + 可选「加载时自动启动」+「退出时保持运行」
  - 显示 Core 进程状态（已停止 / 启动中 / 运行中 PID xxx / 失败）与实时日志
- **Core 地址**：默认可不改，如果 Core 在其他电脑需填写 `192.168.x.x:30001/ws`
- **Core Token**：自动获取，无需手动填写

**启动后效果**：
- Local 模式：仪表盘显示时间卡片、快捷入口（每日笔记/新笔记/灵感）、待办清单，以及可配置的知识库首页入口（收件箱、知识地图、复盘维护、常用入口）
- Sync 模式：插件启动时根据配置自动连接（managed+autoStart 会先 spawn Core 再轮询健康检查 10s 后连接）
- 「扫码连接」按钮根据状态切换：未连接显示「连接 Core」/失败时「连接失败 重试」/已连接恢复「扫码连接」

---

### 3. 打开手机 Display

```bash
cd display
npm install
npm run dev
```

手机浏览器打开 `http://<电脑IP>:30002`，进入配对页：
1. 优先点击「扫码连接」，扫描 Obsidian 插件生成的配对 QR
2. 也可以点击「手动输入」，填写 Core 地址、端口、6 位配对码和设备名称
3. 成功后自动跳转仪表盘

也可以构建为静态文件：`npm run build` → `dist/` 目录可用任意静态服务器托管。

> **演示模式**：无需启动 Core，点击"跳过配对 · 查看演示"即可查看完整 UI。

---

## 日常使用

### 插件待办 → 手机展示

1. 打开 Obsidian，Sideloom 仪表盘自动打开
2. 在待办清单中添加/修改/勾选任务；新增时可选择关联文档，自动写入 `[[路径]]` 短标签
3. **自动推送**：每次保存后自动推送到手机
4. **手动推送**：点击待办清单标题栏的 `📲 推送` 按钮

### 插件待办交互

| 操作 | 说明 |
|------|------|
| 点击任务名称 | 切换完成/未完成 |
| 点击短标签 | 打开对应 Obsidian 文档 |
| 点击 `＋` | 在父任务下新增二层子任务 |
| 点击 `✎` | 编辑父任务文字、优先级、截止日期 |
| 点击 `📦` | 归档已完成父任务及其子任务 |

### 手机端功能

| 功能 | 说明 |
|------|------|
| 待办清单 | 显示插件推送的任务，含优先级标签和截止日期；Display 当前仍按单层任务展示 |
| 当前笔记 | 非任务内容按 Markdown 格式渲染 |
| 同步任务 | 原始同步数据，含同步时间 |
| 时钟 | 实时数字时钟 + 模拟表盘 + 公历/农历日期 |
| 番茄钟 | 25 分钟倒计时 + SVG 环形进度条 |
| Dock 栏 | 重连 / 重新配对 / 常亮 / 烧屏防护 / 设置 |

### 主题设置

Display 支持三种主题模式，通过 Dock 栏最右侧齿轮图标切换：

| 模式 | 说明 |
|------|------|
| **浅色** | 白底亮色主题，强制使用 |
| **深色** | 暗色主题，`color-scheme: dark` |
| **跟随 Obsidian** | 默认，插件切换 Obsidian 主题时自动同步 |

主题偏好保存在本地浏览器，刷新后保持。

---

## 架构说明

### 数据流向

```
插件保存 sideloom-tasks.md
    ↓
view.ts pushToCore() → main.ts sendKanbanSync()
    ↓ WebSocket kanban:sync
core/ws-hub.ts 接收 → 查找在线 display → 转发 kanban:update
    ↓ WebSocket kanban:update
display 接收 → 解析 Markdown → 渲染待办列表 → 发送 kanban:ack
    ↓ WebSocket kanban:ack
core/ws-hub.ts 转发 → plugin 收到 sync:status delivered
```

### 会话恢复

- `~/.sideloom/clients.json` 保存所有已配对设备的 token
- Display 在 localStorage 保存 token，下次打开自动连接
- Core 重启后配对码会重新生成，已配对设备 token 仍有效
- Core 重启后在线状态丢失，设备需重新连接

---

## 故障排查

| 问题 | 检查项 |
|------|--------|
| 插件显示"未连接" | Core 是否启动？是否在相同机器？Core 端口是否正确？ |
| 手机配对失败 | Core 地址是否正确？手机和电脑是否在同一局域网？配对码是否输入正确？ |
| 推送后手机没反应 | 手机是否在线（插件仪表盘右侧查看）？手机是否在仪表盘页面？ |
| Core 启动失败 | 端口 30001 是否被占用？`lsof -i:30001` 检查 |
| 清除所有配对 | 删除 `~/.sideloom/clients.json`，Core 重启后重新配对 |
| 排查手机端问题 | 长按配对页 logo / 仪表盘状态圆点 3 秒唤起调试控制台，查看 Console / 网络 / WS / 错误 tab。详见 [display-features.md#调试控制台内置](./display-features.md) |
| HBuilderX APK 扫码无反应 | 当前实现优先页面内摄像头预览，失败后自动 fallback 到 `plus.barcode` / `plus.camera` / 手动输入；如未触发，查看调试控制台能力日志 |
| 局域网扫描找不到 Core | 扫描只探测手机当前 IP 所在网段。例如手机为 `192.168.10.123`，只扫 `192.168.10.*`；若 Core 在其他网段，请手动输入地址 |

## 调试 Display

Display 内置了一个轻量调试控制台，方便在无 USB / 无 Chrome DevTools 环境下排查 silent error：

- **唤起**：长按配对页顶部 logo 3 秒，或长按仪表盘状态栏左侧圆点 3 秒（会振动反馈）
- **功能**：5 个 tab（全部 / Console / 网络 / WS / 错误），每 tab 显示条目数；点击行展开完整 meta；「导出」复制 JSON 到剪贴板
- **错误 Toast**：新错误自动弹 3 秒右下角浮窗，最多堆叠 3 个；点击跳转错误 tab
- **拦截范围**：`console.*` / `window.fetch` / WebSocket 关键事件 / `window.onerror` / `unhandledrejection`
- **持久化**：最近 100 条精简日志保存到 `localStorage["__sideloom_debug__"]`，刷新或轻微崩溃后仍能导出

设计细节和模块划分见 [specs/2026-06-02-debug-panel-design.md](./specs/2026-06-02-debug-panel-design.md)。
