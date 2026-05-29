# Sideloom 实现路线图

> 3 步走，已全部完成。

## 第 1 步：Core 消息中转服务 ✅

**目标**：一个可运行的 WebSocket 中转站，能配对设备、转发消息。

| # | 项 | 文件 | 状态 |
|---|-----|------|------|
| 1 | 项目骨架 | `core/` | ✅ |
| 2 | HTTP 服务 | `src/index.ts` — 3 个 REST 接口 | ✅ |
| 3 | WebSocket Hub | `src/ws-hub.ts` — 连接管理 + 消息路由 | ✅ |
| 4 | 配对机制 | `src/pairing.ts` — 6 位数字配对码 | ✅ |
| 5 | JSON 存储 | `src/store.ts` — `clients.json` | ✅ |
| 6 | 类型定义 | `src/types.ts` | ✅ |
| 7 | 配置加载 | `src/config.ts` | ✅ |
| 8 | theme:update 转发 | `src/ws-hub.ts` — 转发主题消息到 display | ✅ |

---

## 第 2 步：插件对接 Core ✅

**目标**：Obsidian 插件连接 Core，待办变更自动推送。

| # | 项 | 文件 | 状态 |
|---|-----|------|------|
| 1 | Core 设置页 | `settings.ts` — 地址 + token + 连接按钮 | ✅ |
| 2 | WS 客户端 | `main.ts` — connectCore/registerToCore/doConnect | ✅ |
| 3 | 自动推送 | `view.ts` — pushToCore() + saveTasksToFile 触发 | ✅ |
| 4 | 手动推送 | `view.ts` — 📲 推送按钮 | ✅ |
| 5 | 设备状态 | `view.ts` — updateDeviceStatus 内联显示 | ✅ |
| 6 | 断线重连 | `main.ts` — scheduleReconnect 5s | ✅ |
| 7 | 推送反馈 | `main.ts` — sync:status → Notice | ✅ |
| 8 | 主题同步 | `main.ts` — MutationObserver → sendThemeUpdate() | ✅ |

---

## 第 3 步：手机 Display App ✅

**目标**：React 19 + Vite + TypeScript 构建的 SPA，接收并渲染待办清单。

| # | 项 | 文件 | 状态 |
|---|-----|------|------|
| 1 | 配对页面 | `pages/PairingPage.tsx` — 配对码 + 地址 + 自动检测 | ✅ |
| 2 | WS 连接 | `hooks/useWebSocket.ts` — 连接管理 + 事件总线 | ✅ |
| 3 | 仪表盘 | `pages/DashboardPage.tsx` — 三列布局 | ✅ |
| 4 | 待办渲染 | 解析 Markdown 任务，显示复选框/优先级/日期 | ✅ |
| 5 | 笔记渲染 | 解析 Markdown 笔记，显示标题/列表/引用 | ✅ |
| 6 | 同步任务 Tab | 原始同步数据展示 | ✅ |
| 7 | 时钟 | 数字 + 农历日期 | ✅ |
| 8 | 番茄钟 | SVG 环形进度 + 25:00 倒计时 | ✅ |
| 9 | ACK 回执 | 收到 kanban:update 后自动发送 kanban:ack | ✅ |
| 10 | 常亮模式 | Wake Lock API | ✅ |
| 11 | 烧屏防护 | 每分钟像素级 UI 偏移 | ✅ |
| 12 | 演示模式 | 无 Core 时跳过配对直接体验 UI | ✅ |
| 13 | 本地存储 | localStorage 保存 token + 主题偏好 | ✅ |
| 14 | 模拟时钟 | SVG 表盘，时分秒三针实时走动 | ✅ |
| 15 | 深色主题 | CSS 变量 `[data-theme="dark"]` + `color-scheme: dark` | ✅ |
| 16 | 主题跟随 | 接收 `theme:update` 消息，跟随 Obsidian 主题自动切换 | ✅ |
| 17 | 设置菜单 | Dock 栏齿轮图标 → 主题切换（浅色/深色/跟随 Obsidian） | ✅ |
| 18 | SVG 图标 | 全部图标使用 SVG 替代 emoji | ✅ |
| 19 | 无障碍 | aria-label、aria-live、语义 HTML、focus-visible、zoom 可用 | ✅ |

---

## 技术栈

| 模块 | 运行时 | 语言 | 打包 | 关键依赖 |
|------|--------|------|------|----------|
| Core | Node.js 20+ | TypeScript | `tsx watch` / `tsc` | `ws` |
| Plugin | Obsidian API | TypeScript | `esbuild` | `obsidian` |
| Display | 浏览器 | React 19 + TS | Vite 6 | `react-router-dom` v7 |

---

## 文件统计

| 模块 | 源文件 | 代码行数 |
|------|--------|----------|
| Core | 6 个 `.ts` | ~470 |
| Plugin | 3 个 `.ts` + 1 个 `.css` | ~1,340 |
| Display | 8 个 `.ts`/`.tsx` + 3 个 `.css` | ~1,030 |
| **总计** | **17 个源文件** | **~2,840** |

---

## 验证过的链路

```
 1. 手机配对 → POST /api/clients/pair → 获取 token ✅
 2. 插件连接 → WebSocket → 自动注册 producer ✅
 3. 手机连接 → WebSocket → 自动发送 device:online ✅
 4. 插件保存任务 → kanban:sync → Core 转发 → 手机 kanban:update ✅
 5. 手机渲染 → kanban:ack → Core 转发 → 插件收到 sync:status delivered ✅
 6. 插件 📲 按钮 → 手动推送当前清单 ✅
 7. display npm run dev → 手机浏览器直接访问开发服务器 ✅
 8. display npm run build → TypeScript 检查 + Vite 打包 → dist/ ✅
 9. Obsidian 切深色 → theme:update → Display 自动切换深色 ✅
10. Display 设置菜单 → 手动切换浅色/深色/跟随 Obsidian ✅
```

## WS 消息类型总览

| type | 方向 | 说明 |
|------|------|------|
| `kanban:sync` | Producer → Core | 插件同步待办内容 |
| `kanban:update` | Core → Display | 推送内容到手机 |
| `kanban:ack` | Display → Core | 手机确认收到 |
| `theme:update` | Producer → Core → Display | Obsidian 主题变化同步 |
| `device:online` | Core → Producer | 设备上线 |
| `device:offline` | Core → Producer | 设备离线 |
| `sync:status` | Core → Producer | 同步结果（delivered/failed） |