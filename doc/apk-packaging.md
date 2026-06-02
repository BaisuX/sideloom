# Display APK 打包指南（HBuilderX）

## 概述

`display/dist/` 是 React SPA 的 Vite 构建产物，已纳入 Git 版本管理。使用 HBuilderX 的 5+ App 模板可将其打包为 Android APK，以独立 App 方式运行在手机上。

## 技术原理

HBuilderX 的 5+ App 本质是用一个原生的 WebView 容器包裹 HTML/JS/CSS 静态资源，通过 HTML5 Plus SDK 提供原生能力桥接。`dist/` 作为标准的 SPA 静态文件，可直接放入 5+ App 项目中。

## 打包步骤

### 1. 确保 dist 为最新

```bash
cd display
npm run build
```

### 2. HBuilderX 创建 5+ App 项目

1. 打开 HBuilderX
2. 文件 → 新建 → 项目
3. 选择 **"5+ App"**（不是 uni-app）
4. 模板选择"空模板"
5. 项目名称填写 `sideloom-display`，选择存放目录

### 3. 覆盖项目文件

将 `display/dist/` 目录下的所有文件复制到 5+ App 项目根目录，覆盖已有的 `index.html`。

```
5+ App 项目根目录/
├── index.html
├── manifest.json          ← HBuilderX 自动生成，可视化编辑
├── assets/
│   ├── index-xxx.js
│   └── index-xxx.css
├── favicon.svg
├── manifest.webmanifest
├── pwa-192.png
├── pwa-512.png
├── registerSW.js
├── sw.js
└── workbox-xxx.js
```

### 4. 配置 manifest.json

`display/public/manifest.json` 是 HBuilderX 5+ App 配置源文件，Vite 构建时会自动复制到 `dist/`。已预配置所需权限，可直接使用，无需修改。

如需在 HBuilderX 中查看：右键 `manifest.json` → **"可视化配置"**。

**已配置的权限及对应功能：**

| 功能 | 5+ SDK 模块 | Android 权限 |
|------|------------|-------------|
| HTTP + WebSocket 通信 | `XMLHttpRequest` | `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE` |
| 摄像头扫码配对 | `Camera`, `Barcode` | `CAMERA` (required=false) |
| 屏幕常亮 | `Device` | `WAKE_LOCK` |
| 番茄钟振动提醒 | — | `VIBRATE` |
| 屏幕方向锁定 | `Orientation` | — |
| 本地存储 (配对/设置) | `Storage` | — |
| App 生命周期 | `Events` | — |

> 已移除模板默认的无用权限（联系人、位置、录音、相册、文件系统等），仅保留 Display 实际使用的权限。

### 5. 打包 APK

1. HBuilderX → 菜单栏 "发行" → "原生 App-云打包"
2. Android 证书：可使用 HBuilderX 自动生成的调试证书（正式发布需使用自有证书）
3. 勾选 Android（apk 包）
4. 等待云端打包完成，下载 APK

## 注意事项

### 资源路径

`vite.config.ts` 已配置 `base: './'`，构建后 `dist/index.html` 中资源引用为相对路径（`./assets/...`），确保 APK 中资源正确加载。无需额外修改。

### PWA Service Worker

5+ App 的 WebView 环境不支持 Service Worker（后端进程模型不同），`registerSW.js`、`sw.js`、`workbox-xxx.js` 在 APK 中不会生效。这些文件不会导致错误，但如需极致精简可手动删除。离线缓存由 5+ App 容器的 manifest 缓存策略处理。

### 网络权限

Display 需要与 Core 中转服务通过 WebSocket 通信，必须在 manifest.json 中开启网络权限，否则 App 无法连接局域网内的 Core 服务。

### 调试

- **内置调试控制台**（推荐，无需 USB）：在 Display 中**长按配对页顶部 logo 3 秒**（首次进入）或**长按仪表盘状态栏圆点 3 秒**唤起抽屉面板。5 个 tab：全部 / Console / 网络 / WS / 错误，支持复制 JSON 到剪贴板。详见 [display-features.md#调试控制台内置](./display-features.md)
- **HBuilderX 调试**：HBuilderX → 运行 → 运行到手机，可在控制台查看日志
- **远程日志**：调试控制台「导出」按钮复制完整 JSON 日志，可贴到 issue / 邮件
- **Core 地址**：在 Display 的配对页面输入 `http://<电脑IP>:30001`
- **确保手机和电脑在同一局域网**

### 已知问题：qr-scanner Worker 在 `file://` 协议下被拦截

HBuilderX 5+ APK 使用 `file://` 协议加载应用，Chromium WebView v130+ 把每个 `file://` 文档视作独立的 opaque origin，导致 `qr-scanner` 的 `import("./qr-scanner-worker.min.js")` 跨 origin 拦截、Worker 创建失败。表现为摄像头能开、UI 显示正常，但**扫任何二维码都没反应**，控制台无任何错误（`qr-scanner` 内部 try/catch 静默吞错）。

**已自动处理**（[known-issues.md#issue-1](./known-issues.md) 方案 A）：`PairingPage.tryQrScanner` 传入 `onDecodeError` 回调，引擎失败时检测 `(window as any).plus?.barcode`，存在（HBuilderX APK）则销毁当前 scanner、提示"正在切换到系统扫码"300ms 后调 `plus.barcode.scan()` 走 HBuilderX 原生扫码。**用户感知**：扫码页会多停留 300ms，然后弹原生扫码 UI。

**验证清单**（重新打包后必测）：
1. 摄像头是否成功打开
2. 是否自动弹出 HBuilderX 原生扫码 UI
3. 识别配对码后是否进入 Dashboard
4. 失败时调试控制台「错误」标签应有 `qr-scanner 引擎失败` 记录