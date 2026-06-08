# Sideloom 实现路线图

> 3 步走已全部完成。Plugin v1.1.0 已完成知识库首页精简、PARA 演示仓库、二层子任务与关联文档短标签；Display 子任务展示仍为后续待开发。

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

### Core 高优先级改进 ✅

| # | 项 | 说明 | 状态 |
|---|-----|------|------|
| C1 | 静默异常日志 | 所有空 catch 块添加 console.error | ✅ |
| C2 | 配对码防爆破 | IP 级频率限制（5次/分）+ 30分钟自动刷新 + regenerate API | ✅ |
| C3 | 设备移除 API | DELETE /api/clients/:id，支持插件端移除已配对设备 | ✅ |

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

### 插件高优先级改进 ✅

| # | 项 | 说明 | 状态 |
|---|-----|------|------|
| P1 | 静默异常日志 | main.ts 3处 + view.ts 3处 console.error | ✅ |
| P2 | 删除确认弹窗 | ConfirmDeleteModal，Obsidian Modal 风格 | ✅ |
| P3 | 键盘导航 | tabindex/role/aria-label + Enter/Space/Delete/方向键 | ✅ |
| P4 | 推送笔记到手机 | sendNoteSync + 快捷入口"推送笔记"按钮 + note:sync 消息 | ✅ |
| P5 | 指数退避重连 | 1s→2s→4s→…→30s，与 Display 端策略一致 | ✅ |
| P6 | 设备管理面板 | DeviceManagerModal，查看/移除已配对设备 | ✅ |
| P7 | 多任务列表推送 | pushAllFiles + "推送全部"按钮 + 连接时自动推送所有清单 | ✅ |
| P8 | 指定目标设备推送 | 设备选择器下拉框 + targetDisplayId 参数传递 | ✅ |
| P9 | 拖拽排序待办事项 | HTML5 Drag API + drag handle + reorder 保存 | ✅ |
| P10 | 推送笔记智能回退 | 无编辑器时弹出 NotePushModal 搜索选择任意 .md 文件推送 | ✅ |
| P11 | 二层子任务 | Plugin 解析/保存二层 Markdown 子任务，父任务可新增子任务 | ✅ |
| P12 | 关联文档短标签 | 新增待办可选择关联文档，任务名称完成，短标签跳转文档 | ✅ |
| P13 | 知识库首页精简 | 移除当前上下文/当前项目卡片，保留收件箱、知识地图、复盘维护、常用入口 | ✅ |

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

### Display 高优先级改进 ✅

| # | 项 | 说明 | 状态 |
|---|-----|------|------|
| D1 | 静默异常日志 | useWebSocket.ts + PairingPage.tsx + store.ts | ✅ |
| D2 | 自动重连 | 指数退避 1s→2s→4s→…→30s，状态栏三态显示 | ✅ |
| D3 | 过期数据标记 | 断线 >30s 半透明遮罩提示 | ✅ |
| D4 | 响应式布局 | Tab/堆叠/跟随系统三种模式，768px 断点 | ✅ |
| D5 | 接收笔记推送 | note:update 消息处理，渲染到"当前笔记" Tab | ✅ |
| D6 | 番茄钟完成通知 | Notification API + 手机震动（Vibration API） | ✅ |
| D7 | PWA 支持 | vite-plugin-pwa + manifest + Service Worker + 安装提示按钮 | ✅ |
| D8 | 主题 CSS 变量 | 接收 theme:update colors，应用 Obsidian CSS 变量到 Display | ✅ |
| D9 | 多任务列表订阅 | tasksMap 按 name 区分多个列表，Tab 切换渲染 | ✅ |
| D10 | 推送笔记智能回退 | 无编辑器时弹出 NotePushModal 搜索选择任意 .md 文件推送 | ✅ |
| D11 | Markdown 解析器重写 | 支持全级别标题/列表/代码块/引用/内联格式 | ✅ |
| D12 | 番茄钟双向同步 | 图标按钮/设置弹窗/专注休息自动切换/自定义时长 | ✅ |
| D13 | 双向任务同步 | 点击完成 → kanban:task-update → Core → Plugin → Obsidian | ✅ |
| D14 | 扫码连接 | QRL 弹窗 + URL 自动配对 + BarcodeDetector 摄像头扫码 | ✅ |
| D15 | 待办清单排序 | 默认/优先级/截止日期三种排序，持久化 | ✅ |
| D16 | 毛玻璃质感 | backdrop-filter blur 应用于所有卡片/按钮/弹窗，@supports 降级 | ✅ |
| D17 | README 完善 | 功能列表/技术栈/快速开始/使用说明/消息协议/文档索引 | ✅ |

---

## 当前待办

详细排期见 [specs/2026-06-02-roadmap-snapshot.md](./specs/2026-06-02-roadmap-snapshot.md)，本节仅保留状态摘要。

| 状态 | 编号 | 事项 |
|------|------|------|
| ✅ 已实施 | Issue #2 | APK 调试控制台 — [specs/debug-panel-design.md](./specs/2026-06-02-debug-panel-design.md) |
| ✅ 已修复 | Issue #6 | 代码审查 3 个 Critical — themeObserver 内存泄漏 / pushAllFiles 忽略返回值 / NotePushModal 未检查返回值 — [known-issues.md#issue-6](./known-issues.md) |
| ⏸ 待真机验证 | Issue #1 | QR 扫码 fallback — 代码已合，详见 [known-issues.md#issue-1](./known-issues.md) |
| ⏸ 待 Android 8 真机回归 | Issue #3 | 旧版 WebView 兼容 — legacy 构建已合，详见 [known-issues.md](./known-issues.md) |
| 📋 待开发 | Issue #7 | Display 子任务展示与回写 — Plugin 已支持二层 Markdown 子任务；Display 当前仍按单层任务展示，后续需扩展解析、协议和 `kanban:task-update` 回写 |

---

## 技术栈

| 模块 | 运行时 | 语言 | 打包 | 关键依赖 |
|------|--------|------|------|----------|
| Core | Node.js 20+ | TypeScript | `tsx watch` / `tsc` | `ws` |
| Plugin | Obsidian API | TypeScript | `esbuild` | `obsidian` |
| Display | 浏览器 | React 19 + TS | Vite 6 + vite-plugin-pwa | `react-router-dom` v7 |

---

## 文件统计

| 模块 | 源文件 | 代码行数 |
|------|--------|----------|
| Core | 6 个 `.ts` | ~550 |
| Plugin | 3 个 `.ts` + 1 个 `.css` | ~2,100 |
| Display | 8 个 `.ts`/`.tsx` + 3 个 `.css` | ~1,250 |
| **总计** | **17 个源文件** | **~3,900** |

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
11. 插件 📤 按钮 → note:sync → Core 转发 → 手机 note:update → 笔记渲染 ✅
12. 番茄钟归零 → Notification API + Vibration 震动通知 ✅
13. PWA 安装 → vite-plugin-pwa + manifest + Service Worker + 安装按钮 ✅
14. 插件指数退避重连 → 1s→2s→4s→…→30s ✅
15. 设备管理面板 → GET /api/clients + DELETE /api/clients/:id + DeviceManagerModal ✅
16. 主题 CSS 变量 → theme:update colors 应用 Obsidian CSS 变量到 Display ✅
17. 多任务列表订阅 → pushAllFiles + tasksMap + Todo Tabs ✅
18. 指定目标设备推送 → device-select dropdown + targetDisplayId ✅
19. 拖拽排序待办事项 → HTML5 Drag API + drag handle + reorder 保存 ✅
20. 推送笔记智能回退 → 无编辑器时 NotePushModal 搜索选择文件推送 ✅
```

## WS 消息类型总览

| type | 方向 | 说明 |
|------|------|------|
| `kanban:sync` | Producer → Core | 插件同步待办内容 |
| `kanban:update` | Core → Display | 推送内容到手机 |
| `kanban:ack` | Display → Core | 手机确认收到 |
| `note:sync` | Producer → Core | 插件推送笔记内容 |
| `note:update` | Core → Display | 推送笔记到手机 |
| `theme:update` | Producer → Core → Display | Obsidian 主题变化同步 |
| `device:online` | Core → Producer | 设备上线 |
| `device:offline` | Core → Producer | 设备离线 |
| `sync:status` | Core → Producer | 同步结果（delivered/failed） |
