# Sideloom 已知问题与排查笔记

> 最近更新：2026-06-08
> 记录实际遇到的问题、当前状态、验证方法和后续修复方向。

## 当前状态

Display 端稳定性修复与旧 Android WebView 兼容构建已完成，`display` 已构建通过。
Plugin v1.1.0 已完成二层子任务、待办关联文档短标签、PARA 演示仓库和知识库首页精简；Display 端子任务展示/回写仍按后续 Issue #7 处理。

| 问题 | 状态 | 说明 |
|------|------|------|
| HBuilderX APK 扫码不显示摄像头 / 原生扫码卡住 | ✅ 已修复，待真机回归 | 改为 `getUserMedia + jsQR` 页面预览优先，fallback `plus.barcode` / `plus.camera` / 手动输入 |
| Service Worker 在 `file://` 下触发 unhandledrejection | ✅ 已修复，待真机回归 | `vite-plugin-pwa` 设置 `injectRegister: false`，`index.html` 仅在 `http(s)` 协议注册 SW |
| 冷启动扫码 ref 未就绪 | ✅ 已修复，待真机回归 | 扫描期间始终挂载 video，启动逻辑下一 tick 后读取 ref |
| React 渲染异常白屏 | ✅ 已修复 | `ErrorBoundary` 包裹根路由 |
| 启动期不可观测 | ✅ 已修复 | `index.html` / `main.tsx` boot checkpoint |
| Debug 日志刷新后丢失 | ✅ 已修复 | 最近 100 条精简日志持久化到 `localStorage["__sideloom_debug__"]` |
| 空清单推送保留旧任务 | ✅ 已修复 | `kanban:update` 始终按清单名更新，空数组清空旧任务 |
| 待办排序不即时生效 | ✅ 已修复 | `sortMode` 改为 React state |
| 返回配对页后旧 WS 继续连接 | ✅ 已修复 | `useWebSocket` cleanup 调用 `wsClose()` |
| 常亮模式未释放 Wake Lock | ✅ 已修复 | 保存并释放 `WakeLockSentinel` |
| 同名任务回写可能误更新 | ✅ 已修复 | Display 发送 `taskId`，Plugin 优先按 id 匹配 |
| 局域网扫描过慢/误扫常见网段 | ✅ 已修复 | 只扫描当前手机 IP 所在 `/24` 网段 |
| 旧 Android WebView 白屏 | ✅ 已修复，待 Android 8 真机回归 | 引入 `@vitejs/plugin-legacy@6`，生成 `nomodule` legacy 包与 polyfills，详见 `specs/2026-06-02-old-webview-compat.md` |
| Display 不展示二层子任务 | 📋 待开发 | Plugin 已按二层 Markdown 子任务读写；Display 仍按单层任务解析，后续需扩展解析和 `kanban:task-update` 回写 |

## 当前扫码策略

```text
点击「扫码连接」
  -> PairingPage 挂载 video/canvas
  -> qr-scanner.ts 记录能力日志
  -> webcam: getUserMedia + jsQR
  -> fallback: plus.barcode
  -> fallback: plus.camera.captureImage + jsQR
  -> fallback: 手动输入
```

能力日志包含：

- `location.protocol`
- `window.isSecureContext`
- `navigator.mediaDevices.getUserMedia`
- `window.plus`
- `plus.barcode`
- `plus.camera`
- `navigator.userAgent`

专项分析见 [../docs/qr-scanner-issue-analysis.md](../docs/qr-scanner-issue-analysis.md)。

## 当前局域网扫描策略

`display/src/utils/network-scan.ts` 只扫描当前手机 IP 所在 `/24` 网段：

| 手机 IP | 扫描范围 |
|---------|----------|
| `192.168.10.123` | `192.168.10.1-254:30001` |
| `10.0.0.25` | `10.0.0.1-254:30001` |

如果 HBuilderX 环境无法通过 `plus.networkinfo.getCurrentIp()` 获取本机 IP，会提示手动输入 Core 地址，不再扫描常见私有网段。

## 真机回归清单

1. HBuilderX 重新打包 APK。
2. 冷启动配对页，长按 logo 打开调试控制台，确认 boot 日志存在。
3. 点击「扫码连接」，确认页面内摄像头预览可见。
4. 扫描插件生成的 QR，确认弹出确认弹窗并可完成配对。
5. 在模拟器或无摄像头环境确认 fallback 文案清晰，不出现黑屏。
6. 点击 🔍 局域网扫描，确认只扫描当前手机 IP 所在网段。
7. 进入 Dashboard，验证空清单同步、排序切换、重新配对后旧 WS 离线、常亮开关释放。
8. Display 勾选同名任务，确认 Plugin 优先按 `taskId` 更新正确任务。

## 历史问题摘要

### HBuilderX APK 扫码无反应

旧实现依赖 `qr-scanner` Worker / BarcodeDetector。HBuilderX APK 使用 `file://` 协议，部分 WebView 对 Worker、dynamic import、BarcodeDetector 的支持不稳定，导致摄像头能打开但识别无反应或误触发 fallback。

当前已替换为 `getUserMedia + jsQR`，不再依赖旧 Worker 路径。

### Service Worker `file://` 注册失败

旧构建由 `vite-plugin-pwa` 自动注入 `registerSW.js`，在 HBuilderX APK 的 `file://` 协议下注册 Service Worker 会 reject。当前已禁用自动注入，并在 `index.html` 中仅允许 `http(s)` 协议注册。

### 旧 Android WebView 白屏

HUAWEI nova 3e 等旧 Android 设备可能因为 WebView 语法支持不足导致白屏。当前已通过 `@vitejs/plugin-legacy` 输出 legacy bundle / SystemJS / polyfills，重新构建后的 `display/dist/` 可供 HBuilderX 打包验证。详情见 [specs/2026-06-02-old-webview-compat.md](./specs/2026-06-02-old-webview-compat.md)。
