# Display 扫码问题分析

> 最近更新：2026-06-04  
> 结论：旧 `qr-scanner` Worker / BarcodeDetector 路径已替换，当前使用 `getUserMedia + jsQR` 页面内预览优先。

## 背景

早期 Display 使用 `qr-scanner`。在 HBuilderX 5+ APK 和部分 Android WebView 中，出现过两类问题：

1. `file://` 协议下 Worker / dynamic import 被 opaque origin 限制影响，摄像头能开但识别无反应。
2. 支持 `BarcodeDetector` 的设备会把普通未识别包装成 `"Scanner error: No QR code found"`，旧过滤逻辑误判为引擎失败。

这些问题在真机上表现不稳定，尤其是 HBuilderX 模拟器、桌面浏览器、真机 APK 的协议和 WebView 能力差异很大。

## 当前实现

相关文件：

| 文件 | 职责 |
|------|------|
| `display/src/utils/qr-scanner.ts` | 统一扫码管线，策略检测、fallback、jsQR 解码 |
| `display/src/pages/PairingPage.tsx` | 启动扫码、显示策略文案、解析 QR 配对参数 |
| `display/src/pages/PairingPage.css` | webcam 预览与非 webcam 隐藏 video |

扫码流程：

```text
webcam
  navigator.mediaDevices.getUserMedia()
  video 预览
  canvas 抽帧
  jsQR 解码

fallback 1: native-barcode
  HBuilderX plus.barcode.scan()

fallback 2: camera-photo
  HBuilderX plus.camera.captureImage()
  jsQR 解码照片

fallback 3: manual
  展开手动输入表单
```

## 为什么优先 `getUserMedia + jsQR`

- 页面内 `<video>` 预览符合用户对“扫码连接”的直觉。
- 不依赖 Worker，绕开 HBuilderX `file://` Worker 限制。
- `jsQR` 直接解码 ImageData，行为比 `BarcodeDetector` 更可控。
- HBuilderX 原生能力仍保留为 fallback，覆盖 WebView 摄像头不可用的设备。

## HBuilderX 模拟器注意事项

模拟器不一定能稳定提供真实摄像头输入。当前实现会记录能力日志：

```json
{
  "protocol": "file:",
  "isSecureContext": false,
  "hasGetUserMedia": true,
  "hasPlus": true,
  "hasBarcode": true,
  "hasCamera": true,
  "ua": "..."
}
```

如果模拟器没有摄像头或原生扫码无回调，页面会逐级 fallback 并最终提示手动输入。这不一定代表真机不可用，扫码功能应以真机回归为准。

## 已修复的交互问题

| 问题 | 修复 |
|------|------|
| 页面不显示摄像头画面 | HBuilderX 环境不再默认直接走 `plus.barcode`，而是先尝试 webcam |
| 冷启动 video ref 为空 | scanning 状态始终挂载 video，启动逻辑下一 tick 后取 ref |
| fallback 后黑屏 | 非 webcam 策略只隐藏 video，页面保留策略文案和取消按钮 |
| 用户取消后晚回调污染 UI | `AbortController` 过滤已取消后的 result/error |
| 缺少诊断信息 | 启动扫码时写入能力日志到内置调试控制台 |

## 回归验证

1. 浏览器 `npm run dev` 打开配对页，扫码应使用 `webcam` 策略。
2. HBuilderX 真机 APK 打开配对页，优先应显示页面内摄像头预览。
3. 禁用/拒绝摄像头权限时，应 fallback 到原生扫码或手动输入。
4. 扫描插件生成 QR 后，应显示确认弹窗并可完成配对。
5. 调试控制台应能看到 `启动扫码` 与 `扫码策略: ...` 日志。
