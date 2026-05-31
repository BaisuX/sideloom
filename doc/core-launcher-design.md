# Core 启动器设计讨论

## 背景

Sideloom 原架构：Core 必须由用户通过命令行手动启动（`npm run dev` 或 `npm run start`），普通用户门槛高。本文档汇总「插件内一键启动 Core」相关讨论。

## 启动方式对比

| 方案 | 实现 | 优点 | 缺点 |
|------|------|------|------|
| **A. 配置 npm 路径** | 设置页填 Core 项目路径，spawn `npm run start` | 实现简单 | 要求装 Node + 先 `npm install` |
| **B. 插件捆绑二进制** | 三平台二进制随插件 release 发布 | 零依赖一键用 | 插件包暴增（~30MB×3）|
| **C. A+B 结合（推荐）** | 二进制独立发布，插件填可执行文件路径 | 插件保持小、零 Node 依赖、不影响纯前端使用 | 用户需手动下载二进制 |
| D. 启动脚本 | 用户自己写 .sh/.bat | 灵活 | 没真正解决用户门槛 |

最终选定 **方案 C**：插件本体不打包 Core，Core 二进制独立分发，用户在设置页填路径后由插件 spawn 启动。

## 设计要点

### 1. 分发模型

- 插件本体保持轻量（保留纯前端工作流可用）
- Core 二进制独立发布到 GitHub/Gitee Release：
  - `sideloom-core-linux-x64`
  - `sideloom-core-windows-x64.exe`
  - `sideloom-core-macos-x64`
- 用户按需下载，放置到任意目录，插件配置路径

### 2. 插件交互

**设置页新增**：
- Core 可执行文件路径（文本框 + 浏览按钮）
- 启动 Core 按钮（路径为空时禁用）
- 停止 Core 按钮（运行中显示）
- 状态：未配置 / 已停止 / 运行中（PID xxx）/ 启动失败

**仪表盘连接按钮扩展**：
- 未配置 Core 路径 → 提示去设置页配置
- 配置但 Core 未运行 → 「启动并连接」（先启动二进制，等待 2s 再尝试 WS）
- 已运行 → 「连接 Core」（现有逻辑）

### 3. Core 二进制制作

| 工具 | 推荐度 | 备注 |
|------|--------|------|
| **Bun build --compile** | ⭐⭐⭐⭐⭐ | 推荐。Bun 内置，命令一行，三平台 ~50MB |
| Node.js SEA (21+) | ⭐⭐⭐ | 体积最小，仍实验阶段 |
| pkg | ⭐ | 已停止维护 |
| nexe | ⭐⭐ | 较老，可用 |

### 4. 待解决问题

1. **首次启动引导**
   - 设置页提供「下载 Core」链接，跳转 Release 页
   - 进阶：插件内嵌「自动下载」按钮（涉及权限、chmod +x、签名等）

2. **进程生命周期**
   - 默认 Obsidian 关闭时 kill Core 子进程（避免遗留）
   - 可选项「保持后台运行」
   - Core 崩溃是否自动重启（默认不重启，避免无限循环）

3. **端口冲突**：30001 被占用时给出明确提示

4. **移动端 Obsidian**：Android/iOS 无 `child_process`，按钮隐藏，仅提示「请在桌面端启动」

5. **二进制权限**：Linux/macOS 下载后需 `chmod +x`，启动前自动执行

6. **日志查看**：Core stdout 输出到设置页可滚动区域

### 5. 跨平台

| 平台 | 路径示例 | 启动命令 |
|------|---------|---------|
| Linux | `/home/user/sideloom-core-linux-x64` | `spawn(path)` |
| macOS | `/Applications/sideloom-core-macos-x64` | `spawn(path)`（需绕过 Gatekeeper） |
| Windows | `C:\\Tools\\sideloom-core-windows-x64.exe` | `spawn(path)` |

## 实施路线

1. **Phase 1**：纯启动逻辑（不管二进制怎么来），用户手动下载好 + 填路径
2. **Phase 2**：用 Bun 打包三平台二进制，发布到 Release
3. **Phase 3**（可选）：插件内嵌自动下载（含校验、平台检测、签名验证）

## 工作模式分层

引入「使用模式」概念：

| 模式 | 说明 | Core 依赖 |
|------|------|-----------|
| **本地模式 Local** | 仅在 Obsidian 内使用待办/快捷入口/笔记 | 无需 Core |
| **协同模式 Sync** | 多端同步、推送到手机端 Display | 需要 Core |

### 默认模式

插件首次加载默认进入 **Local 模式**（`settings.syncMode = false`），不弹出引导窗口。用户主动在设置页打开「协同模式」开关后才会启用 Sync。这样避免了对纯前端用户的打扰。

### UI 元素显隐规则（严格隐藏）

| 元素 | Local | Sync |
|------|-------|------|
| ribbon 图标 / 时间卡片 / 待办清单 | ✅ | ✅ |
| 快捷入口：每日笔记 / 新笔记 / 灵感 | ✅ | ✅ |
| 快捷入口：**推送笔记** | ❌ | ✅ |
| 快捷入口：**连接 Core / 扫码连接** | ❌ | ✅ |
| 待办标题栏：**📲 推送** | ❌ | ✅ |
| 待办标题栏：**📱 设备** | ❌ | ✅ |
| 设备状态内联区域 | ❌ | ✅ |
| 设置页 Core 配置区 | ❌ 折叠 | ✅ 展开 |

Local 模式下完全不渲染协同 UI（非置灰），降低视觉噪音。设置页提供「启用协同模式」开关，开启后立即重新渲染面板。

### 数据流改造

```
Local 模式：
  saveTasksToFile() → 仅写 .md，不调用 pushToCore()
  Obsidian 主题切换 → 不调用 sendThemeUpdate()
  不创建 WebSocket 实例

Sync 模式：
  与现有逻辑相同（ws 为空时静默跳过）
```

### 设置数据结构扩展

```ts
interface SideloomSettings {
  // 现有字段保留...
  syncMode: boolean;            // 是否启用协同模式（默认 false）
  coreLaunch: {
    mode: 'manual' | 'managed'; // 手动启动 / 插件管理
    binaryPath: string;          // 二进制路径（managed 时使用）
    autoStart: boolean;          // 插件加载时自动启动 Core
    keepAlive: boolean;          // Obsidian 关闭时保持运行
  };
  coreUrl: string;               // 已有
  coreToken: string;             // 已有
}
```

### 状态机

```
插件加载
├─ 默认 syncMode === false → Local：渲染基础 UI，不连接 Core
└─ 用户在设置页打开 syncMode === true
   ├─ coreLaunch.mode === 'managed' && autoStart → spawn Core → 轮询健康检查 → 连接
   └─ coreLaunch.mode === 'manual' → 直接连接（失败显示按钮）
```

## 实施路线

### Phase 1（已完成）

- [x] 文档定型
- [x] 引入 `syncMode` 设置项（默认 false）
- [x] 设置页改造：协同模式开关 / Core 启动方式（手动 + 插件管理）/ Core 二进制路径
- [x] 仪表盘 UI 按 `syncMode` 严格隐藏协同元素
- [x] 实现 Core 启动器（child_process spawn + 进程生命周期管理）
- [x] 移动端 Obsidian 适配（隐藏启动按钮）
- [x] 轮询 `/api/pairing-code` 等待 Core 启动完成再连接（10s 超时）
- [x] 设置页订阅 launcher 状态变化自动刷新

### Phase 2（已完成二进制构建，待发布）

- [x] 用 Bun 打包 Core 四平台二进制（Linux/Windows/macOS Intel/macOS Apple Silicon）
- [ ] 将四平台二进制 + 插件文件 + Display 产物打包 zip 发布到 Gitee + GitHub Release
- [ ] 插件设置页加「下载 Core」跳转链接

### Phase 3（可选）

- 插件内嵌「自动下载 Core」按钮
- 含平台检测、校验、chmod、签名验证

## Bun 打包验证（已实测）

实测环境：Linux x64，Bun 1.3.14。

```bash
cd core
npm run build:bin           # 一键打四平台
# 或单独打包：
npm run build:bin:linux     # ~1s（已缓存）
npm run build:bin:win       # ~48s（首次需下载交叉运行时，之后 ~1s）
npm run build:bin:mac       # ~54s（首次需下载交叉运行时，之后 ~1s）
```

产物在 `core/dist-bin/`（已加入 `.gitignore`）：

| 平台 | 文件 | 体积 |
|------|------|------|
| Linux x64 | `sideloom-core-linux-x64` | 91MB |
| Windows x64 | `sideloom-core-windows-x64.exe` | 94MB |
| macOS Intel | `sideloom-core-macos-x64` | 66MB |
| macOS Apple Silicon | `sideloom-core-macos-arm64` | 61MB |

**体积说明**：Bun 静态链接整个 runtime，导致单文件 60-94MB，`--minify --sourcemap=none` 几乎不影响体积。这是 Bun 的固有限制，可接受（用户只需一次下载）。

**已验证**（Linux 二进制）：
- HTTP `/api/pairing-code` 正常返回 JSON
- HTTP `/api/clients` 正常列表
- WebSocket 监听 `ws://0.0.0.0:30001/ws` 正常
- 持久化数据 `~/.sideloom/clients.json` 与 tsx 版本完全兼容
- 启动毫秒级，无需 Node.js 环境

**完整发布流程**：见 `doc/release-guide.md`。
