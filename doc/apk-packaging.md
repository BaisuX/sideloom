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

5+ App 的 WebView 环境不支持 `file://` 下注册 Service Worker。项目已在 `vite.config.ts` 中设置 `injectRegister: false`，并在 `index.html` 手写协议判断：仅 `http://` / `https://` 下注册 `sw.js`，APK 的 `file://` 环境会跳过，避免 `unhandledrejection`。

`sw.js`、`workbox-xxx.js` 会保留给 HTTPS/PWA 部署使用；APK 中不会生效，也不会主动注册。

### 网络权限

Display 需要与 Core 中转服务通过 WebSocket 通信，必须在 manifest.json 中开启网络权限，否则 App 无法连接局域网内的 Core 服务。

### 调试

- **内置调试控制台**（推荐，无需 USB）：在 Display 中**长按配对页顶部 logo 3 秒**（首次进入）或**长按仪表盘状态栏圆点 3 秒**唤起抽屉面板。5 个 tab：全部 / Console / 网络 / WS / 错误，支持复制 JSON 到剪贴板。详见 [display-features.md#调试控制台内置](./display-features.md)
- **HBuilderX 调试**：HBuilderX → 运行 → 运行到手机，可在控制台查看日志
- **远程日志**：调试控制台「导出」按钮复制完整 JSON 日志，可贴到 issue / 邮件
- **Core 地址**：在 Display 的配对页面输入 `http://<电脑IP>:30001`
- **确保手机和电脑在同一局域网**

### 已知问题：qr-scanner Worker 在 `file://` 协议下被拦截

早期实现依赖 `qr-scanner` Worker，在 HBuilderX 5+ APK 的 `file://` 协议下会被 opaque origin 限制影响，表现为摄像头能开但扫码无反应。

**当前实现**：Display 已改为 `getUserMedia + jsQR` 页面内预览优先，不再依赖 `qr-scanner` Worker。启动失败时按顺序 fallback：

1. HBuilderX `plus.barcode`
2. HBuilderX `plus.camera` 拍照识别
3. 手动输入

**验证清单**（重新打包后必测）：
1. 页面内摄像头预览是否成功打开
2. 模拟器/无摄像头环境是否显示清晰 fallback 文案
3. 识别配对码后是否进入 Dashboard
4. 调试控制台是否记录扫码能力：协议、`isSecureContext`、`getUserMedia`、`plus.barcode`、`plus.camera`、UA

### 局域网扫描

配对页的 🔍 扫描只探测**当前手机 IP 所在的 `/24` 网段**。例如手机 IP 为 `192.168.10.123`，只扫描 `192.168.10.1-254` 的 `30001` 端口。

如果 HBuilderX 环境无法通过 `plus.networkinfo.getCurrentIp()` 获取本机 IP，扫描会提示手动输入 Core 地址，不再扫描常见网段。
