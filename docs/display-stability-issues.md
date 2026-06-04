# Display 扫码与稳定性问题记录

> 最近更新：2026-06-04  
> 状态：本轮已修复，待 HBuilderX 真机回归

## 已完成修复

| # | 问题 | 修复 |
|---|------|------|
| 1 | HBuilderX APK 扫码不显示摄像头画面 / 原生扫码卡住 | `utils/qr-scanner.ts` 改为 `getUserMedia + jsQR` 页面预览优先，失败后 fallback `plus.barcode` / `plus.camera` / 手动输入 |
| 2 | 扫码启动时 React ref 未挂载 | `PairingPage` 在 scanning 状态始终挂载 `<video>`，启动逻辑延迟到下一 tick 后读取 ref |
| 3 | 原生扫码或拍照晚回调导致取消后仍更新 UI | `startScan()` 用 `AbortController` 过滤已取消后的 result/error |
| 4 | Debug 日志刷新/轻微崩溃后丢失 | `DebugStore` 从 `localStorage["__sideloom_debug__"]` 恢复，最多持久化 100 条精简日志 |
| 5 | React 渲染异常导致白屏 | 新增 `components/ErrorBoundary.tsx` 包裹根路由，崩溃时显示错误和重新加载按钮 |
| 6 | 启动阶段不可观测 | `index.html` 记录 `html_loaded`；`main.tsx` 记录 `main_tsx_entry` / `root_found` / `render_done` |
| 7 | `localStorage` 写入异常可能影响启动 | `setStore()` 加 try/catch，写入失败时只记录 warn |
| 8 | 空待办清单推送保留旧任务 | `kanban:update` 始终按清单名更新 `tasksMap`，空数组会清空旧任务 |
| 9 | 待办排序按钮点击不即时生效 | `sortMode` 改为 React state，同时持久化到 localStorage |
| 10 | 返回配对页后旧 WS 继续连接/重连 | `useWebSocket` cleanup 调用 `wsClose()` |
| 11 | 常亮模式只改 UI 不释放 Wake Lock | 保存 `WakeLockSentinel`，关闭或卸载时调用 `release()` |
| 12 | 同名任务从 Display 回写可能误更新 | Display 发送 `taskId`，Plugin 优先按 id 匹配，label 兜底 |
| 13 | 局域网扫描过慢/误扫常见网段 | 只扫描当前手机 IP 所在 `/24` 网段 |

## 当前扫码策略

```text
点击「扫码连接」
  -> 等待 video/canvas ref 就绪
  -> 记录扫码能力日志
  -> webcam: getUserMedia + jsQR 页面内识别
  -> native-barcode: HBuilderX plus.barcode
  -> camera-photo: HBuilderX plus.camera.captureImage + jsQR
  -> manual: 展开手动输入
```

扫码能力日志包含：

- `location.protocol`
- `window.isSecureContext`
- `navigator.mediaDevices.getUserMedia`
- `window.plus`
- `plus.barcode`
- `plus.camera`
- `navigator.userAgent`

## 局域网扫描策略

`network-scan.ts` 只扫描当前手机 IP 所在网段：

| 手机 IP | 扫描范围 |
|---------|----------|
| `192.168.10.123` | `192.168.10.1-254:30001` |
| `10.0.0.25` | `10.0.0.1-254:30001` |

历史 Core 地址只在同网段内优先探测。如果 `plus.networkinfo.getCurrentIp()` 不可用，扫描会提示手动输入，不再扫描常见私有网段。

## 真机回归清单

1. HBuilderX 重新打包 APK。
2. 冷启动进入配对页，长按 logo 打开调试控制台确认 boot 日志存在。
3. 点击「扫码连接」，确认页面内摄像头预览可见。
4. 扫描插件生成的 QR，确认弹出扫码确认弹窗并可进入 Dashboard。
5. 在无摄像头/模拟器环境确认 fallback 文案清晰，不出现空白或黑屏。
6. 点击 🔍 局域网扫描，确认只扫描当前手机 IP 所在网段。
7. Dashboard 中验证空清单同步、排序切换、重新配对后旧 WS 离线、常亮开关释放。
