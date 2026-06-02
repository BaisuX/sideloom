# Sideloom 待办与排期快照

> 最近更新：2026-06-02（增补 Issue #4 #5 热修 + 真机回归）
> 范围：core / plugin / display 三包 + docs 全量未开发项

## 概述

主线三步走 + 21 项高优改进已全部完成。2026-06-02 真机测试中（Redmi K60 / HBuilderX 5+ APK）新暴露 2 个 bug（**Issue #4** SW unhandledrejection、**Issue #5** videoRef 时序），已 ad-hoc 修复待真机验证。同日代码审查发现 3 个 Critical 问题（**Issue #6**），已修复并构建 v1.0.1。

**数据来源**：
- `known-issues.md` — Issue #1-#5
- `implementation-roadmap.md` — 原始待实现清单
- `display-features.md#dock-按钮已知问题与改进建议` — Dock 改进
- `plugin-development.md#待实现功能` — Plugin 端待办（已全部完成）
- `specs/2026-06-02-debug-panel-design.md` — 调试面板未来扩展
- `specs/2026-06-02-old-webview-compat.md` — WebView 兼容后续优化

---

## 🚨 P0 Hotfix（2026-06-02 ad-hoc）

真机回归中暴露的 2 个新 bug，已在用户要求下紧急修复，**均待真机验证**：

| # | 事项 | 修复提交 | 状态 | 估时验证 |
|---|------|---------|------|---------|
| H1 | **Issue #4 SW 注册 on file://** — vite-plugin-pwa 自动生成 `registerSW.js` 缺 `.catch()`，HBuilderX APK 启动时触发 unhandledrejection | `display/vite.config.ts` (`injectRegister: false`) + `display/index.html` (手写协议判断 + `.catch()`) | ✅ 已修 ⏸ 待验证 | 1h |
| H2 | **Issue #5 videoRef 时序** — `setScanning(true)` 后单 rAF 不够，冷启动下 `videoRef.current` 仍为 null | `display/src/pages/PairingPage.tsx` 轮询 30 帧 ≈500ms | ✅ 已修 ⏸ 待验证 | 1h |
| H0 | **Issue #1 真机验证** — 旧版（无 H1/H2 修复）真机测试发现旧问题 + 新 bug，已在新版中一并修复 | 包含在 H1 + H2 中 | ✅ 已修 ⏸ 待验证 | 0h（一起回归）|

**关联**：[known-issues.md#issue-4](./../known-issues.md#issue-4-hbuilderx-apk-启动期-unhandledrejectionserviceworker-注册失败) · [#5](./../known-issues.md#issue-5-hbuilderx-apk-冷启动扫码-视频元素未就绪) · [#1](./../known-issues.md#issue-1-hbuilderx-apk-上二维码扫码无反应)

---

## 一、全量待办清单

### 🔴 P0（紧急 / 阻塞 / 体验断裂）

| # | 事项 | 来源 | 依赖 | 估时 |
|---|------|------|------|------|
| **H0-H2** | **真机回归验证**（已修复的 3 个 Issue 一并验证）| hotfix | HBuilderX 重新打包 | 2-3h |
| 2 | **Issue #3 旧版 WebView 兼容** — HUAWEI nova 3e 等老设备白屏 | `known-issues#issue-3` / `specs/old-webview-compat` | 独立可排 | 0.5-1d |
| 3 | **Dock 重新连接 = 整页 reload** — 丢失番茄钟/滚动位置等运行时状态 | `display-features#dock-按钮已知问题` | 改 `useWebSocket.ts` + `DashboardPage` | 1-2h |
| 4 | **Dock 重新配对不清 token** — 跳回首页可能自动用旧 token 重新连 | `display-features#dock-按钮已知问题` | 1-2 行 | 10min |

### 🟡 P1（重要 / 用户感知明显）

| # | 事项 | 来源 | 依赖 | 估时 |
|---|------|------|------|------|
| 5 | **Dock 暂时离线按钮** — 现在用户只能关 App | `display-features#dock-按钮已知问题` | 1 个 dock 按钮 + ws 状态 | 1-2h |
| 6 | **Dock Install 按钮 APK 内永远不显示** — 检测 `window.plus` 应跳过 | `display-features#dock-按钮已知问题` | 1 行 | 10min |
| 7 | **调试控制台「错误」标签徽章** — spec 提到未读数量徽章，代码只有数字 | `specs/debug-panel-design#11-不在本期` | 改 `DebugPanel.tsx` 样式 | 30min |
| 8 | **调试控制台内置「触发 plus.barcode」按钮** — Issue #1 验证辅助 | `specs/debug-panel-design#13-未来扩展` | 加按钮 + onClick 触发 | 1h |
| 9 | **HBuilderX 真机回归测试** — 摄像头打开 / 自动 fallback / 配对码识别 | `implementation-roadmap#后续改进` | 需 H0-H2 验证后 | 1-2h |

### 🔵 P2（一般 / 锦上添花）

| # | 事项 | 来源 | 依赖 | 估时 |
|---|------|------|------|------|
| 10 | **Dock 设置菜单扩展** — 番茄钟时长、通知开关、连接信息、退出登录 | `display-features#dock-按钮已知问题` | 改 `SettingsModal` | 0.5-1d |
| 11 | **Dock 全屏 / 亮度调节按钮** | `display-features#dock-按钮已知问题` | 1-2 个按钮 | 1h |
| 12 | **移除 qr-scanner 条件加载** — 浏览器环境动态 import，减少 APK 包大小 | `implementation-roadmap#后续改进` | 需 H0 验证后 | 1h |

### ⚪ P3（远期 / Backlog）

| # | 事项 | 来源 | 估时 |
|---|------|------|------|
| 13 | Dock 按钮可自定义（隐藏/排序）| `display-features#dock-按钮已知问题` | 1d+ |
| 14 | Vite 6 → 7 升级评估 | `specs/old-webview-compat#6-后续优化` | 评估 |
| 15 | React 19 在 chrome61 真机回归 | `specs/old-webview-compat#6-后续优化` | 0.5d |
| 16 | HBuilderX X5 内核显式指定 | `specs/old-webview-compat#6-后续优化` | 评估 |
| 17 | 真机测试矩阵（旧机型覆盖） | `specs/old-webview-compat#6-后续优化` | 持续 |
| 18 | 调试控制台未来扩展：logcat 同步 / 摇一摇唤起 / 持久化 / 远程上传 / DevTools 集成 | `specs/debug-panel-design#11-#13` | 视需求 |

### ❌ 明确不做（仅作记录，避免后续反复问）

来源：`specs/debug-panel-design` (YAGNI) + `simplified-design.md`（边界声明）

- 调试面板 vConsole / eruda 替代（自写够用）
- 调试面板 DOM/Storage/Cookie 视图（YAGNI）
- 调试面板 logcat 同步 / 摇一摇唤起 / 持久化（YAGNI）
- 远程日志上传到 Core（需要协议升级）
- mDNS / Bonjour 自动发现 Core IP
- Web 管理后台（CLI 已够用）
- capabilities 协商协议
- 数据库 / 看板 CRUD REST API（Core 纯转发）
- 投递记录 / 状态机 / 重试队列
- 断连快照同步
- 多对多订阅（当前一对一）
- MCP/SDK/CLI 第三方对接

---

## 二、依赖关系图

```
🚨 Hotfix 验证（必须先做）
  H1 SW 修复 ─┐
  H2 videoRef ─┼─→ H0 真机回归（一次性，3 个 Issue 一起测）
  H0 旧 fallback ┘
        ↓ 验证通过
Sprint 1
  ├─ #4 重新配对清 token（10min，独立）
  ├─ #6 Install 跳过（10min，独立）
  └─ #9 真机回归 + 文档回顾

Sprint 2 独立 / 可并行
  ├─ #2 旧 WebView 兼容（独立）──→ #15 React 19 chrome61 验证
  ├─ #3 重新连接 ws.close() 重构
  ├─ #5 暂时离线按钮
  └─ #7/#8 调试面板微调

Sprint 3+ 后续
  ├─ #9 真机回归（依赖 H0）
  ├─ #10/#11 Dock 改进
  └─ #12 qr-scanner 条件加载（依赖 H0 验证 1 周后无问题）
```

**关键依赖**：
- **H1 + H2 + H0 → #9**：回归测试必须等 hotfix 验证
- **#2 → #15**：旧设备兼容后才能评估 React 19
- **H0 → #12**：确认 fallback 工作 1 周后才能砍 qr-scanner
- **#4 与 #6 独立**：可随时做

---

## 三、推荐排期

### Sprint 0（本周内，0.5 天）— Hotfix 验证

**目标**：回归验证已修代码，更新 known-issues 状态

| # | 事项 | 估时 | 验收 |
|---|------|------|------|
| H0-H2 | HBuilderX 重新打包 → Redmi K60 安装 → 冷启动扫码测试 | 2-3h | 控制台无 unhandledrejection、无「视频元素未就绪」、能 fallback plus.barcode |

**完成定义**：
- 启动后控制台「错误」标签为空
- 冷启动 + 第一次点扫码，摄像头能正常打开
- 模拟器未注册 device + 摄像头场景下，能 fallback 到 `plus.barcode`

**如验证失败**：回滚到上一 commit，对比日志进一步定位。

---

### Sprint 1（本周内，1 天）— Bug 清理 + 小改进

**目标**：完成 P0 余项 + 立即可做的小改进

| # | 事项 | 估时 |
|---|------|------|
| 4 | Dock 重新配对前 `clearStore()` | 10min |
| 6 | Install 按钮检测 `window.plus` 跳过 | 10min |
| 9 | HBuilderX 真机回归测试（Sprint 0 验证通过后扩展到多设备 + 多场景）| 1-2h |
| — | 更新 known-issues 状态 + 文档回顾 | 30min |

**完成定义**：
- Dock 重新配对 / 离线按钮就位
- 真机回归通过（包含新手机 + nova 3e）

---

### Sprint 2（下周，1-2 天）— 阻塞型体验 + 旧设备支持

**目标**：解决 ws 重连状态保留 + 老设备兼容

| # | 事项 | 估时 | 备注 |
|---|------|------|------|
| 3 | Dock 重新连接改 `ws.close()` 重建 | 1-2h | 同步审视 useWebSocket 单例 |
| 2 | Issue #3 旧版 WebView 兼容 | 0.5-1d | 详见 [specs/old-webview-compat.md](./2026-06-02-old-webview-compat.md) |
| 5 | Dock 暂时离线按钮 | 1-2h | 与 #3 一起改 DashboardPage |
| 8 | 调试面板内置 plus.barcode 按钮 | 1h | 验证 Issue #1 辅助 |
| 7 | 调试面板错误徽章 | 30min | 微调 |

**完成定义**：
- 至少 1 台新手机 + 1 台 nova 3e 同时跑通
- Dock「重新连接」后番茄钟状态保留
- 调试面板可见历史错误徽章 + 手动触发原生扫码

---

### Sprint 3+（后续，按需求触发）

| # | 事项 | 触发条件 |
|---|------|---------|
| 10 | Dock 设置菜单扩展 | 番茄钟 / 通知功能被用户反馈 |
| 11 | Dock 全屏 / 亮度 | 演示场景需求 |
| 12 | qr-scanner 条件加载 | H0 验证 1 周后无问题 |
| 13-18 | 远期 backlog | 视用户反馈与产品方向 |

---

## 四、风险与权衡

| 风险 | 影响 | 缓解 |
|------|------|------|
| Sprint 0 hotfix 验证失败 | 仍存在 silent failure | 回滚上一 commit，对比日志 |
| H1 SW 修复可能影响 HTTPS PWA 部署 | 部署后 SW 不工作 | 协议判断 + `.catch()`，单元测试覆盖 http/https/file 协议 |
| H2 videoRef 轮询 500ms 上限过长 | 用户感知到「按下到画面」延迟 | 30 帧 ≈ 500ms 是兜底，正常情况 1-2 帧就够；超过上限说明更严重问题，不应静默 |
| Sprint 1 #3 改 ws 单例可能影响调试面板 | 调试面板不工作 | 保留旧 reload 入口（隐藏）作为兜底 |
| Sprint 2 #2 旧 WebView 兼容可能引入新 bug | 回归 | 新手机回归测试 + 渐进式降级 |
| Sprint 2 工时偏紧（1-2 天） | 排期 | 如延期，#5 #7 #8 挪到 Sprint 3 |

---

## 五、下一步

1. **Sprint 0 立即执行**：HBuilderX 重新打包 → Redmi K60 回归 → 反馈结果
2. **根据验证结果**决定是否回滚 hotfix / 进入 Sprint 1
3. **Sprint 0 完成后**回顾并刷新本快照

---

## 文档维护

- 本快照**每个 Sprint 开始前**刷新一次
- 任何新增待办 → 同步更新本表 + 对应源文档
- 已完成项从本表移除（保留在 git 历史）
- Hotfix 流程（2026-06-02 总结）：真机测试 → 暴露新 bug → ad-hoc 修复 → 合并到下一个 Sprint 验证窗口
